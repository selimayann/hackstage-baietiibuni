"""Owner: Ayan. Planetele galaxiei. Fiecare festival sau concert mare e o planetă.

Planetele de bază sunt în app/data/planets.json (planeta principală e NIBIRU). Pe lângă ele, un organizator
își poate face planete noi în editor (`create`, `update`, `delete`): stau în baza de date (docstore) și apar
pentru toată lumea în galaxie. O planetă nouă poate fi dată unui alt cont (organizator sau artist), care o
poate apoi edita.

Un eveniment ține de o planetă prin câmpul `planet` din events.json; fără câmp, e pe planeta principală.
O planetă cu evenimente e „live”, una fără e „soon” (în curând).
"""
from __future__ import annotations

import json
import re
import unicodedata
from datetime import date, datetime, timezone
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select

from app.core import auth, db, docstore, location, notifications, services
from app.core.errors import Conflict, Forbidden, Invalid, NotFound
from app.core.store import store

DEFAULT = "valuri"   # identificator intern al planetei principale (se afișează NIBIRU)
FIRST = (DEFAULT, "beach-please")   # mereu primele în galaxie, în ordinea asta: NIBIRU, apoi Beach, Please!
COLLECTION = "core.planets"
LOOKS = ("swirl", "bands", "rock", "ice", "lava")
KINDS = ("festival", "concert")
MAX_PER_ACCOUNT = 6
MAX_CUSTOM = 60
MAX_ARTISTS = 12
OWNER_ROLES = ("organizer", "artist")
_FILE = Path(__file__).resolve().parent.parent / "data" / "planets.json"
_ROMANIA = (45.9432, 24.9668)   # centrul țării: pentru un oraș pe care nu-l știm

# Orașele pentru harta țării (un editor fără hartă: omul scrie orașul, noi punem coordonatele).
CITIES = {
    "alba iulia": (46.0733, 23.5805), "arad": (46.1866, 21.3123), "bacau": (46.5670, 26.9146),
    "baia mare": (47.6567, 23.5850), "brasov": (45.6427, 25.5887), "braila": (45.2692, 27.9575),
    "bucuresti": (44.4268, 26.1025), "buzau": (45.1500, 26.8333), "cluj-napoca": (46.7712, 23.6236),
    "cluj": (46.7712, 23.6236), "constanta": (44.1598, 28.6348), "craiova": (44.3302, 23.7949),
    "galati": (45.4353, 28.0080), "iasi": (47.1585, 27.6014), "oradea": (47.0465, 21.9189),
    "pitesti": (44.8565, 24.8692), "ploiesti": (44.9367, 26.0129), "sibiu": (45.7983, 24.1256),
    "suceava": (47.6514, 26.2556), "targu mures": (46.5386, 24.5575), "timisoara": (45.7489, 21.2087),
    "mamaia": (44.2500, 28.6167), "vama veche": (43.7530, 28.5750), "costinesti": (43.9500, 28.6333),
}


@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads(_FILE.read_text(encoding="utf-8"))


def _plain(text: str) -> str:
    """Fără diacritice, cu litere mici: pentru slug și pentru căutarea orașului."""
    text = unicodedata.normalize("NFKD", str(text))
    return "".join(c for c in text if not unicodedata.combining(c)).lower().strip()


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", _plain(name)).strip("-")[:40]


def _clean(text, limit: int) -> str:
    return " ".join("".join(c for c in str(text or "") if c.isprintable()).split())[:limit]


def _custom() -> list[dict]:
    return docstore.find(COLLECTION)


def _all() -> list[dict]:
    return [*_data()["planets"], *_custom()]


def _find(slug: str) -> dict | None:
    return next((p for p in _all() if p["slug"] == slug), None)


def of_event(event: dict) -> str:
    return event.get("planet") or DEFAULT


def _owner_name(user_id: int | None) -> str | None:
    user = auth.get_user(user_id) if user_id else None
    return f"{user['first_name']} {user['last_name'][:1]}." if user else None


_PUBLIC = ("slug", "name", "kind", "city", "venue", "lat", "lng", "starts_at", "ends_at", "color", "tagline")


