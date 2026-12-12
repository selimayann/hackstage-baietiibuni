"""Owner: Ayan. WAVEZ 2: reducerile pe care le poate da Aphelios. Regulile le ține serverul, nu asistentul.

- Organizatorul pune limitele: pornit sau oprit, procentul maxim, câte se dau în total și cât sunt valabile.
- Cel mult una pe cont într-o rundă. Organizatorul poate porni o rundă nouă.
- Procentul îl alege serverul (din 5 în 5, până la maxim). Fanii de la nivelul Maree în sus primesc maximul.
- Codul e personal: merge doar în coșul contului care l-a primit, o singură dată, până expiră.

Pentru Aphelios (Petru): `grant(user, reason)` întoarce mereu un dict, și la refuz. Vezi docs/API_CONTRACT.md.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.core import db, docstore, notifications
from app.core.errors import Invalid
from app.core.store import store

PREFIX = "APHELIOS-"
# codurile date înainte de redenumirea asistentului rămân valabile
OLD_PREFIXES = ("ZIRKA-",)
STEP = 5
DEFAULTS = {"enabled": True, "max_percent": 15, "total": 200, "valid_hours": 24, "round": 1}
LIMITS = {"max_percent": (5, 50), "total": (0, 100000), "valid_hours": (1, 168)}
LOYAL_POINTS = 500  # nivelul Maree
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime | None) -> str | None:
    return db.utc(d).isoformat(timespec="seconds") if d else None


def is_personal(code: str | None) -> bool:
    return bool(code) and code.strip().upper().startswith((PREFIX, *OLD_PREFIXES))


# ------------------------------------------------ setările organizatorului


def _settings() -> dict:
    return {**DEFAULTS, **(docstore.get("core.discounts", "settings") or {})}


def _stats(conn, rnd: int) -> tuple[int, int]:
    d = db.discounts
    given = conn.execute(select(func.count()).select_from(d).where(d.c.round == rnd)).scalar() or 0
    used = conn.execute(select(func.count()).select_from(d).where(d.c.round == rnd, d.c.used_at.is_not(None))).scalar() or 0
    return given, used


def settings() -> dict:
    s = _settings()
    with store.engine.connect() as conn:
        given, used = _stats(conn, s["round"])
    return {**s, "given": given, "used": used, "left": max(0, s["total"] - given)}


def set_settings(enabled: bool | None = None, max_percent: int | None = None, total: int | None = None,
                 valid_hours: int | None = None, new_round: bool = False) -> dict:
    s = _settings()
    for key, value in (("max_percent", max_percent), ("total", total), ("valid_hours", valid_hours)):
        if value is None:
            continue
        low, high = LIMITS[key]
        if not low <= value <= high:
            raise Invalid(f"Valoarea trebuie să fie între {low} și {high}.")
        s[key] = int(value)
    s["max_percent"] -= s["max_percent"] % STEP
    if enabled is not None:
        s["enabled"] = bool(enabled)
    if new_round:
        s["round"] += 1
    docstore.put("core.discounts", "settings", s)
    return settings()


# ------------------------------------------------ reducerile unui cont


def _out(r, now: datetime | None = None) -> dict:
    now = now or _now()
    expired = now > db.utc(r["expires_at"])
    return {
        "code": r["code"], "percent": r["percent"], "created_at": _iso(r["created_at"]),
        "expires_at": _iso(r["expires_at"]), "reason": r["reason"],
        "used": r["used_at"] is not None, "used_at": _iso(r["used_at"]), "used_order": r["used_order"],
        "expired": expired and r["used_at"] is None, "usable": not expired and r["used_at"] is None,
    }


def mine(user_id: int) -> list[dict]:
    d = db.discounts
    with store.engine.connect() as conn:
        rows = conn.execute(select(d).where(d.c.user_id == user_id).order_by(d.c.created_at.desc())).mappings().all()
    return [_out(r) for r in rows]


def _pick_percent(user_id: int, max_percent: int) -> int:
    from app.core import points

    if points.lifetime(user_id) >= LOYAL_POINTS:
        return max_percent
    return secrets.choice(range(STEP, max_percent + 1, STEP))


def grant(user: dict, reason: str = "") -> dict:
    """Aphelios cere o reducere pentru om. Întoarce {granted, message, discount}; un refuz nu e o eroare."""
    uid = user["id"]
    s = _settings()
    d = db.discounts
    with store.engine.connect() as conn:
        have = conn.execute(select(d).where(d.c.user_id == uid, d.c.round == s["round"])).mappings().first()
        given, _ = _stats(conn, s["round"])
    if have:
        out = _out(have)
        msg = (f"Ai deja o reducere de {out['percent']}%: codul {out['code']}." if out["usable"]
               else "Ai primit deja o reducere. Se dă una singură de cont.")
        return {"granted": False, "message": msg, "discount": out}
    if not s["enabled"]:
        return {"granted": False, "message": "Acum nu se dau reduceri.", "discount": None}
    if given >= s["total"]:
        return {"granted": False, "message": "Reducerile de azi s-au terminat.", "discount": None}
    now = _now()
    row = {
        "code": PREFIX + "".join(secrets.choice(_ALPHABET) for _ in range(6)), "user_id": uid, "round": s["round"],
        "percent": _pick_percent(uid, s["max_percent"]), "reason": " ".join(str(reason or "").split())[:200] or None,
        "created_at": now, "expires_at": now + timedelta(hours=s["valid_hours"]), "used_at": None, "used_order": None,
    }
    try:
        with store.engine.begin() as conn:
            # Numărăm din nou în aceeași tranzacție; pe cont, unicitatea o ține baza de date.
            if _stats(conn, s["round"])[0] >= s["total"]:
                return {"granted": False, "message": "Reducerile de azi s-au terminat.", "discount": None}
            conn.execute(insert(d).values(**row))
    except IntegrityError:  # două cereri în același timp pentru același cont
        return grant(user, reason)
    out = _out(row, now)
    notifications.notify(uid, "wallet", f"Ai primit {row['percent']}% reducere",
                         f"Codul {row['code']} e doar al tău. Pune-l în coș până expiră.", link="/reduceri")
    return {"granted": True, "message": f"Ai primit {row['percent']}% reducere. Codul tău e {row['code']}.",
            "discount": out}


# ------------------------------------------------ folosirea în coș


def _get(code: str):
    with store.engine.connect() as conn:
        return conn.execute(select(db.discounts).where(db.discounts.c.code == code.strip().upper())).mappings().first()


def percent_of(code: str) -> int:
    r = _get(code)
    return r["percent"] if r else 0


def check(code: str, user_id: int | None, owner_required: bool = True) -> str:
    """Codul curățat, dacă se poate folosi. Altfel `Invalid`, cu un mesaj pe înțelesul omului."""
    code = code.strip().upper()
    r = _get(code)
    if not r:
        raise Invalid("Codul de reducere nu există.")
    if owner_required:
        if user_id is None:
            raise Invalid("Intră în cont ca să folosești reducerea primită de la Aphelios.")
        if r["user_id"] != user_id:
            raise Invalid("Reducerea asta e a altui cont.")
    if r["used_at"] is not None:
        raise Invalid("Reducerea a fost deja folosită.")
    if _now() > db.utc(r["expires_at"]):
        raise Invalid("Reducerea a expirat.")
    return code


def claim(code: str, user_id: int | None, order_number: str) -> None:
    """La plată: marchează reducerea ca folosită. A doua încercare, chiar în același timp, e refuzată."""
    code = check(code, user_id)
    d = db.discounts
    with store.engine.begin() as conn:
        done = conn.execute(update(d).where(d.c.code == code, d.c.used_at.is_(None))
                            .values(used_at=_now(), used_order=order_number)).rowcount
    if not done:
        raise Invalid("Reducerea a fost deja folosită.")
