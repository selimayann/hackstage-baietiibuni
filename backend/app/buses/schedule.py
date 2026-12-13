"""Owner: Robert. Liniile, plecările și prețurile autobuzelor spre NIBIRU (date: data/buses.json).

O cursă („run”) e o plecare de pe o linie, într-un sens, într-o zi de serviciu:
  id = "<linie>-<sens>-<AAAA-LL-ZZ>-<HHMM>", sens = "to" (spre festival) sau "back" (înapoi).
Ziua de serviciu ține și după miezul nopții: plecarea „back” de la 01:30 din 17 iulie are ora 25:30 în ziua 16.
Autobuzele unei plecări: câte cere programul (mai multe la orele aglomerate), plus suplimentarea după rezervări.
"""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Bucharest")
DATA = Path(__file__).resolve().parent.parent / "data" / "buses.json"
DIRECTIONS = ("to", "back")
KINDS = ("reserved", "free", "standing")


@lru_cache
def data() -> dict:
    return json.loads(DATA.read_text(encoding="utf-8"))


def now() -> datetime:
    return datetime.now(TZ)


def _min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def line(slug: str) -> dict | None:
    return next((ln for ln in data()["lines"] if ln["slug"] == slug), None)


def stop(line_slug: str, stop_slug: str) -> dict | None:
    ln = line(line_slug)
    return next((s for s in ln["stops"] if s["slug"] == stop_slug), None) if ln else None


def festival() -> dict:
    return data()["festival"]


def route(line_slug: str, direction: str) -> list[dict]:
    """Stațiile în ordinea mersului, cu minutele de la plecare (`offset`); festivalul la capăt sau la început."""
    ln = line(line_slug)
    total = max(s["minutes"] for s in ln["stops"])
    fest = {**festival(), "minutes": 0, "price": 0}
    if direction == "to":
        return [*({**s, "offset": total - s["minutes"]} for s in ln["stops"]), {**fest, "offset": total}]
    return [{**fest, "offset": 0}, *({**s, "offset": s["minutes"]} for s in reversed(ln["stops"]))]


def price(line_slug: str, stop_slug: str, kind: str) -> int:
    """Nerezervat = prețul stației (după distanță); rezervat = dublu; în picioare = jumătate."""
    base = stop(line_slug, stop_slug)["price"]
    return {"reserved": base * 2, "free": base, "standing": max(1, round(base / 2))}[kind]


def standing_allowed(line_slug: str, stop_slug: str) -> bool:
    return stop(line_slug, stop_slug)["minutes"] <= data()["bus"]["standing_max_minutes"]


def _departures(direction: str) -> list[tuple[int, int]]:
    """(minutul plecării în ziua de serviciu, câte autobuze cere programul)."""
    sc = data()["schedule"][direction]
    start, until = _min(sc["from"]), _min(sc["until"])
    times: dict[int, int] = {t: 1 for t in range(start, until + 1, sc["every"])}
    for p in sc.get("peak", []):
        a, b = _min(p["from"]), _min(p["until"])
        for t in range(a, b + 1, p.get("every", sc["every"])):
            times[t] = max(times.get(t, 1), p["buses"])
    return sorted(times.items())


def run_id(line_slug: str, direction: str, day: date, minute: int) -> str:
    return f"{line_slug}-{direction}-{day.isoformat()}-{minute // 60:02d}{minute % 60:02d}"


def parse_run(rid: str) -> tuple[str, str, date, int] | None:
    try:
        line_slug, direction, y, m, d, hhmm = rid.rsplit("-", 5)
        day = date(int(y), int(m), int(d))
        minute = int(hhmm[:2]) * 60 + int(hhmm[2:])
    except (ValueError, IndexError):
        return None
    if not line(line_slug) or direction not in DIRECTIONS:
        return None
    if not any(t == minute for t, _ in _departures(direction)):
        return None
    return line_slug, direction, day, minute


def _at(day: date, minute: int) -> datetime:
    return datetime(day.year, day.month, day.day, tzinfo=TZ) + timedelta(minutes=minute)


def build_run(rid: str, extra_buses: int = 0) -> dict | None:
    parsed = parse_run(rid)
    if not parsed:
        return None
    line_slug, direction, day, minute = parsed
    base = dict(_departures(direction))[minute]
    departs = _at(day, minute)
    stops = [{"slug": s["slug"], "name": s["name"], "lat": s["lat"], "lng": s["lng"],
              "at": (departs + timedelta(minutes=s["offset"])).isoformat(timespec="minutes")} for s in route(line_slug, direction)]
    return {
        "id": rid, "line": line_slug, "line_name": line(line_slug)["name"], "color": line(line_slug)["color"],
        "direction": direction, "service_date": day.isoformat(), "departs_at": departs.isoformat(timespec="minutes"),
        "arrives_at": stops[-1]["at"], "buses": min(data()["max_buses"], base + extra_buses), "planned_buses": base,
        "stops": stops,
    }


def runs_for(line_slug: str, direction: str, day: date) -> list[str]:
    return [run_id(line_slug, direction, day, t) for t, _ in _departures(direction)]


def stop_time(run: dict, stop_slug: str) -> datetime | None:
    s = next((s for s in run["stops"] if s["slug"] == stop_slug), None)
    return datetime.fromisoformat(s["at"]) if s else None
