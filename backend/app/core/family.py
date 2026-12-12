"""Owner: Ayan. Familie (părinte–copil), brățări și evenimentele de la poartă.

- Legătura se face doar cu acordul amândurora: părintele cere un cod, copilul îl introduce.
- Părintele vede intrarea și ieșirea copilului pe la poartă, soldul și cât a cheltuit (nu și ce a cumpărat).
  Locul îl vede doar dacă și copilul își împarte locația (core/location.py).
- Părintele poate pune o limită de cheltuit pe zi și își poate chema copilul; copilul poate cere ajutor.
- Poarta e montajul lui Petru (hardware/README.md): ESP32 trimite numele de pe brățară și evenimentul.
  Contul se găsește după brățara legată de el. În prototip numele ține loc de identificator; în producție
  ar fi UID-ul brățării.
- Organizatorul vede cifre și alerte, nu numele fanilor.
"""
from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, insert, or_, select, update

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
            "spent_today": spent_today(cid), "daily_limit": daily_limit(cid), "sos": active_sos(cid),
        })
    for pid in parents_of(user_id):
        u = auth.get_user(pid)
        if u:  # copilul nu vede nimic despre părinte în afară de nume
            out.append({
                "user_id": pid, "first_name": u["first_name"], "last_name": u["last_name"], "relation": "parent",
                "is_minor": False, "inside": None, "last_event": None, "call": active_call(pid, user_id),
            })
    return out


def child_events(parent_id: int, child_id: int, limit: int = 50) -> list[dict]:
    if not is_parent_of(parent_id, child_id):
        raise Forbidden("Poți vedea doar copiii legați de contul tău.")
    return events_of(child_id, limit)


# ------------------------------------------------ limita zilei, ziua copilului, „vino la mine”, ajutor

LIMITS = "core.family_limits"        # limita de cheltuit pe zi, pusă de părinte: {child_id, daily_limit, set_by}
SOS = "core.family_sos"              # cererea de ajutor a copilului: cel mult una activă pe copil
CALLS = "core.family_calls"          # „vino la mine”: una activă pe (părinte, copil)
REFUSALS = "core.family_refusals"    # plățile refuzate (alcool, limită), ca părintele să le vadă în ziua copilului
MIN_DAILY_LIMIT = 10
MAX_DAILY_LIMIT = 2000
CALL_MINUTES = 30
SOS_HOURS = 6
DAY_HOURS = 24


def _lei(amount: float) -> str:
    return f"{amount:.2f}".rstrip("0").rstrip(".").replace(".", ",") + " lei"


def _iso(d: datetime) -> str:
    return db.utc(d).isoformat(timespec="seconds")


def _fresh(doc: dict | None, **age) -> dict | None:
    """Documentul, doar dacă nu e mai vechi decât vârsta dată."""
    if not doc:
        return None
    try:
        at = datetime.fromisoformat(doc["at"])
    except (KeyError, ValueError):
        return None
    return doc if _now() - db.utc(at) <= timedelta(**age) else None


def day_start(now: datetime | None = None) -> datetime:
    """Miezul nopții de azi, la ora României."""
    now = now or _now()
    try:
        from zoneinfo import ZoneInfo

        tz = ZoneInfo("Europe/Bucharest")
    except Exception:  # fără baza de fusuri orare: ora României de iarnă
        tz = timezone(timedelta(hours=2))
    return now.astimezone(tz).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)


def _require_parent(parent_id: int, child_id: int) -> None:
    if not is_parent_of(parent_id, child_id):
        raise Forbidden("Poți face asta doar pentru copiii legați de contul tău.")


def daily_limit(user_id: int) -> float | None:
    from app.core import docstore

    doc = docstore.get(LIMITS, str(user_id))
    return float(doc["daily_limit"]) if doc and doc.get("daily_limit") is not None else None


def spent_today(user_id: int, conn=None) -> float:
    """Cât a plătit azi din portofel (de la miezul nopții, ora României)."""
    t = db.wallet_tx
    stmt = select(func.coalesce(func.sum(t.c.amount), 0)).where(
        t.c.user_id == user_id, t.c.type == "purchase", t.c.created_at >= day_start())
    if conn is not None:
        return round(-float(conn.execute(stmt).scalar() or 0), 2)
    with store.engine.connect() as c:
        return round(-float(c.execute(stmt).scalar() or 0), 2)


