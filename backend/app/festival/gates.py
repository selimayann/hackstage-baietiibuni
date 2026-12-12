"""Owner: Onete. Coada de la porți: câtă e acum și câtă va fi peste 15 minute (#210).

Nu avem camere la porți, deci lungimea cozii vine din simulator, ca oamenii din zone. Estimarea nu știe ce scenariu
rulează. Folosește doar:
- cât a crescut coada în ultimele minute;
- autobuzele care ajung în curând, cu locurile rezervate (cele reale din orar, plus cele simulate);
- câți mai au de intrat, ca să nu anunțe o coadă mai mare decât oamenii rămași.
Biletele pentru azi și scanările adevărate de la poartă (`gate_events`) se adună la numerele simulate.
"""
from __future__ import annotations

import json
import math
import time
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.content import store as content
from app.core import db
from app.core.store import store as core

TZ = ZoneInfo("Europe/Bucharest")
AHEAD = 15  # minute, cât de departe estimăm coada
QUEUE, CLEAR = 15, 10  # minute de așteptat: de la cât anunțăm coada și sub cât se stinge anunțul
FREE = 10  # minute: sub atât, o poartă e bună de recomandat
SCANS = 10  # minute, din câte scanări reale calculăm cât de repede se intră

# simulatorul, în scenariul „surge”
SURGE_GATE = "intrarea-nord"
WAVE, WAVE_MINUTES = 59, 25  # oameni în plus pe minut și cât ține valul
BUS_AT, BUSES, BUS_PEOPLE = 15, 3, 150  # autobuzele ajung împreună, la minutul 15
MOVED = 0.45  # câți dintre cei veniți pe jos ascultă sfatul și merg la poarta liberă
SIM_TO_ENTER = 6000  # oameni simulați care n-au intrat încă


@lru_cache
def all_gates() -> list[dict]:
    path = Path(__file__).resolve().parents[1] / "data" / "gates.json"
    return json.loads(path.read_text(encoding="utf-8"))


def _capacity(gate: dict) -> int:
    """Câți oameni pot intra pe minut."""
    return gate["lanes"] * gate["lane_per_minute"]


# ---------------------------------------------------------------- simulatorul


def _arrivals(gate: dict, phase: dict, minute: float) -> float:
    """Câți oameni vin pe jos la poartă, pe minut, la `minute` de la începutul scenariului."""
    wave = WAVE if phase["scenario"] == "surge" and minute < WAVE_MINUTES else 0
    advice = phase["advice"]
    moved = wave * MOVED if advice and phase["at"] + minute >= advice["at"] else 0
    if gate["slug"] == SURGE_GATE:
        return gate["usual_per_minute"] + wave - moved
    return gate["usual_per_minute"] + (moved if advice and advice["to"] == gate["slug"] else 0)


def queue(gate: dict, phase: dict, t: float) -> float:
    """Coada fără du-te-vino. Între două momente în care se schimbă ceva crește sau scade constant."""
    end = max(0.0, t - phase["at"])
    changes = {WAVE_MINUTES, BUS_AT} | ({phase["advice"]["at"] - phase["at"]} if phase["advice"] else set())
    points = sorted({0.0, end} | {c for c in changes if 0 < c < end})
    people = phase["queues"][gate["slug"]]
    for a, b in zip(points, points[1:]):
        if a == BUS_AT and phase["scenario"] == "surge" and gate["bus"]:
            people += BUS_PEOPLE
        people = max(0.0, people + (_arrivals(gate, phase, a) - _capacity(gate)) * (b - a))
    return people


def _seen(gate: dict, phase: dict, t: float) -> float:
    """Ce „vede camera”: coada plus cei câțiva oameni care sunt mereu la turnicheți."""
    return queue(gate, phase, t) + _capacity(gate) * (0.8 + 0.6 * math.sin(t / 6 + gate["lanes"]))


def _sim_buses(phase: dict, t: float) -> list[dict]:
    if phase["scenario"] != "surge":
        return []
    return [{"minutes": phase["at"] + BUS_AT - t, "count": BUSES, "people": BUS_PEOPLE}]


# ---------------------------------------------------------------- datele reale


_cache: dict[str, tuple[float, object]] = {}


def _cached(key: str, seconds: float, load):
    """`/live` e cerut de toate telefoanele la câteva secunde: baza de date nu trebuie întrebată de fiecare dată."""
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < seconds:
        return hit[1]
    value = load()
    _cache[key] = (time.monotonic(), value)
    return value


