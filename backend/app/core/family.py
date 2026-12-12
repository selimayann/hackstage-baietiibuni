"""Owner: Ayan. Familie (părinte–copil), brățări și evenimentele de la poartă.

- Legătura se face doar cu acordul amândurora: părintele cere un cod, copilul îl introduce.
- Părintele vede doar intrarea și ieșirea copilului pe la poartă (și soldul portofelului), nu locul în care se află.
- Poarta e montajul lui Petru (hardware/README.md): ESP32 trimite numele de pe brățară și evenimentul.
  Contul se găsește după brățara legată de el. În prototip numele ține loc de identificator; în producție
  ar fi UID-ul brățării.
- Organizatorul vede cifre și alerte, nu numele fanilor.
"""
from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, insert, or_, select, update

from app.core import db, notifications
from app.core.errors import Conflict, Forbidden, Invalid, NotFound
from app.core.store import store

INVITE_MINUTES = 30
MAX_CHILDREN = 6
MAX_PARENTS = 2
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # fără 0/O și 1/I, ca să nu se confunde la dictat
EVENTS = ("intrat", "iesit", "trecere_fara_scanare")
UNKNOWN_FAN = "necunoscut"
FIRST_FREE_BLE_ID = 10  # 1–9 sunt rezervate pentru numele scrise direct în firmware
RESERVED_NAMES = {"andrei", "maria", "ioana"}  # lista FANS din firmware: sunt ale conturilor de demo
_NAME = re.compile(r"^[^\W_](?:[^\W_]|[ \-]){1,39}$")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def local_hm(d: datetime) -> str:
    """Ora locală a festivalului (România), ca „18:42”."""
    try:
        from zoneinfo import ZoneInfo

        return db.utc(d).astimezone(ZoneInfo("Europe/Bucharest")).strftime("%H:%M")
    except Exception:  # fără baza de fusuri orare: ora României de iarnă
        return db.utc(d).astimezone(timezone(timedelta(hours=2))).strftime("%H:%M")


# ------------------------------------------------ părinte–copil


def children_of(parent_id: int) -> list[int]:
    with store.engine.connect() as conn:
        return list(conn.execute(
            select(db.family_links.c.child_id).where(db.family_links.c.parent_id == parent_id)
            .order_by(db.family_links.c.created_at)
        ).scalars())


def parents_of(child_id: int) -> list[int]:
    with store.engine.connect() as conn:
        return list(conn.execute(
            select(db.family_links.c.parent_id).where(db.family_links.c.child_id == child_id)
            .order_by(db.family_links.c.created_at)
        ).scalars())


def is_parent_of(parent_id: int, child_id: int) -> bool:
    with store.engine.connect() as conn:
        return conn.execute(select(db.family_links.c.parent_id).where(
            db.family_links.c.parent_id == parent_id, db.family_links.c.child_id == child_id,
        )).first() is not None


def create_invite(parent: dict) -> dict:
    """Părintele primește un cod pe care i-l dă copilului. Un singur cod activ pe părinte."""
    if parent["is_minor"]:
        raise Forbidden("Doar un adult poate adăuga un copil.")
    if len(children_of(parent["id"])) >= MAX_CHILDREN:
        raise Conflict(f"Poți lega cel mult {MAX_CHILDREN} copii de contul tău.")
    now = _now()
    expires = now + timedelta(minutes=INVITE_MINUTES)
    with store.engine.begin() as conn:
        conn.execute(delete(db.family_invites).where(
            or_(db.family_invites.c.parent_id == parent["id"], db.family_invites.c.expires_at < now)
        ))
        for _ in range(5):
            code = "".join(secrets.choice(_ALPHABET) for _ in range(6))
            if conn.execute(select(db.family_invites.c.code).where(db.family_invites.c.code == code)).first() is None:
                break
        conn.execute(insert(db.family_invites).values(code=code, parent_id=parent["id"], expires_at=expires))
    return {"code": code, "expires_at": expires.isoformat(timespec="seconds")}