def set_limit(parent: dict, child_id: int, amount: float | None) -> list[dict]:
    """Părintele pune (sau scoate, cu None) limita de cheltuit pe zi a copilului. Copilul e anunțat."""
    from app.core import docstore

    _require_parent(parent["id"], child_id)
    if amount is None:
        docstore.delete(LIMITS, str(child_id))
        notifications.notify(child_id, "wallet", f"{parent['first_name']} a scos limita de pe brățară",
                             "Poți cheltui cât ai în portofel.", link="/portofel")
    else:
        amount = round(float(amount), 2)
        if not MIN_DAILY_LIMIT <= amount <= MAX_DAILY_LIMIT:
            raise Invalid(f"Limita pe zi poate fi între {MIN_DAILY_LIMIT} și {MAX_DAILY_LIMIT} de lei.")
        docstore.put(LIMITS, str(child_id), {"child_id": child_id, "daily_limit": amount, "set_by": parent["id"]})
        notifications.notify(child_id, "wallet", f"{parent['first_name']} a pus o limită pe brățară",
                             f"Poți cheltui cel mult {_lei(amount)} pe zi.", link="/portofel")
    return members(parent["id"])


def payment_refused(user: dict, why: str, what: str, total: float, stand: str | None) -> None:
    """O plată refuzată din portofelul unui copil legat: părinții află și o văd în ziua copilului.

    `why`: „adult” (produs doar pentru adulți) sau „limit” (limita zilei)."""
    from app.core import docstore

    parents = parents_of(user["id"])
    if not parents:
        return
    now = _now()
    cutoff = now - timedelta(hours=DAY_HOURS * 2)
    for old in docstore.find(REFUSALS, child_id=user["id"]):  # păstrăm doar ultimele două zile
        if db.utc(datetime.fromisoformat(old["at"])) < cutoff:
            docstore.delete(REFUSALS, old["key"])
    key = f"{user['id']}:{int(now.timestamp() * 1000)}"
    docstore.put(REFUSALS, key, {"key": key, "child_id": user["id"], "why": why, "what": what,
                                 "total": round(total, 2), "stand": stand, "at": now.isoformat()})
    where = f" la {stand}" if stand else ""
    name = user["first_name"]
    if why == "adult":
        notifications.notify_many(parents, "family", f"{name} a încercat să cumpere {what}",
                                  f"Plata a fost refuzată{where}: produsul e doar pentru adulți.", link="/familie")
    else:
        notifications.notify_many(parents, "family", f"{name} a atins limita de azi",
                                  f"O plată de {_lei(total)}{where} a fost refuzată. Poți ridica limita din pagina Familie.",
                                  link="/familie")


def day(parent_id: int, child_id: int) -> dict:
    """Ziua copilului, pentru părinte: poarta, banii și plățile refuzate din ultimele 24 de ore, cele mai noi primele.

    La plăți se vede suma și standul, nu și produsul."""
    from app.core import docstore, wallet

    _require_parent(parent_id, child_id)
    since = _now() - timedelta(hours=DAY_HOURS)
    g, t = db.gate_events, db.wallet_tx
    with store.engine.connect() as conn:
        gates = conn.execute(select(g).where(g.c.user_id == child_id, g.c.created_at >= since)
                             .order_by(g.c.id.desc()).limit(40)).mappings().all()
        txs = conn.execute(select(t).where(t.c.user_id == child_id, t.c.created_at >= since)
                           .order_by(t.c.id.desc()).limit(40)).mappings().all()
    events = [{
        "id": f"g{r['id']}", "kind": "gate_in" if r["event"] == "intrat" else "gate_out",
        "title": "A intrat în festival" if r["event"] == "intrat" else "A ieșit din festival",
        "detail": r["gate"], "amount": None, "at": _iso(r["created_at"]), "_t": db.utc(r["created_at"]),
    } for r in gates]
    for r in txs:
        amount = round(r["amount"], 2)
        if r["type"] == "topup":
            title, detail = f"A primit {_lei(amount)}", r["description"]
        elif r["type"] == "purchase":
            title, detail = f"A plătit {_lei(-amount)}", r["vendor"] or "Din aplicație"
        else:
            title, detail = f"S-au întors {_lei(-amount)}", r["description"]
        events.append({"id": f"w{r['id']}", "kind": r["type"], "title": title, "detail": detail,
                       "amount": amount, "at": _iso(r["created_at"]), "_t": db.utc(r["created_at"])})
    for d in docstore.find(REFUSALS, child_id=child_id):
        at = db.utc(datetime.fromisoformat(d["at"]))
        if at < since:
            continue
        title = "Alcool refuzat: doar 18+" if d["why"] == "adult" else f"Plată de {_lei(d['total'])} refuzată: limita zilei"
        events.append({"id": f"r{d['key']}", "kind": "refused", "title": title, "detail": d.get("stand"),
                       "amount": None, "at": _iso(at), "_t": at})
    events.sort(key=lambda e: e.pop("_t"), reverse=True)   # ordinea exactă, nu cea la secundă
    return {"events": events[:60], "spent_today": spent_today(child_id), "daily_limit": daily_limit(child_id),
            "balance": wallet.balance(child_id)}


def my_safety(user: dict) -> dict:
    """Ce vede copilul despre el: limita pusă de părinte, cât a cheltuit azi și cererea lui de ajutor."""
    return {"daily_limit": daily_limit(user["id"]), "spent_today": spent_today(user["id"]),
            "sos": active_sos(user["id"])}


