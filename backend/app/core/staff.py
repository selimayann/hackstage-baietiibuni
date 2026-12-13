"""Owner: Ayan. Conturile de șofer de autobuz, ținute de organizator.

Șoferul nu își face singur cont. Organizatorul îl adaugă (nume, email, telefon, o notă: linia, tura), iar contul
primește rolul `driver`, cel cerut de „Modul șofer” al lui Robert (scanarea QR-urilor la urcare, GPS-ul cursei).
Șoferul intră cu un link de o singură folosire, fără parolă: organizatorul i-l arată ca QR sau i-l trimite.

- Un cont pe om, nu un link comun: fiecare bilet scanat rămâne legat de șoferul care l-a scanat.
- Linkul ține 72 de ore și merge o singură dată. Unul nou îl anulează pe cel vechi.
- Dezactivat: contul rămâne în listă, dar pierde rolul, sesiunile și linkurile. Se poate activa la loc.
- Șters: doar conturile făcute de aici se șterg cu totul. Un cont care exista dinainte (sau cel de demo) pierde
  doar rolul de șofer.

Datele în plus (nota, cine l-a adăugat, starea) stau în `docstore`, la `core.staff.drivers` (cheia = id-ul contului).
Linkurile stau la `core.staff.links`, cu cheia = hash-ul codului: codul în clar nu se păstrează.
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, insert, select, update

from app.core import auth, db, docstore
from app.core.errors import Conflict, Forbidden, Invalid, NotFound, Unauthorized
from app.core.store import store

DRIVERS = "core.staff.drivers"
LINKS = "core.staff.links"
LINK_HOURS = 72
MAX_DRIVERS = 200
SEATS_MIN, SEATS_MAX = 8, 90         # câte scaune poate avea un autobuz (microbuz … autocar supraetajat)
STANDING_MAX = 60
# treptele de ocupare, după procentul de locuri luate
LEVELS = ((100, "plin", "Plin"), (80, "aproape-plin", "Aproape plin"), (50, "se-umple", "Se umple"), (0, "liber", "Liber"))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime | None) -> str | None:
    return db.utc(d).isoformat() if d else None


def _sha(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _organizer(user: dict) -> None:
    if user["role"] != "organizer":
        raise Forbidden("Doar organizatorul ține conturile de șoferi.")


def _clean(text: str | None, limit: int) -> str:
    return " ".join(str(text or "").split())[:limit]


def _name(first: str | None, last: str | None) -> tuple[str, str]:
    first, last = _clean(first, 60), _clean(last, 60)
    if len(first) < 2 or len(last) < 2:
        raise Invalid("Scrie prenumele și numele șoferului.")
    return first, last


def _phone(phone: str | None) -> str | None:
    phone = _clean(phone, 20)
    if phone and not (6 <= len(phone.replace(" ", "")) <= 20 and all(c.isdigit() or c in "+ ()-" for c in phone)):
        raise Invalid("Telefonul nu arată a număr de telefon.")
    return phone or None


def _row(conn, user_id: int):
    return conn.execute(select(db.users).where(db.users.c.id == user_id)).mappings().first()


def _is_demo(email: str) -> bool:
    return email.endswith("@wavez.demo")


def _drop_links(user_id: int) -> None:
    """Linkurile omului nu mai merg. (docstore are tranzacția lui: nu se cheamă dintr-o tranzacție deschisă.)"""
    for link in docstore.find(LINKS, user_id=user_id):
        docstore.delete(LINKS, link["key"])


def _out(row, meta: dict, last_login: datetime | None, link: dict | None) -> dict:
    return {
        "id": row["id"], "first_name": row["first_name"], "last_name": row["last_name"], "email": row["email"],
        "phone": row["phone"], "note": meta.get("note"), "active": row["role"] == "driver",
        "seats": meta.get("seats"), "standing": meta.get("standing"),   # autobuzul lui; None = cel din orar
        "created_at": meta.get("created_at") or _iso(row["created_at"]),
        "last_login": _iso(last_login),
        # un link nefolosit și neexpirat: organizatorul vede că șoferul încă n-a intrat cu el
        "link_expires": link["expires_at"] if link else None,
        "managed": bool(meta.get("managed")),     # făcut din tabloul ăsta: se poate șterge cu totul
        "demo": _is_demo(row["email"]),
    }


def list_drivers(organizer: dict) -> list[dict]:
    """Toți șoferii: conturile cu rolul `driver` și cele făcute de aici care sunt acum dezactivate."""
    _organizer(organizer)
    metas = {int(m["user_id"]): m for m in docstore.find(DRIVERS)}
    now = _now()
    links: dict[int, dict] = {}
    for link in docstore.find(LINKS):
        if not link.get("used_at") and datetime.fromisoformat(link["expires_at"]) > now:
            links[int(link["user_id"])] = link
    with store.engine.connect() as conn:
        rows = conn.execute(select(db.users).where(
            (db.users.c.role == "driver") | (db.users.c.id.in_(list(metas) or [-1])))).mappings().all()
        seen = dict(conn.execute(
            select(db.sessions.c.user_id, func.max(db.sessions.c.created_at))
            .where(db.sessions.c.user_id.in_([r["id"] for r in rows] or [-1])).group_by(db.sessions.c.user_id)).all())
    out = [_out(r, metas.get(r["id"], {}), seen.get(r["id"]) or _when(metas.get(r["id"], {}).get("last_login")), links.get(r["id"]))
           for r in rows]
    out.sort(key=lambda d: (not d["active"], d["last_name"].lower(), d["first_name"].lower()))
    return out


def _when(text: str | None) -> datetime | None:
    return datetime.fromisoformat(text) if text else None


def _one(organizer: dict, user_id: int) -> dict:
    return next((d for d in list_drivers(organizer) if d["id"] == user_id), None) or _missing()


def _missing():
    raise NotFound("Șoferul nu există.")


def _link(user_id: int) -> dict:
    """Un link nou de intrare. Cele vechi ale aceluiași om nu mai merg."""
    _drop_links(user_id)
    token = secrets.token_urlsafe(24)
    key = _sha(token)
    expires = _now() + timedelta(hours=LINK_HOURS)
    docstore.put(LINKS, key, {"key": key, "user_id": user_id, "expires_at": expires.isoformat(), "used_at": None})
    return {"token": token, "expires_at": expires.isoformat()}


def create_driver(organizer: dict, first_name: str, last_name: str, email: str, phone: str | None = None,
                  note: str | None = None) -> dict:
    """Cont nou de șofer, fără parolă: intră doar cu linkul. Întoarce șoferul și primul lui link."""
    _organizer(organizer)
    first, last = _name(first_name, last_name)
    email = auth.norm_email(email)
    phone = _phone(phone)
    if len(docstore.keys(DRIVERS)) >= MAX_DRIVERS:
        raise Conflict(f"Ai deja {MAX_DRIVERS} de șoferi.")
    now = _now()
    with store.engine.begin() as conn:
        if conn.execute(select(db.users.c.id).where(db.users.c.email == email)).first():
            raise Conflict("Există deja un cont cu emailul ăsta. Folosește alt email pentru contul de șofer.")
        user_id = conn.execute(insert(db.users).values(
            email=email, password_hash=auth.hash_password(secrets.token_urlsafe(32)),   # parolă pe care n-o știe nimeni
            first_name=first, last_name=last, phone=phone, verified=True, created_at=now, role="driver",
        )).inserted_primary_key[0]
    docstore.put(DRIVERS, str(user_id), {
        "user_id": user_id, "note": _clean(note, 120) or None, "managed": True,
        "created_at": now.isoformat(), "created_by": organizer["id"],
    })
    link = _link(user_id)
    return {"driver": _one(organizer, user_id), "link": link}


def update_driver(organizer: dict, user_id: int, first_name: str | None = None, last_name: str | None = None,
                  phone: str | None = None, note: str | None = None, active: bool | None = None,
                  seats: int | None = None, standing: int | None = None) -> dict:
    """Schimbă numele, telefonul, nota sau starea. Câmpurile lipsă (None) rămân cum sunt."""
    _organizer(organizer)
    current = _one(organizer, user_id)
    values: dict = {}
    if first_name is not None or last_name is not None:
        values["first_name"], values["last_name"] = _name(
            current["first_name"] if first_name is None else first_name,
            current["last_name"] if last_name is None else last_name)
    if phone is not None:
        values["phone"] = _phone(phone)
    if active is not None:
        values["role"] = "driver" if active else "fan"
    meta = docstore.get(DRIVERS, str(user_id)) or {"user_id": user_id, "managed": False}
    if note is not None:
        meta["note"] = _clean(note, 120) or None
    if seats is not None or standing is not None:
        meta.update(_capacity(seats, standing, meta))
    with store.engine.begin() as conn:
        if values:
            conn.execute(update(db.users).where(db.users.c.id == user_id).values(**values))
        if active is False:
            last = conn.execute(select(func.max(db.sessions.c.created_at)).where(db.sessions.c.user_id == user_id)).scalar()
            if last:
                meta["last_login"] = _iso(last)     # sesiunile dispar acum; ținem minte când a intrat ultima dată
            conn.execute(delete(db.sessions).where(db.sessions.c.user_id == user_id))   # scos din aplicație pe loc
    if active is False:
        _drop_links(user_id)
    docstore.put(DRIVERS, str(user_id), meta)        # și un cont dezactivat rămâne în listă
    return _one(organizer, user_id)


def new_link(organizer: dict, user_id: int) -> dict:
    _organizer(organizer)
    if not _one(organizer, user_id)["active"]:
        raise Conflict("Contul e dezactivat. Activează-l întâi.")
    return _link(user_id)


def delete_driver(organizer: dict, user_id: int) -> dict:
    """Șterge contul făcut de aici. La un cont care exista dinainte (sau la cel de demo) scoate doar rolul de șofer."""
    _organizer(organizer)
    current = _one(organizer, user_id)
    whole = current["managed"] and not current["demo"]
    _drop_links(user_id)
    with store.engine.begin() as conn:
        conn.execute(delete(db.sessions).where(db.sessions.c.user_id == user_id))
        if whole:
            conn.execute(delete(db.users).where(db.users.c.id == user_id))
        else:
            conn.execute(update(db.users).where(db.users.c.id == user_id).values(role="fan"))
    docstore.delete(DRIVERS, str(user_id))
    return {"deleted": whole, "drivers": list_drivers(organizer)}


def login_with_link(token: str) -> tuple[dict, str]:
    """Șoferul deschide linkul: codul se consumă și primește o sesiune obișnuită. Întoarce (rezultat, token de sesiune)."""
    bad = Unauthorized("Linkul nu mai e bun. Cere-i organizatorului unul nou.")
    token = (token or "").strip()
    if not 16 <= len(token) <= 80:
        raise bad
    key = _sha(token)
    link = docstore.get(LINKS, key)
    if not link or link.get("used_at") or datetime.fromisoformat(link["expires_at"]) <= _now():
        raise bad
    with store.engine.begin() as conn:
        user = _row(conn, int(link["user_id"]))
        if not user or user["role"] != "driver":
            raise bad
        session = auth._create_session(conn, user["id"])
    docstore.put(LINKS, key, {**link, "used_at": _now().isoformat()})    # o singură folosire
    return {"user": auth._user_out(user), "needs_verification": False, "email": user["email"], "demo_code": None}, session


# ------------------------------------------------ autobuzul șoferului: câte locuri are și cine stă pe ele
#
# Rezervările și scanările sunt ale lui Robert (app/buses/**). De aici doar le citim, pentru schița autobuzului.

def _capacity(seats: int | None, standing: int | None, meta: dict) -> dict:
    out = {}
    if seats is not None:
        if not SEATS_MIN <= int(seats) <= SEATS_MAX:
            raise Invalid(f"Autobuzul are între {SEATS_MIN} și {SEATS_MAX} de scaune.")
        out["seats"] = int(seats)
    if standing is not None:
        if not 0 <= int(standing) <= STANDING_MAX:
            raise Invalid(f"Locurile în picioare sunt între 0 și {STANDING_MAX}.")
        out["standing"] = int(standing)
    return out


def _schedule_bus() -> dict:
    """Autobuzul din orarul lui Robert: câte scaune are, câte se vând numerotate, câți în picioare."""
    try:
        from app.buses import schedule

        bus = schedule.data()["bus"]
        return {"seats": int(bus["seats"]), "reserved_seats": int(bus["reserved_seats"]), "standing": int(bus["standing"])}
    except Exception:   # fără modulul de autobuze: valori obișnuite pentru un autocar
        return {"seats": 45, "reserved_seats": 20, "standing": 15}


def _driver(user: dict) -> None:
    if user["role"] != "driver":
        raise Forbidden("Doar pentru șoferi.")


def bus_settings(user: dict) -> dict:
    meta = docstore.get(DRIVERS, str(user["id"])) or {}
    base = _schedule_bus()
    return {"seats": int(meta.get("seats") or base["seats"]), "standing": int(meta["standing"] if meta.get("standing") is not None else base["standing"]),
            "numbered": base["reserved_seats"], "custom": meta.get("seats") is not None,
            "limits": {"seats_min": SEATS_MIN, "seats_max": SEATS_MAX, "standing_max": STANDING_MAX}}


def set_bus(user: dict, seats: int | None = None, standing: int | None = None) -> dict:
    """Șoferul își spune autobuzul, din contul lui: câte scaune și câte locuri în picioare."""
    _driver(user)
    meta = docstore.get(DRIVERS, str(user["id"])) or {"user_id": user["id"], "managed": False}
    meta.update(_capacity(seats, standing, meta))
    docstore.put(DRIVERS, str(user["id"]), meta)
    return bus_view(user)


def _driving(user: dict) -> dict | None:
    """Cursa pe care o face șoferul acum (pornită din „Modul șofer”), cu pasagerii ei și cu biletele scanate de el."""
    try:
        from app.buses import bookings, live
    except ImportError:
        return None
    run_id = live.driving(user)
    run = bookings.run(run_id) if run_id else None
    if not run:
        return None
    # Robert: pasagerii cu loc vin din aceeași listă ca în „Modul șofer”: rezervările vechi și biletele din coș
    booked = [b for b in bookings.passengers(run_id) if b["status"] != "cancelled"]
    # biletele nerezervate nu țin de o cursă: le numărăm pe cele scanate de șoferul ăsta, pe cursa asta
    # (rezervările vechi au used_run; cele din coș sunt notate la scanare în bus.free_scans)
    free = [b for b in docstore.find(bookings.COL, used_run=run_id, kind="free") if b.get("used_by") == user["id"]]
    free += docstore.find(bookings.FREE_SCANS, run_id=run_id, used_by=user["id"])
    return {"run": run, "booked": booked, "free": free}


def _level(taken: int, total: int) -> dict:
    percent = round(100 * taken / total) if total else 0
    key, label = next((k, l) for limit, k, l in LEVELS if percent >= limit)
    return {"taken": taken, "total": total, "percent": min(percent, 100), "key": key, "label": label}


def bus_view(user: dict, bus: int = 1) -> dict:
    """Schița autobuzului pentru șofer: fiecare scaun cu starea lui, cine e pe el și cât de plin e autobuzul."""
    _driver(user)
    settings = bus_settings(user)
    seats_total, numbered = settings["seats"], min(settings["numbered"], settings["seats"])
    state = _driving(user)
    seats = [{"n": n, "zone": "numbered" if n <= numbered else "open", "state": "free", "name": None, "stop": None}
             for n in range(1, seats_total + 1)]
    out = {"settings": settings, "run": None, "bus": 1, "buses": 1, "seats": seats, "warnings": [],
           "levels": {"numbered": _level(0, numbered), "open": _level(0, seats_total - numbered),
                      "standing": _level(0, settings["standing"]), "all": _level(0, seats_total + settings["standing"])},
           "expected": 0, "on_board": 0}
    if not state:
        return out
    run = state["run"]
    buses = max(1, int(run.get("buses") or 1))
    bus = min(max(1, int(bus or 1)), buses)
    mine = [b for b in state["booked"] if b["kind"] == "reserved" and int(b.get("bus") or 1) == bus]
    boarded_numbered = expected = 0
    for b in mine:
        n = int(b["seat"])
        used = b["status"] == "used"
        boarded_numbered += used
        expected += not used
        if n > seats_total:
            out["warnings"].append(f"Locul {n} e vândut, dar autobuzul tău are {seats_total} de scaune. Așază omul pe un loc liber.")
            continue
        seats[n - 1].update(state="boarded" if used else "expected", name=b.get("first_name") or "pasager", stop=b.get("stop_name"),
                            zone="numbered")
    # nerezervații stau unde vor: îi arătăm ca număr, pe primele scaune libere din zona fără numere
    open_boarded = len(state["free"])
    left = open_boarded
    for seat in seats:
        if left and seat["zone"] == "open" and seat["state"] == "free":
            seat["state"] = "open-taken"
            left -= 1
    standing = [b for b in state["booked"] if b["kind"] == "standing"]
    standing_boarded = sum(1 for b in standing if b["status"] == "used" and (b.get("used_by") in (None, user["id"])))
    expected += sum(1 for b in standing if b["status"] != "used")
    on_board = boarded_numbered + open_boarded + standing_boarded
    out.update(
        run={"id": run["id"], "line_name": run.get("line_name"), "direction": run.get("direction"),
             "departs_at": run.get("departs_at"), "arrives_at": run.get("arrives_at")},
        bus=bus, buses=buses, expected=expected, on_board=on_board,
        standing=[{"name": b.get("first_name") or "pasager", "stop": b.get("stop_name"), "boarded": b["status"] == "used"}
                  for b in standing],
        levels={
            "numbered": _level(sum(1 for b in mine), numbered),            # vândute, urcate sau nu
            "open": _level(open_boarded, seats_total - numbered),
            "standing": _level(len(standing), settings["standing"]),
            "all": _level(len(mine) + open_boarded + len(standing), seats_total + settings["standing"]),
        },
    )
    return out
