"""Owner: Ayan. Conturi: înregistrare cu cod de confirmare, login cu parolă, sesiuni în cookie.

- Parolele se păstrează doar ca hash scrypt cu sare (biblioteca standard, fără dependențe).
- Codul de confirmare (OTP) e SIMULAT: nu trimitem emailuri. Doar cu OTP_DEMO=1 (pornit explicit, pentru demo)
  codul vine în răspuns (`demo_code`) și frontend-ul îl arată pe ecran. Altfel apare doar în logul serverului,
  în locul emailului care ar pleca în producție.
- Sesiunea e un token aleator într-un cookie HttpOnly; în bază stă doar hash-ul lui.
- Comanda ca vizitator rămâne posibilă. O comandă de vizitator se leagă de cont cu tokenul ei
  (POST /api/me/orders/claim). Legarea automată după email se face doar când emailul a fost confirmat
  cu adevărat, deci NU în modul demo: acolo oricine ar putea „confirma” emailul altcuiva.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import Request
from sqlalchemy import delete, insert, select, update

from app.core import db
from app.core.errors import Conflict, Forbidden, Invalid, TooManyRequests, Unauthorized
from app.core.store import store

SESSION_COOKIE = "valuri_session"
SESSION_DAYS = 30
OTP_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_SECONDS = 30

_EMAIL = re.compile(r"^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,24}$")
_SCRYPT = {"n": 2**14, "r": 8, "p": 1}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _sha(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def norm_email(email: str) -> str:
    email = email.strip().lower()
    if not _EMAIL.match(email):
        raise Invalid("Adresa de email nu pare validă.")
    return email


def check_password_rules(password: str) -> None:
    if len(password) < 8 or len(password) > 128:
        raise Invalid("Parola trebuie să aibă cel puțin 8 caractere.")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"[0-9]", password):
        raise Invalid("Parola trebuie să conțină cel puțin o literă și o cifră.")


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **_SCRYPT)
    return f"scrypt${salt.hex()}${digest.hex()}"


def check_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
        got = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), dklen=32, **_SCRYPT)
    except ValueError:
        return False
    return hmac.compare_digest(got.hex(), digest)


_DUMMY_HASH = hash_password("parola-care-nu-exista-0")


ROLES = ("fan", "artist", "organizer", "driver")   # driver: șoferul de autobuz (#276)
ADULT_AGE = 18


def age_on(birth_date: str | None, today: date | None = None) -> int | None:
    """Vârsta în ani împliniți. None dacă nu știm data nașterii."""
    if not birth_date:
        return None
    try:
        born = date.fromisoformat(birth_date)
    except ValueError:
        return None
    today = today or date.today()
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def is_minor(birth_date: str | None) -> bool:
    """Sub 18 ani. Fără dată a nașterii, contul e tratat ca adult (vezi contractul, „Roluri și profil”)."""
    age = age_on(birth_date)
    return age is not None and age < ADULT_AGE


def _user_out(row) -> dict:
    return {
        "id": row["id"],
        "email": row["email"],
        "first_name": row["first_name"],
        "last_name": row["last_name"],
        "phone": row["phone"],
        "created_at": db.utc(row["created_at"]).isoformat(timespec="seconds"),
        "role": row["role"] if row["role"] in ROLES else "fan",
        "artist_slug": row["artist_slug"],
        "is_minor": is_minor(row["birth_date"]),
        "language": row["language"] or "ro",
        "country": row["country"],
        "birth_date": row["birth_date"],
    }


def demo_mode() -> bool:
    return os.environ.get("OTP_DEMO", "0") == "1"


def _demo(code: str | None) -> str | None:
    return code if code and demo_mode() else None


def _deliver_code(email: str, code: str) -> None:
    """Locul unde ar pleca emailul. Nu avem furnizor de email, deci codul ajunge doar în logul serverului."""
    if not demo_mode():
        print(f"[auth] cod de confirmare pentru {email}: {code} (email simulat)")


def _pending(email: str, code: str | None) -> dict:
    return {"user": None, "needs_verification": True, "email": email, "demo_code": _demo(code)}


def _issue_code(conn, email: str, cooldown: bool = False) -> str:
    """Generează un cod nou de 6 cifre (valabil OTP_MINUTES). SIMULAT: nu se trimite niciun email."""
    now = _now()
    if cooldown:
        sent = db.utc(conn.execute(select(db.otp_codes.c.sent_at).where(db.otp_codes.c.email == email)).scalar())
        if sent and (now - sent).total_seconds() < OTP_RESEND_SECONDS:
            wait = OTP_RESEND_SECONDS - int((now - sent).total_seconds())
            raise TooManyRequests(f"Ai cerut deja un cod. Mai așteaptă {wait} secunde.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.upsert(conn, db.otp_codes, [{
        "email": email, "code_hash": _sha(f"{email}:{code}"), "sent_at": now,
        "expires_at": now + timedelta(minutes=OTP_MINUTES), "attempts": 0,
    }])
    _deliver_code(email, code)
    return code


def _create_session(conn, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = _now()
    conn.execute(delete(db.sessions).where(db.sessions.c.expires_at < now))
    conn.execute(insert(db.sessions).values(
        token_hash=_sha(token), user_id=user_id, created_at=now, expires_at=now + timedelta(days=SESSION_DAYS),
    ))
    return token


def register(
    email: str, password: str, first_name: str, last_name: str, phone: str | None = None,
    birth_date: str | None = None, language: str | None = None, country: str | None = None,
) -> dict:
    """Rolul nu se alege la înregistrare: orice cont nou e `fan`. Artist și organizator sunt doar conturile demo."""
    email = norm_email(email)
    check_password_rules(password)
    fields = {
        "password_hash": hash_password(password),
        "first_name": " ".join(first_name.split()),
        "last_name": " ".join(last_name.split()),
        "phone": (phone or "").strip() or None,
        "birth_date": birth_date or None,
        "language": language or "ro",
        "country": country or None,
    }
    with store.engine.begin() as conn:
        row = conn.execute(select(db.users).where(db.users.c.email == email)).mappings().first()
        if row and row["verified"]:
            raise Conflict("Există deja un cont cu acest email. Intră în cont.")
        if row:  # cont început, dar neconfirmat: îl actualizăm și trimitem alt cod
            conn.execute(update(db.users).where(db.users.c.id == row["id"]).values(**fields))
        else:
            conn.execute(insert(db.users).values(email=email, verified=False, created_at=_now(), **fields))
        return _pending(email, _issue_code(conn, email))


def resend_code(email: str) -> dict:
    email = norm_email(email)
    with store.engine.begin() as conn:
        row = conn.execute(select(db.users.c.verified).where(db.users.c.email == email)).first()
        if not row or row[0]:  # același răspuns, ca să nu divulgăm dacă emailul are cont
            return _pending(email, None)
        return _pending(email, _issue_code(conn, email, cooldown=True))


def verify(email: str, code: str) -> tuple[dict, str]:
    """Confirmă contul cu codul primit și pornește sesiunea. Întoarce (rezultat, token de sesiune)."""
    email = norm_email(email)
    code = re.sub(r"\s", "", code)
    error: Exception | None = None
    with store.engine.begin() as conn:
        otp = conn.execute(select(db.otp_codes).where(db.otp_codes.c.email == email)).mappings().first()
        user = conn.execute(select(db.users).where(db.users.c.email == email)).mappings().first()
        if not otp or not user:
            raise Invalid("Nu avem un cod activ pentru acest email. Cere unul nou.")
        if _now() > db.utc(otp["expires_at"]):
            raise Invalid("Codul a expirat. Cere unul nou.")
        if otp["attempts"] >= OTP_MAX_ATTEMPTS:
            raise TooManyRequests("Prea multe încercări greșite. Cere un cod nou.")
        if not hmac.compare_digest(otp["code_hash"], _sha(f"{email}:{code}")):
            conn.execute(update(db.otp_codes).where(db.otp_codes.c.email == email).values(attempts=otp["attempts"] + 1))
            left = OTP_MAX_ATTEMPTS - otp["attempts"] - 1
            error = Invalid(f"Cod greșit. Mai ai {left} încercări." if left else "Cod greșit. Cere un cod nou.")
        else:
            conn.execute(delete(db.otp_codes).where(db.otp_codes.c.email == email))
            conn.execute(update(db.users).where(db.users.c.id == user["id"]).values(verified=True))
            token = _create_session(conn, user["id"])
    if error:  # ridicată după commit, ca încercarea greșită să rămână numărată
        raise error
    if not demo_mode():  # în demo, codul e pe ecran: emailul nu e dovedit, deci nu preluăm comenzi după email
        from app.core import services

        services.claim_orders(user["id"], email)
    return {"user": _user_out(user), "needs_verification": False, "email": email, "demo_code": None}, token


def login(email: str, password: str) -> tuple[dict, str | None]:
    """Întoarce (rezultat, token). Dacă contul nu e confirmat: token None și un cod nou."""
    try:
        email = norm_email(email)
    except Invalid:
        raise Unauthorized("Email sau parolă greșită.") from None
    with store.engine.begin() as conn:
        user = conn.execute(select(db.users).where(db.users.c.email == email)).mappings().first()
        ok = check_password(password, user["password_hash"] if user else _DUMMY_HASH)  # același timp și fără cont
        if not user or not ok:
            raise Unauthorized("Email sau parolă greșită.")
        if not user["verified"]:
            return _pending(email, _issue_code(conn, email)), None
        token = _create_session(conn, user["id"])
    return {"user": _user_out(user), "needs_verification": False, "email": email, "demo_code": None}, token


def logout(token: str | None) -> None:
    if token:
        with store.engine.begin() as conn:
            conn.execute(delete(db.sessions).where(db.sessions.c.token_hash == _sha(token)))


def user_for_token(token: str | None) -> dict | None:
    if not token:
        return None
    with store.engine.connect() as conn:
        row = conn.execute(
            select(db.users, db.sessions.c.expires_at.label("session_expires"))
            .join(db.sessions, db.sessions.c.user_id == db.users.c.id)
            .where(db.sessions.c.token_hash == _sha(token))
        ).mappings().first()
    if not row or _now() > db.utc(row["session_expires"]):
        return None
    return _user_out(row)


def update_profile(
    user_id: int, first_name: str, last_name: str, phone: str | None,
    birth_date: str | None = None, language: str | None = None, country: str | None = None,
) -> dict:
    """`birth_date`, `language` și `country` se schimbă doar dacă sunt date (None = lasă cum e)."""
    values: dict = {
        "first_name": " ".join(first_name.split()), "last_name": " ".join(last_name.split()),
        "phone": (phone or "").strip() or None,
    }
    if language:
        values["language"] = language
    if country:
        values["country"] = country
    with store.engine.begin() as conn:
        if birth_date:
            current = conn.execute(select(db.users.c.birth_date).where(db.users.c.id == user_id)).scalar()
            # Data nașterii se pune o singură dată: altfel un minor ar putea deveni „adult” din două clickuri.
            if current and current != birth_date:
                raise Invalid("Data nașterii nu se mai poate schimba.")
            values["birth_date"] = birth_date
        conn.execute(update(db.users).where(db.users.c.id == user_id).values(**values))
        return _user_out(conn.execute(select(db.users).where(db.users.c.id == user_id)).mappings().one())


def get_user(user_id: int) -> dict | None:
    """Contul, ca `User` (cu role, is_minor, language, country). Pentru celelalte module."""
    with store.engine.connect() as conn:
        row = conn.execute(select(db.users).where(db.users.c.id == user_id)).mappings().first()
    return _user_out(row) if row else None


def users_with_role(role: str) -> list[int]:
    with store.engine.connect() as conn:
        return [r[0] for r in conn.execute(select(db.users.c.id).where(db.users.c.role == role, db.users.c.verified))]


def change_password(user_id: int, current: str, new: str) -> None:
    check_password_rules(new)
    with store.engine.begin() as conn:
        stored = conn.execute(select(db.users.c.password_hash).where(db.users.c.id == user_id)).scalar()
        if not stored or not check_password(current, stored):
            raise Invalid("Parola actuală nu e corectă.")
        conn.execute(update(db.users).where(db.users.c.id == user_id).values(password_hash=hash_password(new)))


# ------------------------------------------------ dependențe FastAPI


def optional_user(request: Request) -> dict | None:
    return user_for_token(request.cookies.get(SESSION_COOKIE))


def require_user(request: Request) -> dict:
    user = optional_user(request)
    if not user:
        raise Unauthorized("Intră în cont ca să continui.")
    return user


_ROLE_NAMES = {"fan": "fan", "artist": "artist", "organizer": "organizator", "driver": "șofer"}


def require_role(*roles: str):
    """Dependență FastAPI: `user: dict = Depends(auth.require_role("artist"))`. 401 fără cont, 403 cu alt rol."""
    unknown = [r for r in roles if r not in ROLES]
    if unknown or not roles:
        raise ValueError(f"Rol necunoscut: {unknown or roles}")

    def dependency(request: Request) -> dict:
        user = require_user(request)
        if user["role"] not in roles:
            wanted = " sau ".join(_ROLE_NAMES[r] for r in roles)
            raise Forbidden(f"Pagina e doar pentru conturile de {wanted}.")
        return user

    return dependency