def _load_tickets_and_scans() -> tuple[int, dict[str, int]]:
    now = datetime.now(TZ)
    today = now.date().isoformat()
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    tk, ge = db.tickets.c, db.gate_events.c
    with core.engine.connect() as conn:
        tickets = conn.execute(select(tk.sku, tk.valid_on).where(tk.valid_on.is_not(None), tk.status != "cancelled")).all()
        scans = conn.execute(select(ge.created_at, ge.gate, ge.user_id, ge.fan_name)
                             .where(ge.event == "intrat", ge.created_at >= midnight.astimezone(timezone.utc))).all()

    def today_here(sku: str, valid_on: str) -> bool:
        product = core.products.get(sku) or {}
        event = core.events.get(product.get("event_slug") or "")
        if product.get("kind") not in ("ticket", "pass", "package") or not event or (event.get("planet") or "valuri") != "valuri":
            return False
        days = valid_on.split(" – ")  # „2027-07-15” sau „2027-07-15 – 2027-07-17”
        return days[0][:10] <= today <= days[-1][:10]

    entered = {s.user_id if s.user_id is not None else s.fan_name.lower() for s in scans}
    left = max(0, sum(today_here(*row) for row in tickets) - len(entered))
    recent: dict[str, int] = {}
    for s in scans:
        gate = find(s.gate)
        if gate and db.utc(s.created_at) >= datetime.now(timezone.utc) - timedelta(minutes=SCANS):
            recent[gate["slug"]] = recent.get(gate["slug"], 0) + 1
    return left, recent


def _load_buses() -> list[tuple[datetime, int]]:
    """Cursele de azi spre festival: când ajung și câte locuri sunt rezervate."""
    from app.festival.store import list_trips

    today = datetime.now(TZ).date()
    if not content.SEASON_START <= today <= content.SEASON_END:
        return []
    trips = [t for t in list_trips(today.isoformat()) if t["to"] == "stațiune"]
    return [(datetime.fromisoformat(t["arrives_at"]), content.trip_seats(t["product"]["sku"]) - t["seats_left"]) for t in trips]


def real_data() -> dict:
    """Ce știm sigur: câți cu bilet pentru azi n-au intrat, scanările recente pe poartă și autobuzele care vin."""
    left, scans = _cached("tickets", 10, _load_tickets_and_scans)
    now = datetime.now(TZ)
    buses = [((at - now).total_seconds() / 60, people) for at, people in _cached("buses", 60, _load_buses)]
    return {
        "to_enter": left, "scans": scans,
        "buses": [{"minutes": m, "count": 1, "people": p} for m, p in buses if 0 <= m <= 30 and p > 0],
    }


def find(name: str) -> dict | None:
    """Poarta după slug, nume sau numele trimis de placă („Poarta 1”)."""
    key = name.strip().casefold()
    return next((g for g in all_gates() if key in {x.casefold() for x in (g["slug"], g["name"], *g["aliases"])}), None)


# ---------------------------------------------------------------- estimarea


def measure(phase: dict, before: dict, t: float, window: float, real: dict) -> list[dict]:
    """Porțile, cu așteptarea de acum și de peste 15 minute. `before` e scenariul de acum `window` minute."""
    to_enter = SIM_TO_ENTER + real["to_enter"]
    out = []
    for g in all_gates():
        capacity = _capacity(g)
        now = _seen(g, phase, t)
        known = _sim_buses(phase, t) + real["buses"] if g["bus"] else []
        just_came = sum(b["people"] for b in known if -window <= b["minutes"] < 0)
        buses = [b for b in known if 0 <= b["minutes"] <= AHEAD]
        # cei veniți deodată cu autobuzul nu sunt o tendință, deci nu îi prelungim în viitor
        slope = (now - _seen(g, before, t - window) - just_came) / window
        ahead = now + slope * AHEAD + sum(b["people"] for b in buses)
        ahead = min(max(0.0, ahead), to_enter)
        extra = 0
        if ahead / capacity >= QUEUE:  # câte linii în plus aduc coada înapoi sub prag
            extra = next((n for n in range(1, g["spare_lanes"] + 1)
                          if (ahead - n * g["lane_per_minute"] * AHEAD) / (capacity + n * g["lane_per_minute"]) < QUEUE),
                         g["spare_lanes"])
        busy = queue(g, phase, t) > 0
        entering = capacity if busy else min(capacity, _arrivals(g, phase, max(0.0, t - phase["at"])))
        out.append({
            "slug": g["slug"], "name": g["name"], "aliases": g["aliases"],
            "wait_minutes": round(now / capacity), "forecast_minutes": round(ahead / capacity),
            "level": _level(now / capacity), "queue": round(now), "lanes": g["lanes"], "extra_lanes": extra,
            "per_minute": round(entering + real["scans"].get(g["slug"], 0) / SCANS),
            "buses": [{**b, "minutes": round(b["minutes"])} for b in buses],
        })
    for g in out:  # unde trimitem oamenii când aici e coadă
        others = [o for o in out if o is not g and max(o["wait_minutes"], o["forecast_minutes"]) < FREE]
        crowded = max(g["wait_minutes"], g["forecast_minutes"]) >= CLEAR
        g["better"] = min(others, key=lambda o: o["forecast_minutes"])["slug"] if crowded and others else None
    return out


def queued_now(gate: dict) -> bool:
    """Coada e deja aici (sau se golește), nu doar prevăzută."""
    return gate["wait_minutes"] >= QUEUE or gate["wait_minutes"] >= gate["forecast_minutes"]


def _level(wait: float) -> str:
    return "crowded" if wait >= QUEUE else "busy" if wait >= 5 else "ok"