def join(child: dict, code: str) -> list[dict]:
    """Copilul introduce codul primit de la părinte."""
    code = re.sub(r"[\s\-]", "", code).upper()
    with store.engine.begin() as conn:
        inv = conn.execute(select(db.family_invites).where(db.family_invites.c.code == code)).mappings().first()
        if not inv:
            raise Invalid("Codul nu e bun. Verifică-l cu părintele.")
        if _now() > db.utc(inv["expires_at"]):
            conn.execute(delete(db.family_invites).where(db.family_invites.c.code == code))
            error: Exception | None = Invalid("Codul a expirat. Cere-i părintelui unul nou.")
        else:
            error = None
            parent_id = inv["parent_id"]
            if parent_id == child["id"]:
                raise Invalid("Nu poți folosi propriul cod. Dă-l copilului.")
            links = db.family_links
            if conn.execute(select(links.c.parent_id).where(
                links.c.parent_id == child["id"], links.c.child_id == parent_id)).first():
                raise Invalid("Contul acesta e deja părintele tău în aplicație.")
            already = conn.execute(select(links.c.parent_id).where(
                links.c.parent_id == parent_id, links.c.child_id == child["id"])).first()
            if not already:
                n_parents = len(conn.execute(select(links.c.parent_id).where(links.c.child_id == child["id"])).all())
                if n_parents >= MAX_PARENTS:
                    raise Conflict(f"Contul tău e deja legat de {MAX_PARENTS} părinți.")
                n_children = len(conn.execute(select(links.c.child_id).where(links.c.parent_id == parent_id)).all())
                if n_children >= MAX_CHILDREN:
                    raise Conflict("Părintele a atins numărul maxim de copii legați.")
                conn.execute(insert(links).values(parent_id=parent_id, child_id=child["id"], created_at=_now()))
            conn.execute(delete(db.family_invites).where(db.family_invites.c.code == code))
    if error:  # ridicată după commit, ca și codul expirat să fie șters
        raise error
    if not already:
        from app.core import auth

        parent = auth.get_user(parent_id)
        notifications.notify(
            parent_id, "family", f"{child['first_name']} s-a legat de contul tău",
            "Vei fi anunțat când intră în festival și când iese.", link="/familie")
        if parent:
            notifications.notify(
                child["id"], "family", f"Contul tău e legat de {parent['first_name']}",
                "Vede când intri în festival și când ieși. Locul tău îl vede doar dacă pornești „Împarte locația mea”.",
                link="/familie")
    return members(child["id"])


def give_ticket(parent: dict, code: str, child_id: int | None, order_token: str | None = None) -> dict:
    """Cumpărătorul dă un bilet unui copil legat de contul lui (de exemplu locul în autobuz) sau, cu
    `child_id` None, îl ia înapoi. Copilul îl vede cu QR și e anunțat; cumpărător rămâne părintele."""
    from app.core import auth, docstore, services

    code = code.strip().upper()
    services.require_ticket_owner(code, order_token, parent["id"])
    if child_id is None:
        return services.assign_ticket(code, None)
    if not is_parent_of(parent["id"], child_id):
        raise Forbidden("Poți da bilete doar copiilor legați de contul tău, din pagina Familie.")
    if any(l["ticket_code"] == code for l in docstore.find("core.resale", status="active")):
        raise Conflict("Biletul e la revânzare. Retrage anunțul, apoi îl poți da mai departe.")
    child = auth.get_user(child_id)
    if not child:
        raise NotFound("Contul copilului nu mai există.")
    ticket = services.assign_ticket(code, child)
    what = ticket["product_name"] + (f", {ticket['event_title']}" if ticket.get("event_title") else "")
    notifications.notify(child_id, "family", f"Ai primit un bilet de la {parent['first_name']}", what, link=f"/bilet/{code}")
    return ticket


def remove(user_id: int, other_id: int) -> list[dict]:
    """Rupe legătura dintre cele două conturi. O poate face oricare dintre ele; celălalt e anunțat."""
    links = db.family_links
    with store.engine.begin() as conn:
        res = conn.execute(delete(links).where(or_(
            (links.c.parent_id == user_id) & (links.c.child_id == other_id),
            (links.c.parent_id == other_id) & (links.c.child_id == user_id),
        )))
        if not res.rowcount:
            raise NotFound("Contul acesta nu e legat de al tău.")
    from app.core import auth, services

    # biletele date copilului se întorc la părintele care le-a cumpărat
    services.unassign_tickets(user_id, other_id)
    services.unassign_tickets(other_id, user_id)

    me = auth.get_user(user_id)
    if me:
        notifications.notify(other_id, "family", f"{me['first_name']} a rupt legătura de familie",
                             "Conturile voastre nu mai sunt legate.", link="/familie")
    return members(user_id)


