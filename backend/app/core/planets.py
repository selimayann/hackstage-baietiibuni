"""Owner: Ayan. WAVEZ 2: planetele. Fiecare festival sau concert mare e o planetă din galaxia Talaz.

Datele sunt în app/data/planets.json. Un eveniment ține de o planetă prin câmpul `planet` din events.json;
fără câmp, e pe planeta de bază (`valuri`). O planetă cu evenimente e „live”, una fără e „soon” (în curând).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from app.core import location, services
from app.core.errors import NotFound
from app.core.store import store

DEFAULT = "valuri"
_FILE = Path(__file__).resolve().parent.parent / "data" / "planets.json"


@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads(_FILE.read_text(encoding="utf-8"))


def of_event(event: dict) -> str:
    return event.get("planet") or DEFAULT


def _out(p: dict) -> dict:
    events = [e for e in store.events.values() if of_event(e) == p["slug"]]
    artists = [{"slug": a, "name": store.artists[a]["name"]} for a in p.get("artists", []) if a in store.artists]
    has_map = any((z.get("planet") or DEFAULT) == p["slug"] for z in location.zones())
    return {**{k: v for k, v in p.items() if k != "artists"}, "artists": artists,
            "status": "live" if events else "soon", "events_count": len(events), "has_map": has_map}


def galaxy() -> dict:
    d = _data()
    planets = sorted((_out(p) for p in d["planets"]), key=lambda p: (p["status"] != "live", p["starts_at"]))
    return {"name": d["galaxy"]["name"], "tagline": d["galaxy"]["tagline"], "planets": planets}


def get(slug: str) -> dict:
    p = next((p for p in _data()["planets"] if p["slug"] == slug), None)
    if not p:
        raise NotFound("Planeta nu există.")
    return {**_out(p), "events": services.list_events(planet=slug)}
