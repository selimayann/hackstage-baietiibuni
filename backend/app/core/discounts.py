"""Owner: Ayan. WAVEZ 2: reducerile pe care le poate da Helios. Regulile le ține serverul, nu asistentul.

- Organizatorul pune limitele: pornit sau oprit, procentul maxim, câte se dau în total și cât sunt valabile.
- Cel mult una pe cont într-o rundă. Organizatorul poate porni o rundă nouă.
- Procentul îl alege serverul (din 5 în 5, până la maxim). Fanii de la nivelul Maree în sus primesc maximul.
- Codul e personal: merge doar în coșul contului care l-a primit, o singură dată, până expiră.

Pentru Helios (Petru): `grant(user, reason)` întoarce mereu un dict, și la refuz. Vezi docs/API_CONTRACT.md.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.core import db, docstore, notifications
from app.core.errors import Invalid
from app.core.store import store

PREFIX = "HELIOS-"
# codurile date înainte de redenumirea asistentului rămân valabile
OLD_PREFIXES = ("ZIRKA-", "APHELIOS-")
STEP = 5
DEFAULTS = {"enabled": True, "max_percent": 15, "total": 200, "valid_hours": 24, "round": 1, "crowd_enabled": True}
# #210: ofertele anti-aglomerație stau pe o rundă separată (negativă), ca să nu consume reducerea obișnuită de la Helios
CROWD_FRESH_MINUTES = 30   # cine a fost văzut în zona plină în ultimele 30 de minute primește oferta
GATE_REPEAT_MINUTES = 10   # aceeași avertizare de poartă nu se trimite mai des de atât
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


def _stats(conn, rnd: int, low: int | None = None) -> tuple[int, int]:
    """Câte coduri s-au dat și câte s-au folosit în runda `rnd` (sau în toate rundele dintre `low` și `rnd`)."""
    d = db.discounts
    which = d.c.round == rnd if low is None else d.c.round.between(low, rnd)
    given = conn.execute(select(func.count()).select_from(d).where(which)).scalar() or 0
    used = conn.execute(select(func.count()).select_from(d).where(which, d.c.used_at.is_not(None))).scalar() or 0
    return given, used


# Ofertele anti-aglomerație au câte o rundă pe fiecare fereastră de 30 de minute: un fan primește cel mult o
# ofertă pe fereastră, dar poate primi alta mai târziu, după ce prima a expirat (înainte, una pe toată runda
# organizatorului, deci a doua aglomerație din aceeași seară nu mai ajungea la nimeni). Intervalul nu se
# atinge cu rundele obișnuite (pozitive) și nici cu ale campaniilor (-100000 - nr).
CROWD_WINDOW_SECONDS = 1800
_CROWD_SPAN = 1_000_000
_CROWD_BUCKETS = 100_000


def _crowd_base(s: dict) -> int:
    return -(s["round"] * _CROWD_SPAN + 200_000)


def _crowd_round(s: dict, now: datetime | None = None) -> int:
    t = (now or datetime.now(timezone.utc)).timestamp()
    return _crowd_base(s) - int(t // CROWD_WINDOW_SECONDS) % _CROWD_BUCKETS


def _crowd_stats(conn, s: dict) -> tuple[int, int]:
    base = _crowd_base(s)
    a = _stats(conn, base, base - _CROWD_BUCKETS + 1)
    old = _stats(conn, -s["round"])  # ofertele date înainte de ferestre
    return a[0] + old[0], a[1] + old[1]


def settings() -> dict:
    s = _settings()
    with store.engine.connect() as conn:
        given, used = _stats(conn, s["round"])
        crowd_sent, crowd_used = _crowd_stats(conn, s)
    from app.core import crowdflow

    rev = crowdflow.revenue()
    return {**s, "given": given, "used": used, "left": max(0, s["total"] - given),
            "crowd_sent": crowd_sent, "crowd_used": crowd_used,
            "crowd_revenue": rev["total"], "crowd_sales": rev["sales"]}


def set_settings(enabled: bool | None = None, max_percent: int | None = None, total: int | None = None,
                 valid_hours: int | None = None, new_round: bool = False, crowd_enabled: bool | None = None) -> dict:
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
    if crowd_enabled is not None:
        s["crowd_enabled"] = bool(crowd_enabled)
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
    """Helios cere o reducere pentru om. Întoarce {granted, message, discount}; un refuz nu e o eroare."""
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
            raise Invalid("Intră în cont ca să folosești reducerea primită de la Helios.")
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


# ------------------------------------------------ #210: împrăștierea mulțimii


def _code() -> str:
    return PREFIX + "".join(secrets.choice(_ALPHABET) for _ in range(6))


def crowd_offer(from_zone: str, to_zone: str, percent: int, minutes: int,
                from_name: str | None = None, to_name: str | None = None, stand: str | None = None) -> dict:
    """O zonă se umple: cei văzuți în ea în ultimele 30 de minute primesc o reducere pentru o zonă liberă din apropiere.

    O apelează prognoza (core/crowdflow.py). Respectă limitele organizatorului: oferte pornite, procentul maxim.
    Cel mult o ofertă automată pe cont într-o rundă (runda anti-aglomerație e separată de cea a lui Helios).
    Întoarce {sent, percent, minutes}; sent = 0 dacă ofertele sunt oprite sau nu e nimeni în zonă.
    """
    s = _settings()
    if not (s["enabled"] and s.get("crowd_enabled", True)):
        return {"sent": 0, "percent": 0, "minutes": minutes}
    where_from = from_name or from_zone
    return send_offers(people_in_zone(from_zone), _crowd_round(s), percent, minutes,
                       title=f"E plin la {where_from}", where_from=where_from, to_zone=to_zone,
                       to_name=to_name or to_zone, stand=stand)


def people_in_zone(zone: str | None = None) -> list[int]:
    """Conturile care își partajează locul, văzute în ultimele 30 de minute (într-o zonă anume sau oriunde)."""
    loc = db.locations
    q = select(loc.c.user_id).where(loc.c.sharing.is_(True), loc.c.zone.is_not(None),
                                    loc.c.seen_at >= _now() - timedelta(minutes=CROWD_FRESH_MINUTES))
    if zone:
        q = q.where(loc.c.zone == zone)
    with store.engine.connect() as conn:
        return sorted(set(conn.execute(q).scalars().all()))


def send_offers(user_ids: list[int], rnd: int, percent: int, minutes: int, *, title: str, where_from: str,
                to_zone: str, to_name: str, stand: str | None = None, message: str | None = None,
                sku: str | None = None, item_name: str | None = None) -> dict:
    """Trimite câte o ofertă fiecărui cont (cel mult una pe cont în runda `rnd`). Procentul e plafonat la maximul
    organizatorului. Cu `stand`, reducerea se aplică singură la plata cu portofelul sau brățara (core/crowdflow.py);
    cu `sku` (#316), doar la produsul acela al standului."""
    s = _settings()
    pct = max(STEP, min(int(percent), s["max_percent"]))
    pct -= pct % STEP
    minutes = max(5, min(int(minutes), 240))
    now = _now()
    d = db.discounts
    with store.engine.connect() as conn:
        have = set(conn.execute(select(d.c.user_id).where(d.c.round == rnd)).scalars().all())
    sent = 0
    for uid in (u for u in user_ids if u not in have):
        row = {"code": _code(), "user_id": uid, "round": rnd, "percent": pct,
               "reason": f"anti-aglomerație: {where_from} → {to_name}"[:200],
               "created_at": now, "expires_at": now + timedelta(minutes=minutes), "used_at": None, "used_order": None}
        try:
            with store.engine.begin() as conn:
                conn.execute(insert(d).values(**row))
        except IntegrityError:  # are deja oferta din runda asta
            continue
        if stand:
            from app.core import crowdflow

            crowdflow.remember(row["code"], uid, to_zone, stand, sku)
            body = (f"Mergi la {to_name}: ai −{pct}% la {item_name if sku and item_name else 'tot'}, următoarele {minutes} minute. "
                    "Se aplică singur când plătești cu portofelul sau brățara.")
        else:
            body = f"În {to_name} ai −{pct}% în următoarele {minutes} minute. Codul {row['code']} e doar al tău."
        if message:
            body = f"{message} {body}"
        notifications.notify(uid, "safety", title, body, link=f"/harta?place={to_zone}")
        sent += 1
    return {"sent": sent, "percent": pct, "minutes": minutes}


def round_stats(rnd: int) -> tuple[int, int]:
    with store.engine.connect() as conn:
        return _stats(conn, rnd)


def not_inside_ticket_holders() -> list[int]:
    """Conturile cu bilet valid care nu sunt acum în festival (ultima trecere nu e „intrat”).
    Biletul dat unui copil contează pentru copil."""
    o, t, g = db.orders, db.tickets, db.gate_events
    with store.engine.connect() as conn:
        rows = conn.execute(select(o.c.user_id, t.c.assigned_to).select_from(t.join(o, t.c.order_number == o.c.number))
                            .where(t.c.status.notin_(("cancelled", "refunded", "transferred"))))
        holders = {(a or u) for u, a in rows if (a or u)}
        last: dict[int, str] = {}
        for uid, ev in conn.execute(select(g.c.user_id, g.c.event).where(g.c.user_id.in_(holders)).order_by(g.c.id)):
            last[uid] = ev
    return sorted(u for u in holders if last.get(u) != "intrat")


def notify_gate_queue(gate: str, better: str, gate_slug: str | None = None, better_slug: str | None = None,
                      minutes: int | None = None) -> int:
    """La o poartă se face coadă: cei cu bilet care n-au intrat încă află ce poartă e liberă.
    Aceeași avertizare nu se trimite mai des de 10 minute. Întoarce câți au fost anunțați."""
    key = f"gate:{gate_slug or gate}"
    sent_at = (docstore.get("core.crowd", key) or {}).get("at")
    now = _now()
    if sent_at and now - datetime.fromisoformat(sent_at) < timedelta(minutes=GATE_REPEAT_MINUTES):
        return 0
    when = f" în {minutes} minute" if minutes else ""
    n = notifications.notify_many(not_inside_ticket_holders(), "gate", f"La {gate} se face coadă{when}",
                                  f"Mergi la {better}: e liberă.",
                                  link=f"/harta?place={better_slug}" if better_slug else "/harta")
    docstore.put("core.crowd", key, {"at": now.isoformat(), "sent": n})
    return n
