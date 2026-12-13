"""Owner: Ayan. WAVEZ 2, „găsește-ți oamenii”: acordul, ultimul loc, grupurile de prieteni și cine pe cine vede.

Reguli (docs/WAVEZ2.md):
- împărțirea locației e oprită la început și o pornește doar omul;
- păstrăm doar ULTIMUL loc, fără istoric; după 24 de ore nu mai e arătat nimănui;
- te văd doar familia legată de contul tău și colegii din grupurile tale; organizatorul nu vede pe nimeni;
- fără semnal: telefonul emite prin Bluetooth un cod anonim (se schimbă zilnic). Cine îl aude (alt telefon,
  o placă a lui Petru) spune serverului „am văzut codul X aici”, fără să afle al cui e.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import re
import secrets
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import delete, func, insert, select, update

from app.core import db, notifications
from app.core.errors import Conflict, Invalid, NotFound
from app.core.store import store

KEEP_HOURS = 24            # după atât, ultimul loc nu mai e arătat
LIVE_SECONDS = 120         # „live” = văzut în ultimele două minute
ZONE_RADIUS_M = 150        # raza unei zone, dacă zones.json nu are `radius_m`
MAX_GROUPS = 5
MAX_MEMBERS = 12
MAX_CODES = 30             # coduri auzite, trimise într-o singură cerere
OWN_FIX_WINS_SECONDS = 60  # un loc proaspăt din GPS-ul omului bate ce a auzit alt telefon
ENTRANCE_ZONE = "intrarea-nord"   # zona porții (montajul lui Petru)
SOURCES = ("gps", "manual", "relay", "beacon", "gate")
# Locul din mai mulți „martori”: fiecare telefon care aude un cod spune unde e el și cât de tare l-a auzit.
HEARD_WINDOW_S = 60        # martorii mai vechi de atât nu mai contează
RELAY_MIN_WRITE_S = 5      # cel mult o scriere la 5 secunde pentru același om (cât timp nu apar martori noi)
TX_AT_1M = -59             # puterea semnalului la 1 metru, în dBm
FALLOFF = 2.5              # cât de repede scade semnalul cu distanța (2 aer liber, 3 printre oameni)
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_ZONES_FILE = Path(__file__).resolve().parent.parent / "data" / "zones.json"
_zones_cache: tuple[float, list[dict]] | None = None


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime | None) -> str | None:
    return db.utc(d).isoformat(timespec="seconds") if d else None


# ------------------------------------------------ zone


def zones() -> list[dict]:
    """Zonele festivalului (datele lui Onete). Fișierul e recitit doar când se schimbă."""
    global _zones_cache
    try:
        mtime = _ZONES_FILE.stat().st_mtime
        if not _zones_cache or _zones_cache[0] != mtime:
            data = json.loads(_ZONES_FILE.read_text(encoding="utf-8"))
            _zones_cache = (mtime, data if isinstance(data, list) else data.get("zones", []))
    except (OSError, ValueError):
        return []
    return _zones_cache[1]


def zone(slug: str | None) -> dict | None:
    return next((z for z in zones() if z["slug"] == slug), None) if slug else None


def _meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    k = math.pi / 180
    x = (lng2 - lng1) * k * math.cos((lat1 + lat2) / 2 * k)
    y = (lat2 - lat1) * k
    return 6371000 * math.hypot(x, y)


def zone_at(lat: float, lng: float) -> str | None:
    """Zona în care cade punctul: cea mai apropiată dintre cele care îl cuprind."""
    best: tuple[float, str] | None = None
    for z in zones():
        d = _meters(lat, lng, z["lat"], z["lng"])
        if d <= z.get("radius_m", ZONE_RADIUS_M) and (best is None or d < best[0]):
            best = (d, z["slug"])
    return best[1] if best else None


# Demo: telefoanele de la hackathon sunt departe de orice festival, iar radarul arată doar zonele planetei.
# Un loc aflat la peste RELOCATE_FAR_M de toate zonele e mutat pe harta planetei principale: primul astfel de loc
# devine „ancora” și cade în RELOCATE_TARGET, iar celelalte se pun față de ea, la aceeași distanță și în aceeași
# direcție. Așa doi oameni aflați la 50 m unul de altul în București sunt tot la 50 m pe harta festivalului.
# Pornit implicit; pentru un festival adevărat se oprește cu WAVEZ_DEMO_RELOCATE=0.
RELOCATE_FAR_M = 3000
RELOCATE_TARGET = "fata-scenei"
RELOCATE_RESET_S = 6 * 3600   # după 6 ore fără locuri de departe, ancora se ia de la capăt
_anchor: list[float] | None = None   # [lat, lng, ultima folosire]


def _relocate_on() -> bool:
    """Pornit implicit (aplicația e un demo de hackathon); WAVEZ_DEMO_RELOCATE=0 îl oprește."""
    return os.environ.get("WAVEZ_DEMO_RELOCATE", "1").strip() != "0"


def relocate(lat: float | None, lng: float | None) -> tuple[float | None, float | None]:
    """Locul de departe, adus pe harta planetei principale (vezi mai sus). Altfel, neschimbat."""
    global _anchor
    if lat is None or lng is None:
        return lat, lng
    zs, target = zones(), zone(RELOCATE_TARGET)
    if not zs or not target or any(_meters(lat, lng, z["lat"], z["lng"]) <= RELOCATE_FAR_M for z in zs):
        return lat, lng
    if not _relocate_on():
        return lat, lng
    now = time.time()
    if _anchor is None or now - _anchor[2] > RELOCATE_RESET_S or _meters(lat, lng, _anchor[0], _anchor[1]) > 20000:
        _anchor = [lat, lng, now]
    _anchor[2] = now
    k = math.cos(math.radians(_anchor[0])) / math.cos(math.radians(target["lat"]))
    return target["lat"] + (lat - _anchor[0]), target["lng"] + (lng - _anchor[1]) * k


# Demo: conturile din drumul de demo au zona lor fixă când sunt departe de festival, ca radarul să-i arate
# mereu, fiecare în alt loc. Cine e auzit prin Bluetooth de unul dintre ei apare în zona celui care l-a auzit.
DEMO_ZONES = {"ioana@wavez.demo": "fata-scenei", "lena@wavez.demo": "faleza"}
_demo_ids: dict[int, str | None] = {}


def _demo_spot(conn, user_id: int, lat: float | None, lng: float | None) -> tuple[float, float, str] | None:
    """(lat, lng, zonă) fixă pentru un cont de demo aflat departe de festival; altfel None."""
    if lat is None or lng is None or not _relocate_on():
        return None
    if user_id not in _demo_ids:
        email = conn.execute(select(db.users.c.email).where(db.users.c.id == user_id)).scalar()
        _demo_ids[user_id] = DEMO_ZONES.get((email or "").lower())
    z = zone(_demo_ids[user_id])
    if not z or any(_meters(lat, lng, x["lat"], x["lng"]) <= RELOCATE_FAR_M for x in zones()):
        return None
    return z["lat"], z["lng"], z["slug"]


def _check_zone(slug: str | None) -> str | None:
    if slug is None:
        return None
    if not zone(slug):
        raise Invalid("Zona nu există.")
    return slug


def _check_point(lat: float | None, lng: float | None) -> None:
    if (lat is None) != (lng is None):
        raise Invalid("Trimite și latitudinea, și longitudinea.")
    if lat is not None and not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise Invalid("Coordonatele nu sunt bune.")


# ------------------------------------------------ codul Bluetooth


def _secret() -> bytes:
    return os.environ.get("TICKET_SECRET", "dev-secret-schimba-ma").encode()


def beacon_code(user_id: int, day=None) -> str:
    """Codul anonim emis de telefon prin Bluetooth: 16 caractere hexa, altul în fiecare zi (UTC)."""
    day = day or _now().date()
    return hmac.new(_secret(), f"beacon:{user_id}:{day.isoformat()}".encode(), hashlib.sha256).hexdigest()[:16]


def _beacons(user_id: int) -> list[str]:
    today = _now().date()
    return [beacon_code(user_id, today), beacon_code(user_id, today + timedelta(days=1))]


def _owner_of(conn, code: str) -> int | None:
    """Al cui e codul auzit. Caută doar printre cei care își împart locația, cu codul de azi și de ieri."""
    code = code.strip().lower()
    if not re.fullmatch(r"[0-9a-f]{16}", code):
        return None
    today = _now().date()
    days = (today, today - timedelta(days=1))
    for uid in conn.execute(select(db.locations.c.user_id).where(db.locations.c.sharing.is_(True))).scalars():
        if any(hmac.compare_digest(beacon_code(uid, d), code) for d in days):
            return uid
    return None


# ------------------------------------------------ locul meu


def _place(row, now: datetime | None = None) -> dict | None:
    """Ultimul loc, gata de trimis. None dacă omul nu împarte, nu are loc sau locul e mai vechi de o zi."""
    if not row or not row["sharing"] or not row["seen_at"]:
        return None
    now = now or _now()
    seen = db.utc(row["seen_at"])
    if now - seen > timedelta(hours=KEEP_HOURS):
        return None
    z = zone(row["zone"])
    lat, lng = row["lat"], row["lng"]
    exact = lat is not None
    if not exact and z:
        lat, lng = z["lat"], z["lng"]
    return {
        "zone": row["zone"], "zone_name": z["name"] if z else None, "where": z.get("where") if z else None,
        "planet": (z.get("planet") or "valuri") if z else None,
        "lat": lat, "lng": lng, "exact": exact, "accuracy": row["accuracy"],
        "source": row["source"], "label": row["label"], "seen_at": _iso(seen),
        "live": (now - seen).total_seconds() <= LIVE_SECONDS,
    }


def _row(conn, user_id: int):
    return conn.execute(select(db.locations).where(db.locations.c.user_id == user_id)).mappings().first()


def is_sharing(user_id: int) -> bool:
    with store.engine.connect() as conn:
        r = _row(conn, user_id)
    return bool(r and r["sharing"])


def status(user_id: int) -> dict:
    with store.engine.connect() as conn:
        r = _row(conn, user_id)
    sharing = bool(r and r["sharing"])
    return {
        "sharing": sharing,
        "place": _place(r),
        "beacons": _beacons(user_id) if sharing else [],
        "visible_to": [{"user_id": p["user_id"], "first_name": p["first_name"], "relation": p["relation"]}
                       for p in _circle(user_id)],
    }


def set_sharing(user: dict, on: bool) -> dict:
    uid = user["id"]
    with store.engine.begin() as conn:
        r = _row(conn, uid)
        was = bool(r and r["sharing"])
        if r and was and on:
            # deja pornită: pagina o „pornește” la fiecare deschidere, iar locul ales nu trebuie șters
            return status(uid)
        blank = {"sharing": on, "lat": None, "lng": None, "accuracy": None, "zone": None, "source": None,
                 "label": None, "seen_at": None, "updated_at": _now()}
        if r:  # la oprire ștergem și ultimul loc
            conn.execute(update(db.locations).where(db.locations.c.user_id == uid).values(**blank))
        else:
            conn.execute(insert(db.locations).values(user_id=uid, **blank))
    if was != on and user.get("is_minor"):
        from app.core import family

        title = (f"{user['first_name']} își împarte locația cu tine" if on
                 else f"{user['first_name']} a oprit împărțirea locației")
        body = "Îl vezi pe hartă, la Prieteni." if on else "Nu mai vezi unde e până nu o pornește din nou."
        notifications.notify_many(family.parents_of(uid), "family", title, body, link="/familie")
    return status(uid)


def _save(conn, user_id: int, *, lat, lng, accuracy, zone_slug, source, label=None, seen_at=None,
          own_fix_wins: bool = False) -> bool:
    """Scrie locul doar dacă omul își împarte locația și locul e mai nou decât cel știut."""
    r = _row(conn, user_id)
    if not r or not r["sharing"]:
        return False
    now = _now()
    seen_at = min(db.utc(seen_at), now) if seen_at else now
    if now - seen_at > timedelta(hours=KEEP_HOURS):
        return False
    if r["seen_at"]:
        last = db.utc(r["seen_at"])
        if seen_at <= last:
            return False
        if own_fix_wins and r["source"] == "gps" and (seen_at - last).total_seconds() < OWN_FIX_WINS_SECONDS:
            return False
    spot = _demo_spot(conn, user_id, lat, lng) if source == "gps" else None
    if spot:
        lat, lng, zone_slug = spot
    else:
        lat, lng = relocate(lat, lng)
    if zone_slug is None and lat is not None:
        zone_slug = zone_at(lat, lng)
    conn.execute(update(db.locations).where(db.locations.c.user_id == user_id).values(
        lat=lat, lng=lng, accuracy=accuracy, zone=zone_slug, source=source,
        label=(label or None) and str(label)[:80], seen_at=seen_at, updated_at=now))
    return True


def report(user_id: int, lat: float | None = None, lng: float | None = None, accuracy: float | None = None,
           zone_slug: str | None = None, at: datetime | None = None) -> dict:
    """Telefonul omului își spune locul: din GPS (lat, lng) sau ales cu mâna („Sunt aici”, doar zona).

    `at` e momentul măsurării: telefonul fără semnal ține minte locul și îl trimite când revine rețeaua."""
    _check_point(lat, lng)
    _check_zone(zone_slug)
    if lat is None and zone_slug is None:
        raise Invalid("Trimite coordonatele sau zona.")
    with store.engine.begin() as conn:
        r = _row(conn, user_id)
        if not r or not r["sharing"]:
            raise Conflict("Pornește întâi „Împarte locația mea”.")
        _save(conn, user_id, lat=lat, lng=lng, accuracy=accuracy, zone_slug=zone_slug,
              source="gps" if lat is not None else "manual", seen_at=at)
    return status(user_id)


def set_place(user_id: int, zone_slug: str, label: str | None = None) -> bool:
    """Pune omul într-o zonă (conturile de demo). Ca peste tot, doar dacă își împarte locația."""
    _check_zone(zone_slug)
    with store.engine.begin() as conn:
        return _save(conn, user_id, lat=None, lng=None, accuracy=None, zone_slug=zone_slug, source="manual",
                     label=label)


# owner → {reporter → (când, lat, lng, accuracy, metri până la el)}; ținut în memorie, doar ultimul minut.
# Un singur proces (cum rulează aplicația): cu mai multe, fiecare ar avea martorii lui, iar locul ar fi doar mai puțin precis.
_heard: dict[int, dict[int, tuple[float, float, float, float, float]]] = {}
_last_write: dict[int, tuple[float, int]] = {}
_heard_lock = threading.Lock()


def rssi_meters(rssi: float | None) -> float:
    """Distanța aproximativă din puterea semnalului (modelul log-distanță). Fără putere: 10 m, raza obișnuită."""
    if rssi is None:
        return 10.0
    return min(30.0, max(0.3, 10 ** ((TX_AT_1M - rssi) / (10 * FALLOFF))))


def _fuse(owner: int, reporter: int, lat: float, lng: float, accuracy: float | None, dist: float,
          now: float) -> tuple[float, float, float, int] | None:
    """Adaugă martorul și întoarce (lat, lng, precizie, câți martori), sau None dacă scrierea poate aștepta.

    Media locurilor martorilor, cu greutate 1/d²: cine e mai aproape (semnal mai tare, GPS mai bun) trage mai tare.
    Cu mai mulți martori din direcții diferite, punctul ajunge între ei, adică lângă om."""
    with _heard_lock:
        seen = _heard.setdefault(owner, {})
        seen[reporter] = (now, lat, lng, accuracy or 20.0, dist)
        for k in [k for k, v in seen.items() if now - v[0] > HEARD_WINDOW_S]:
            del seen[k]
        n = len(seen)
        last = _last_write.get(owner)
        if last and now - last[0] < RELAY_MIN_WRITE_S and n <= last[1]:
            return None
        _last_write[owner] = (now, n)
        if len(_heard) > 50000:  # nu crește la nesfârșit
            for k in [k for k, v in _heard.items() if not v]:
                _heard.pop(k, None)
                _last_write.pop(k, None)
        sw = sx = sy = se = 0.0
        for _, la, ln, acc, d in seen.values():
            spread = d + acc / 2 + 1
            w = 1 / (spread * spread)
            sw += w
            sx += w * la
            sy += w * ln
            se += w * (d + acc)
        return sx / sw, sy / sw, max(2.0, (se / sw) / math.sqrt(n)), n


def sightings(reporter_id: int, codes: list[str], lat: float | None = None, lng: float | None = None,
              accuracy: float | None = None, zone_slug: str | None = None, rssi: list[int] | None = None) -> int:
    """Un telefon cu internet a auzit prin Bluetooth codurile altor telefoane și le dă locul lui.

    `rssi` (opțional, în aceeași ordine ca `codes`) e cât de tare a auzit fiecare cod. Dacă mai mulți martori cu GPS
    aud același om, locul lui e media locurilor lor, după distanță (vezi `_fuse`).
    Nu spune niciodată al cui e un cod și nici dacă există. Întoarce doar câte locuri a actualizat (pentru teste)."""
    _check_point(lat, lng)
    _check_zone(zone_slug)
    saved = 0
    with store.engine.begin() as conn:
        if lat is None and zone_slug is None:  # fără loc propriu în cerere: folosim locul proaspăt al celui care a auzit
            mine = _place(_row(conn, reporter_id))
            if not mine or not mine["live"]:
                return 0
            lat, lng = (mine["lat"], mine["lng"]) if mine["exact"] else (None, None)
            accuracy, zone_slug = mine["accuracy"], mine["zone"]
        power = dict(zip(codes, rssi or []))
        now = time.monotonic()
        for code in list(dict.fromkeys(codes))[:MAX_CODES]:
            owner = _owner_of(conn, code)
            if owner is None or owner == reporter_id:
                continue
            if lat is None:  # martorul știe doar zona: o dăm mai departe
                saved += _save(conn, owner, lat=None, lng=None, accuracy=accuracy, zone_slug=zone_slug,
                               source="relay", label="văzut de un telefon din apropiere", own_fix_wins=True)
                continue
            spot = _demo_spot(conn, reporter_id, lat, lng)
            if spot:  # martorul e un cont de demo departe de festival: omul auzit apare în zona lui
                saved += _save(conn, owner, lat=spot[0], lng=spot[1], accuracy=10, zone_slug=spot[2],
                               source="relay", label="văzut de un telefon din apropiere", own_fix_wins=True)
                continue
            fused = _fuse(owner, reporter_id, lat, lng, accuracy, rssi_meters(power.get(code)), now)
            if fused is None:
                continue
            flat, flng, facc, n = fused
            label = "văzut de un telefon din apropiere" if n == 1 else f"văzut de {n} telefoane din apropiere"
            saved += _save(conn, owner, lat=flat, lng=flng, accuracy=round(facc, 1), zone_slug=None,
                           source="relay", label=label, own_fix_wins=True)
    return saved


def zone_sighting(fan_name: str, zone_slug: str) -> bool:
    """O placă pusă într-o zonă (punct de zonă) a văzut brățara cuiva."""
    z = zone(zone_slug)
    if not z:
        raise Invalid("Zona nu există.")
    name = " ".join(str(fan_name).split())[:80].lower()
    with store.engine.begin() as conn:
        uid = conn.execute(select(db.wristbands.c.user_id).where(db.wristbands.c.name_key == name)).scalar()
        if uid is None:
            return False
        return _save(conn, uid, lat=None, lng=None, accuracy=None, zone_slug=zone_slug, source="beacon",
                     label=f"brățara, văzută la {z['name']}", own_fix_wins=True)


def gate_seen(user_id: int, gate: str, event: str) -> bool:
    """Poarta a scanat brățara: e și ea un loc cunoscut, dacă omul își împarte locația."""
    label = f"{gate}: a intrat" if event == "intrat" else f"{gate}: a ieșit"
    with store.engine.begin() as conn:
        return _save(conn, user_id, lat=None, lng=None, accuracy=None,
                     zone_slug=ENTRANCE_ZONE if zone(ENTRANCE_ZONE) else None, source="gate", label=label)


# ------------------------------------------------ cine pe cine vede


def _circle(user_id: int) -> list[dict]:
    """Oamenii din jurul contului: familia legată și colegii de grup. Relația e în ambele sensuri."""
    from app.core import family

    gm, links = db.group_members, db.family_links
    people: dict[int, dict] = {}
    with store.engine.connect() as conn:
        for cid in conn.execute(select(links.c.child_id).where(links.c.parent_id == user_id)).scalars():
            people[cid] = {"relation": "family", "family_role": "child", "groups": []}
        for pid in conn.execute(select(links.c.parent_id).where(links.c.child_id == user_id)).scalars():
            people[pid] = {"relation": "family", "family_role": "parent", "groups": []}
        mine = select(gm.c.group_id).where(gm.c.user_id == user_id)
        rows = conn.execute(
            select(gm.c.user_id, db.friend_groups.c.id, db.friend_groups.c.name)
            .join(db.friend_groups, db.friend_groups.c.id == gm.c.group_id)
            .where(gm.c.group_id.in_(mine), gm.c.user_id != user_id).order_by(db.friend_groups.c.id)
        ).all()
        for uid, gid, gname in rows:
            p = people.setdefault(uid, {"relation": "friend", "family_role": None, "groups": []})
            p["groups"].append({"id": str(gid), "name": gname})
        if not people:
            return []
        names = dict(conn.execute(
            select(db.users.c.id, db.users.c.first_name).where(db.users.c.id.in_(list(people)))).all())
        locs = {r["user_id"]: r for r in conn.execute(
            select(db.locations).where(db.locations.c.user_id.in_(list(people)))).mappings()}
    now, out = _now(), []
    for uid, p in people.items():
        if uid not in names:
            continue
        r = locs.get(uid)
        sharing = bool(r and r["sharing"])
        out.append({"user_id": uid, "first_name": names[uid], **p, "sharing": sharing, "place": _place(r, now),
                    "beacons": _beacons(uid) if sharing else []})
    out.sort(key=lambda p: (p["relation"] != "family", p["first_name"].lower(), p["user_id"]))
    return out


def people_for(user_id: int) -> list[dict]:
    """Familia și prietenii din grupuri, fiecare cu ultimul loc (dacă își împarte locația)."""
    return _circle(user_id)


def _fold(text: str) -> str:
    import unicodedata

    return "".join(c for c in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(c) != "Mn").strip()


def find_person(user_id: int, name: str) -> list[dict]:
    """Pentru Helios („unde e Andrei?”): oamenii din cercul contului al căror prenume se potrivește."""
    q = _fold(name)
    if not q:
        return []
    people = _circle(user_id)
    exact = [p for p in people if _fold(p["first_name"]) == q]
    return exact or [p for p in people if _fold(p["first_name"]).startswith(q) or q.startswith(_fold(p["first_name"]))]


# ------------------------------------------------ grupuri de prieteni


def _group_out(conn, g, user_id: int) -> dict:
    gm = db.group_members
    rows = conn.execute(
        select(gm.c.user_id, db.users.c.first_name, db.locations.c.sharing)
        .join(db.users, db.users.c.id == gm.c.user_id)
        .outerjoin(db.locations, db.locations.c.user_id == gm.c.user_id)
        .where(gm.c.group_id == g["id"]).order_by(gm.c.joined_at, gm.c.user_id)
    ).all()
    meet = None
    if g["meet_at"]:
        z = zone(g["meet_zone"])
        lat, lng = g["meet_lat"], g["meet_lng"]
        if lat is None and z:
            lat, lng = z["lat"], z["lng"]
        by = next((n for uid, n, _ in rows if uid == g["meet_by"]), None)
        meet = {"zone": g["meet_zone"], "zone_name": z["name"] if z else None, "lat": lat, "lng": lng,
                "note": g["meet_note"], "set_by": by, "at": _iso(g["meet_at"])}
    return {
        "id": str(g["id"]), "name": g["name"], "code": g["code"], "is_owner": g["owner_id"] == user_id,
        "members": [{"user_id": uid, "first_name": n, "sharing": bool(sh), "me": uid == user_id} for uid, n, sh in rows],
        "meeting_point": meet,
    }


def groups_of(user_id: int) -> list[dict]:
    gm = db.group_members
    with store.engine.connect() as conn:
        gs = conn.execute(
            select(db.friend_groups).join(gm, gm.c.group_id == db.friend_groups.c.id)
            .where(gm.c.user_id == user_id).order_by(db.friend_groups.c.id)
        ).mappings().all()
        return [_group_out(conn, g, user_id) for g in gs]


def _count_groups(conn, user_id: int) -> int:
    return conn.execute(select(func.count()).select_from(db.group_members)
                        .where(db.group_members.c.user_id == user_id)).scalar() or 0


def _tell_parents(user: dict, group_name: str) -> None:
    if user.get("is_minor"):
        from app.core import family

        notifications.notify_many(
            family.parents_of(user["id"]), "family", f"{user['first_name']} a intrat în grupul „{group_name}”",
            "Colegii de grup îi văd locul cât timp își împarte locația.", link="/familie")


def create_group(user: dict, name: str) -> list[dict]:
    name = " ".join(str(name).split())[:40]
    if len(name) < 2:
        raise Invalid("Dă-i grupului un nume de măcar 2 litere.")
    with store.engine.begin() as conn:
        if _count_groups(conn, user["id"]) >= MAX_GROUPS:
            raise Conflict(f"Poți fi în cel mult {MAX_GROUPS} grupuri.")
        for _ in range(20):
            code = "".join(secrets.choice(_ALPHABET) for _ in range(6))
            if not conn.execute(select(db.friend_groups.c.id).where(db.friend_groups.c.code == code)).first():
                break
        gid = conn.execute(insert(db.friend_groups).values(
            name=name, code=code, owner_id=user["id"], created_at=_now())).inserted_primary_key[0]
        conn.execute(insert(db.group_members).values(group_id=gid, user_id=user["id"], joined_at=_now()))
    _tell_parents(user, name)
    return groups_of(user["id"])


def join_group(user: dict, code: str) -> list[dict]:
    code = re.sub(r"[\s\-]", "", str(code)).upper()
    gm = db.group_members
    with store.engine.begin() as conn:
        g = conn.execute(select(db.friend_groups).where(db.friend_groups.c.code == code)).mappings().first()
        if not g:
            raise Invalid("Codul nu e bun. Verifică-l cu prietenii.")
        members = list(conn.execute(select(gm.c.user_id).where(gm.c.group_id == g["id"])).scalars())
        if user["id"] in members:
            return groups_of(user["id"])
        if len(members) >= MAX_MEMBERS:
            raise Conflict(f"Grupul e plin ({MAX_MEMBERS} oameni).")
        if _count_groups(conn, user["id"]) >= MAX_GROUPS:
            raise Conflict(f"Poți fi în cel mult {MAX_GROUPS} grupuri.")
        conn.execute(insert(gm).values(group_id=g["id"], user_id=user["id"], joined_at=_now()))
    notifications.notify_many(members, "family", f"{user['first_name']} a intrat în grupul „{g['name']}”",
                              "Vă vedeți pe hartă cât timp vă împărțiți locația.", link="/prieteni")
    _tell_parents(user, g["name"])
    return groups_of(user["id"])


def _my_group(conn, user_id: int, group_id: str):
    try:
        gid = int(group_id)
    except (TypeError, ValueError):
        raise NotFound("Grupul nu există.") from None
    g = conn.execute(select(db.friend_groups).where(db.friend_groups.c.id == gid)).mappings().first()
    member = g and conn.execute(select(db.group_members.c.user_id).where(
        db.group_members.c.group_id == gid, db.group_members.c.user_id == user_id)).first()
    if not member:  # același răspuns și pentru un grup străin, ca să nu se poată număra grupurile
        raise NotFound("Grupul nu există.")
    return g


def leave_group(user_id: int, group_id: str) -> list[dict]:
    gm = db.group_members
    with store.engine.begin() as conn:
        g = _my_group(conn, user_id, group_id)
        conn.execute(delete(gm).where(gm.c.group_id == g["id"], gm.c.user_id == user_id))
        left = list(conn.execute(
            select(gm.c.user_id).where(gm.c.group_id == g["id"]).order_by(gm.c.joined_at, gm.c.user_id)).scalars())
        if not left:
            conn.execute(delete(db.friend_groups).where(db.friend_groups.c.id == g["id"]))
        elif g["owner_id"] == user_id:
            conn.execute(update(db.friend_groups).where(db.friend_groups.c.id == g["id"]).values(owner_id=left[0]))
    return groups_of(user_id)


def set_meeting_point(user: dict, group_id: str, zone_slug: str | None = None, lat: float | None = None,
                      lng: float | None = None, note: str | None = None) -> list[dict]:
    _check_point(lat, lng)
    _check_zone(zone_slug)
    if lat is None and zone_slug is None:
        raise Invalid("Alege o zonă sau un punct pe hartă.")
    if zone_slug is None:
        zone_slug = zone_at(lat, lng)
    note = " ".join(str(note or "").split())[:120] or None
    gm = db.group_members
    with store.engine.begin() as conn:
        g = _my_group(conn, user["id"], group_id)
        conn.execute(update(db.friend_groups).where(db.friend_groups.c.id == g["id"]).values(
            meet_zone=zone_slug, meet_lat=lat, meet_lng=lng, meet_note=note, meet_by=user["id"], meet_at=_now()))
        others = [u for u in conn.execute(select(gm.c.user_id).where(gm.c.group_id == g["id"])).scalars()
                  if u != user["id"]]
    z = zone(zone_slug)
    where = z["name"] if z else "punctul de pe hartă"
    notifications.notify_many(others, "family", f"Punct de întâlnire: {where}",
                              f"{user['first_name']} l-a pus pentru grupul „{g['name']}”." + (f" {note}" if note else ""),
                              link="/prieteni")
    return groups_of(user["id"])


def clear_meeting_point(user_id: int, group_id: str) -> list[dict]:
    with store.engine.begin() as conn:
        g = _my_group(conn, user_id, group_id)
        conn.execute(update(db.friend_groups).where(db.friend_groups.c.id == g["id"]).values(
            meet_zone=None, meet_lat=None, meet_lng=None, meet_note=None, meet_by=None, meet_at=None))
    return groups_of(user_id)