def _out(p: dict) -> dict:
    events = [e for e in store.events.values() if of_event(e) == p["slug"]]
    artists = [{"slug": a, "name": store.artists[a]["name"]} for a in p.get("artists", []) if a in store.artists]
    has_map = any((z.get("planet") or DEFAULT) == p["slug"] for z in location.zones())
    custom = bool(p.get("custom"))
    return {
        **{k: p[k] for k in _PUBLIC}, "look": p.get("look") or "swirl", "ring": bool(p.get("ring")),
        "moons": int(p.get("moons") or 0), "artists": artists, "status": "live" if events else "soon",
        "events_count": len(events), "has_map": has_map, "custom": custom,
        "logo": p.get("logo") or None,   # logo-ul festivalului, desenat în fața planetei (fișier din frontend/public)
        "owner_name": _owner_name(p.get("owner_id")) if custom else None,
    }


def _order(p: dict):
    """Ordinea din galaxie, deci și a favoritelor de pe Acasă: întâi planetele din FIRST, în ordinea de acolo,
    apoi cele cu bilete, cele de bază înaintea celor din editor, după dată."""
    pinned = FIRST.index(p["slug"]) if p["slug"] in FIRST else len(FIRST)
    return (pinned, p["status"] != "live", p["custom"], p["starts_at"])


def galaxy() -> dict:
    d = _data()
    planets = sorted((_out(p) for p in _all()), key=_order)
    return {"name": d["galaxy"]["name"], "tagline": d["galaxy"]["tagline"], "planets": planets}


def get(slug: str) -> dict:
    p = _find(slug)
    if not p:
        raise NotFound("Planeta nu există.")
    return {**_out(p), "events": services.list_events(planet=slug)}


# ------------------------------------------------ editorul de planete (organizatori)


def _editable(p: dict, user: dict) -> bool:
    return user["id"] in (p.get("created_by"), p.get("owner_id"))


def _mine_out(p: dict, user: dict) -> dict:
    owner = auth.get_user(p["owner_id"]) if p.get("owner_id") else None
    return {**_out(p), "owner_email": owner["email"] if owner else None, "artist_slugs": list(p.get("artists", [])),
            "can_delete": p.get("created_by") == user["id"], "created_at": p.get("created_at")}


def mine(user: dict) -> dict:
    """Planetele pe care contul le poate edita: cele făcute de el și cele primite."""
    items = sorted((p for p in _custom() if _editable(p, user)), key=lambda p: p.get("created_at") or "", reverse=True)
    made = sum(1 for p in _custom() if p.get("created_by") == user["id"])
    return {"planets": [_mine_out(p, user) for p in items], "can_create": user["role"] == "organizer",
            "left": max(0, MAX_PER_ACCOUNT - made), "looks": list(LOOKS)}


def _owner(email: str | None, creator: dict) -> dict:
    """Contul căruia i se dă planeta. Fără e-mail: cel care o face."""
    if not str(email or "").strip():
        return creator
    email = auth.norm_email(email)
    if email == creator["email"]:
        return creator
    with store.engine.connect() as conn:
        uid = conn.execute(select(db.users.c.id).where(db.users.c.email == email, db.users.c.verified)).scalar()
    user = auth.get_user(uid) if uid else None
    if not user or user["role"] not in OWNER_ROLES:
        raise Invalid("Planeta se poate da doar unui cont de organizator sau de artist care există deja.")
    return user


def _day(value, field: str) -> str:
    try:
        return date.fromisoformat(str(value)).isoformat()
    except ValueError:
        raise Invalid(f"Data ({field}) trebuie scrisă AAAA-LL-ZZ.") from None


def _fields(data: dict, current: dict | None = None) -> dict:
    """Câmpurile curățate și verificate. `data` are doar ce a trimis omul; restul rămâne din `current`."""
    p = dict(current or {})
    if "name" in data:
        p["name"] = _clean(data["name"], 24).upper()
        if len(p["name"]) < 2 or not _slug(p["name"]):
            raise Invalid("Numele planetei are între 2 și 24 de caractere și măcar o literă sau o cifră.")
    if "kind" in data:
        if data["kind"] not in KINDS:
            raise Invalid("Planeta e un festival sau un concert.")
        p["kind"] = data["kind"]
    if "city" in data:
        p["city"] = _clean(data["city"], 40)
        if len(p["city"]) < 2:
            raise Invalid("Scrie orașul planetei.")
        p["lat"], p["lng"] = CITIES.get(_plain(p["city"]), _ROMANIA)
    if "venue" in data:
        p["venue"] = _clean(data["venue"], 60)
    if "tagline" in data:
        p["tagline"] = _clean(data["tagline"], 140)
    if "starts_at" in data:
        p["starts_at"] = _day(data["starts_at"], "început")
    if "ends_at" in data:
        p["ends_at"] = _day(data["ends_at"], "sfârșit")
    if p.get("starts_at") and p.get("ends_at") and p["ends_at"] < p["starts_at"]:
        raise Invalid("Planeta nu se poate termina înainte să înceapă.")
    if "color" in data:
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", str(data["color"])):
            raise Invalid("Culoarea se scrie ca #RRGGBB.")
        p["color"] = str(data["color"]).lower()
    if "look" in data:
        if data["look"] not in LOOKS:
            raise Invalid(f"Suprafața planetei e una dintre: {', '.join(LOOKS)}.")
        p["look"] = data["look"]
    if "ring" in data:
        p["ring"] = bool(data["ring"])
    if "moons" in data:
        if not isinstance(data["moons"], int) or not 0 <= data["moons"] <= 3:
            raise Invalid("O planetă are cel mult 3 sateliți.")
        p["moons"] = data["moons"]
    if "artists" in data:
        slugs = list(dict.fromkeys(data["artists"] or []))
        unknown = [a for a in slugs if a not in store.artists]
        if unknown or len(slugs) > MAX_ARTISTS:
            raise Invalid(f"Alege cel mult {MAX_ARTISTS} artiști din lista aplicației.")
        p["artists"] = slugs
    return p