def members(user_id: int) -> list[dict]:
    """Copiii mei (cu starea de la poartă și soldul portofelului), apoi părinții mei."""
    from app.core import auth, wallet

    out = []
    for cid in children_of(user_id):
        u = auth.get_user(cid)
        if not u:
            continue
        inside, last = state_of(cid)
        out.append({
            "user_id": cid, "first_name": u["first_name"], "last_name": u["last_name"], "relation": "child",
            "is_minor": u["is_minor"], "inside": inside, "last_event": last, "wallet_balance": wallet.balance(cid),
        })
    for pid in parents_of(user_id):
        u = auth.get_user(pid)
        if u:  # copilul nu vede nimic despre părinte în afară de nume
            out.append({
                "user_id": pid, "first_name": u["first_name"], "last_name": u["last_name"], "relation": "parent",
                "is_minor": False, "inside": None, "last_event": None,
            })
    return out


def child_events(parent_id: int, child_id: int, limit: int = 50) -> list[dict]:
    if not is_parent_of(parent_id, child_id):
        raise Forbidden("Poți vedea doar copiii legați de contul tău.")
    return events_of(child_id, limit)


# ------------------------------------------------ brățări


def _wristband_out(r) -> dict:
    return {"display_name": r["display_name"], "ble_id": r["ble_id"], "rfid_uid": r["rfid_uid"]}


def get_wristband(user_id: int) -> dict | None:
    with store.engine.connect() as conn:
        r = conn.execute(select(db.wristbands).where(db.wristbands.c.user_id == user_id)).mappings().first()
    return _wristband_out(r) if r else None


def set_wristband(user_id: int, display_name: str, ble_id: int | None = None, rfid_uid: str | None = None) -> dict:
    """Leagă numele de pe brățară de cont. `ble_id` îl alege serverul, dacă nu e dat (conturile demo îl dau).

    `rfid_uid` e cipul brățării, pentru plata la stand: hex, 4–10 octeți; se ține cu majuscule, fără separatori.
    None îl lasă cum e, textul gol îl șterge. Un cip legat deja de alt cont: Conflict."""
    name = " ".join(display_name.split())
    if rfid_uid is not None:
        rfid_uid = re.sub(r"[\s:.\-]", "", str(rfid_uid)).upper()
        if rfid_uid and not re.fullmatch(r"(?:[0-9A-F]{2}){4,10}", rfid_uid):
            raise Invalid("Cipul brățării se scrie în hexa, între 4 și 10 octeți (de exemplu A1B2C3D4).")
    if not _NAME.match(name) or name.lower() == UNKNOWN_FAN:
        raise Invalid("Numele de pe brățară poate avea între 2 și 40 de litere, cifre, spații sau cratime.")
    key = name.lower()
    w = db.wristbands
    with store.engine.begin() as conn:
        taken = conn.execute(select(w.c.user_id).where(w.c.name_key == key)).scalar()
        if taken is not None and taken != user_id:
            raise Conflict("Numele e deja pe altă brățară. Alege altul.")
        if ble_id is None and key in RESERVED_NAMES and taken != user_id:
            # altfel oricine și-ar putea lua numele brățării de demo și ar primi evenimentele ei de la poartă
            raise Conflict("Numele e rezervat pentru brățările de demo. Alege altul.")
        mine = conn.execute(select(w).where(w.c.user_id == user_id)).mappings().first()
        used = set(conn.execute(select(w.c.ble_id).where(w.c.user_id != user_id)).scalars())
        if ble_id is None:
            ble_id = mine["ble_id"] if mine else next(
                (i for i in range(FIRST_FREE_BLE_ID, 256) if i not in used), None)
            if ble_id is None:
                raise Conflict("Nu mai sunt brățări libere.")
        elif not 0 <= ble_id <= 255 or ble_id in used:
            raise Conflict("Numărul brățării e deja folosit.")
        values = {"display_name": name, "name_key": key, "ble_id": ble_id}
        if rfid_uid is not None:
            if rfid_uid and conn.execute(
                    select(w.c.user_id).where(w.c.rfid_uid == rfid_uid, w.c.user_id != user_id)).first() is not None:
                raise Conflict("Cipul e deja legat de altă brățară.")
            rfid_uid = rfid_uid or None
            values["rfid_uid"] = rfid_uid
        if mine:
            conn.execute(update(w).where(w.c.user_id == user_id).values(**values))
        else:
            conn.execute(insert(w).values(user_id=user_id, rfid_uid=rfid_uid, **{k: v for k, v in values.items() if k != "rfid_uid"}))
        return _wristband_out(conn.execute(select(w).where(w.c.user_id == user_id)).mappings().one())