# --- ajutor


def active_sos(child_id: int) -> dict | None:
    from app.core import docstore

    return _fresh(docstore.get(SOS, str(child_id)), hours=SOS_HOURS)


def sos(child: dict, note: str | None = None) -> dict:
    """Copilul cere ajutor: părinții primesc pe loc o alertă, cu locul lui dacă își împarte locația."""
    from app.core import docstore, location

    parents = parents_of(child["id"])
    if not parents:
        raise Conflict("Contul tău nu e legat de un părinte. Leagă-l întâi, din pagina Familie.")
    now = _now()
    place = location.status(child["id"])["place"]
    note = " ".join(str(note or "").split())[:120] or None
    doc = {"child_id": child["id"], "at": _iso(now), "note": note, "zone": place["zone"] if place else None,
           "zone_name": place["zone_name"] if place else None, "ack_by": None}
    docstore.put(SOS, str(child["id"]), doc)
    where = (f"E lângă {place['zone_name']}." if place and place["zone_name"]
             else "Nu își împarte locația: vezi ultima trecere pe la poartă.")
    notifications.notify_many(
        parents, "safety", f"{child['first_name']} are nevoie de tine",
        f"A cerut ajutor la {local_hm(now)}. {where}" + (f" „{note}”" if note else ""),
        link=f"/familie?copil={child['id']}")
    return doc


def sos_ack(parent: dict, child_id: int) -> dict:
    """Părintele a văzut alerta și pornește spre copil; copilul află."""
    from app.core import docstore

    _require_parent(parent["id"], child_id)
    doc = active_sos(child_id)
    if not doc:
        raise NotFound("Nu e nicio cerere de ajutor deschisă.")
    if not doc.get("ack_by"):
        doc["ack_by"] = parent["first_name"]
        docstore.put(SOS, str(child_id), doc)
        notifications.notify(child_id, "safety", f"{parent['first_name']} vine la tine",
                             "A văzut cererea ta de ajutor. Rămâi unde ești.", link="/familie")
    return doc


def sos_close(user: dict, child_id: int) -> None:
    """Închide cererea de ajutor. O poate face copilul („sunt bine”) sau un părinte; celălalt află."""
    from app.core import auth, docstore

    mine = user["id"] == child_id
    if not mine:
        _require_parent(user["id"], child_id)
    if not active_sos(child_id):
        return
    docstore.delete(SOS, str(child_id))
    if mine:
        notifications.notify_many(parents_of(child_id), "safety", f"{user['first_name']} e bine",
                                  "A închis cererea de ajutor.", link=f"/familie?copil={child_id}")
    else:
        child = auth.get_user(child_id)
        if child:
            notifications.notify(child_id, "safety", "Cererea ta de ajutor a fost închisă",
                                 f"{user['first_name']} a închis-o.", link="/familie")


# --- „vino la mine”


def active_call(parent_id: int, child_id: int) -> dict | None:
    from app.core import docstore

    return _fresh(docstore.get(CALLS, f"{parent_id}:{child_id}"), minutes=CALL_MINUTES)


def call(parent: dict, child_id: int, zone_slug: str | None = None, note: str | None = None) -> dict:
    """Părintele își cheamă copilul într-o zonă (sau la el, dacă își împarte locația). Copilul e anunțat."""
    from app.core import docstore, location

    _require_parent(parent["id"], child_id)
    if zone_slug is None:
        mine = location.status(parent["id"])["place"]
        zone_slug = mine["zone"] if mine else None
    z = location.zone(zone_slug)
    if zone_slug and not z:
        raise Invalid("Zona nu există.")
    note = " ".join(str(note or "").split())[:120] or None
    doc = {"parent_id": parent["id"], "child_id": child_id, "from": parent["first_name"],
           "zone": z["slug"] if z else None, "zone_name": z["name"] if z else None, "note": note, "at": _iso(_now())}
    docstore.put(CALLS, f"{parent['id']}:{child_id}", doc)
    body = f"Vino la {z['name']}." if z else "Vrea să vă vedeți. Scrie-i sau sună-l."
    notifications.notify(child_id, "family", f"{parent['first_name']} te cheamă",
                         body + (f" „{note}”" if note else ""), link="/familie")
    return doc


def call_answer(child: dict, parent_id: int) -> None:
    """Copilul răspunde „vin acum”: părintele află, iar chemarea se închide."""
    from app.core import docstore

    if not is_parent_of(parent_id, child["id"]):
        raise Forbidden("Contul acesta nu e legat de al tău.")
    if not active_call(parent_id, child["id"]):
        return
    docstore.delete(CALLS, f"{parent_id}:{child['id']}")
    notifications.notify(parent_id, "family", f"{child['first_name']} vine spre tine",
                         "A văzut că l-ai chemat.", link=f"/familie?copil={child['id']}")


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