def _name_taken(name: str, except_slug: str | None = None) -> bool:
    key = _slug(name)
    return any(_slug(p["name"]) == key or p["slug"] == key for p in _all() if p["slug"] != except_slug)


def create(user: dict, data: dict) -> dict:
    """O planetă nouă în galaxie. Doar organizatorii. `data` vine din PlanetBody."""
    if user["role"] != "organizer":
        raise Forbidden("Doar organizatorii pot face planete noi.")
    existing = _custom()
    if sum(1 for p in existing if p.get("created_by") == user["id"]) >= MAX_PER_ACCOUNT:
        raise Conflict(f"Ai deja {MAX_PER_ACCOUNT} planete. Șterge una ca să faci alta.")
    if len(existing) >= MAX_CUSTOM:
        raise Conflict("Galaxia e plină deocamdată.")
    owner = _owner(data.get("owner_email"), user)
    p = _fields({"venue": "", "tagline": "", "look": "swirl", "ring": False, "moons": 0, "artists": [],
                 **{k: v for k, v in data.items() if k != "owner_email" and v is not None}})
    if _name_taken(p["name"]):
        raise Conflict("Există deja o planetă cu numele acesta. Alege altul.")
    if owner["role"] == "artist" and owner.get("artist_slug") in store.artists and owner["artist_slug"] not in p["artists"]:
        p["artists"] = [owner["artist_slug"], *p["artists"]][:MAX_ARTISTS]   # planeta unui artist îl are pe afiș
    p.update(slug=_slug(p["name"]), custom=True, created_by=user["id"], owner_id=owner["id"],
             created_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    docstore.put(COLLECTION, p["slug"], p)
    _tell_owner(p, owner, user)
    return _mine_out(p, user)


def update(user: dict, slug: str, data: dict) -> dict:
    """Schimbă o planetă făcută în editor. Cel care a făcut-o sau cel care a primit-o. Slug-ul nu se schimbă."""
    current = docstore.get(COLLECTION, slug)
    if not current or not _editable(current, user):
        raise NotFound("Planeta nu există sau nu e a ta.")
    sent = {k: v for k, v in data.items() if v is not None}
    p = _fields({k: v for k, v in sent.items() if k != "owner_email"}, current)
    if "name" in sent and _name_taken(p["name"], except_slug=slug):
        raise Conflict("Există deja o planetă cu numele acesta. Alege altul.")
    if "owner_email" in sent:
        if current.get("created_by") != user["id"]:
            raise Forbidden("Doar cel care a făcut planeta o poate da altcuiva.")
        owner = _owner(sent["owner_email"], user)
        if owner["id"] != current.get("owner_id"):
            p["owner_id"] = owner["id"]
            _tell_owner(p, owner, user)
    docstore.put(COLLECTION, slug, p)
    return _mine_out(p, user)


def delete(user: dict, slug: str) -> None:
    current = docstore.get(COLLECTION, slug)
    if not current or current.get("created_by") != user["id"]:
        raise NotFound("Planeta nu există sau nu e făcută de tine.")
    docstore.delete(COLLECTION, slug)


def _tell_owner(p: dict, owner: dict, by: dict) -> None:
    if owner["id"] == by["id"]:
        return
    notifications.notify(owner["id"], "system", f"Ai primit planeta {p['name']}",
                         f"{by['first_name']} ți-a dat o planetă în galaxie. O poți schimba din editor.",
                         link="/#galaxie")  # #323: editorul de planete nu are încă pagină