# ------------------------------------------------ poarta


def _event_out(r, mask: bool = False) -> dict:
    name = r["fan_name"]
    if mask and name.lower() != UNKNOWN_FAN:  # organizatorul nu vede numele fanilor
        name = name[:1].upper() + "***"
    return {
        "id": str(r["id"]), "event": r["event"], "gate": r["gate"], "fan_name": name,
        "at": db.utc(r["created_at"]).isoformat(timespec="seconds"),
    }


def events_of(user_id: int, limit: int = 50) -> list[dict]:
    g = db.gate_events
    with store.engine.connect() as conn:
        rows = conn.execute(
            select(g).where(g.c.user_id == user_id).order_by(g.c.id.desc()).limit(limit)).mappings().all()
    return [_event_out(r) for r in rows]


def state_of(user_id: int) -> tuple[bool | None, dict | None]:
    """(e înăuntru?, ultimul eveniment). (None, None) dacă nu a trecut încă pe la poartă."""
    last = events_of(user_id, 1)
    if not last:
        return None, None
    return last[0]["event"] == "intrat", last[0]


def record_event(fan_name: str, event: str, gate: str) -> dict:
    """Salvează evenimentul trimis de poartă și anunță pe cine trebuie."""
    if event not in EVENTS:
        raise Invalid("Eveniment necunoscut.")
    fan_name = " ".join(str(fan_name).split())[:80] or UNKNOWN_FAN
    gate = " ".join(str(gate).split())[:60] or "Poartă"
    now = _now()
    g = db.gate_events
    with store.engine.begin() as conn:
        user_id = None
        if event != "trecere_fara_scanare":
            user_id = conn.execute(
                select(db.wristbands.c.user_id).where(db.wristbands.c.name_key == fan_name.lower())).scalar()
        new_id = conn.execute(
            insert(g).values(created_at=now, user_id=user_id, fan_name=fan_name, event=event, gate=gate)
        ).inserted_primary_key[0]
    when = f"{gate} · {local_hm(now)}"

    if event == "trecere_fara_scanare":
        notifications.notify_role("organizer", "safety", "Trecere fără scanare", when, link="/organizator")
    elif user_id is not None:
        from app.core import auth, points

        user = auth.get_user(user_id)
        first = user["first_name"] if user else fan_name
        verb = "a intrat în festival" if event == "intrat" else "a ieșit din festival"
        notifications.notify_many(parents_of(user_id), "gate", f"{first} {verb}", when, link="/familie")
        if event == "intrat":
            points.award_once_per_day(user_id, "attendance", points.ATTENDANCE, "Ai intrat în festival")
        from app.core import location

        location.gate_seen(user_id, gate, event)  # WAVEZ 2: poarta e și ea un loc cunoscut
    return {"id": str(new_id), "event": event, "gate": gate, "fan_name": fan_name,
            "at": now.isoformat(timespec="seconds"), "user_id": user_id}


def overview(limit: int = 30) -> dict:
    """Ce vede organizatorul: câți sunt înăuntru, ultimele evenimente și trecerile fără scanare. Fără nume."""
    g = db.gate_events
    with store.engine.connect() as conn:
        rows = conn.execute(select(g).order_by(g.c.id.desc()).limit(5000)).mappings().all()
    last_by_fan: dict = {}
    for r in rows:  # de la cel mai nou: primul eveniment văzut pentru un fan e ultimul lui
        if r["event"] == "trecere_fara_scanare":
            continue
        who = r["user_id"] if r["user_id"] is not None else r["fan_name"].lower()
        last_by_fan.setdefault(who, r["event"])
    alerts = [r for r in rows if r["event"] == "trecere_fara_scanare"]
    return {
        "inside": sum(1 for e in last_by_fan.values() if e == "intrat"),
        "events": [_event_out(r, mask=True) for r in rows[:limit]],
        "alerts": [_event_out(r, mask=True) for r in alerts[:20]],
    }
