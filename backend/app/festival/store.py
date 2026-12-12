"""Owner: Onete. Ziua festivalului: aglomerația simulată, avertizările, autobuzul și cazarea verificată.

Nu avem senzori, deci numărul de oameni vine dintr-un simulator. Tot ce urmează după el (tendința, estimarea,
avertizările) folosește doar numerele din ultimele minute, nu și scenariul ales, deci ar merge la fel cu senzori reali.
Starea stă în memorie (un singur proces de backend) și pornește de la „normal” după o repornire.
"""
from __future__ import annotations

import json
import math
import threading
import time
from datetime import date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from app.content import store as content
from app.core import notifications
from app.core.errors import Invalid

TZ = ZoneInfo("Europe/Bucharest")
SPEED = 15  # timpul simulat merge de 15 ori mai repede: 30 de minute trec în 2, cât să se vadă în demo
HORIZON = 30  # minute, cât de departe estimăm
WINDOW = 5  # minute, din cât trecut calculăm tendința
SCENARIOS = ("normal", "surge", "heat")
SURGE_ZONE = "fata-scenei"

BUSY, CROWDED, DANGER = 0.60, 0.80, 0.95
CLEAR = 0.90  # o avertizare pornită se stinge abia sub pragul ăsta, ca să nu clipească
HOT, HOT_CROWD = 35.0, 0.60  # caniculă periculoasă: ambele praguri trecute deodată

_clock = time.monotonic  # înlocuit în teste
_lock = threading.Lock()
# Fiecare scenariu pornește de la starea lăsată de cel dinainte: {"at", "scenario", "people", "temp"}
_phases: list[dict] = []
_active: dict[str, str] = {}  # id-ul avertizării -> created_at


PLANET = "valuri"  # planeta pe care rulează simulatorul, estimarea și avertizările


@lru_cache
def _all_zones() -> list[dict]:
    return _load("zones.json")


def _zones() -> list[dict]:
    """Zonele cu senzori simulați: doar cele ale festivalului VALURI."""
    return [z for z in _all_zones() if z["planet"] == PLANET]


def _load(name: str) -> list[dict]:
    return json.loads((Path(__file__).resolve().parents[1] / "data" / name).read_text(encoding="utf-8"))


# ---------------------------------------------------------------- simulatorul


def _now() -> float:
    """Minutul simulat."""
    return _clock() / 60 * SPEED


def _phase(t: float) -> dict:
    if not _phases:
        _phases.append({"at": t - WINDOW, "scenario": "normal", "people": {z["slug"]: z["usual"] for z in _zones()}, "temp": 29.0})
    return next((p for p in reversed(_phases) if p["at"] <= t), _phases[0])


def _density(zone: dict, t: float) -> float:
    p = _phase(t)
    start, minutes = p["people"][zone["slug"]], max(0.0, t - p["at"])
    if p["scenario"] == "surge" and zone["slug"] == SURGE_ZONE:
        return min(1.05, start + 0.012 * minutes)
    target = min(0.78, zone["usual"] + 0.1) if p["scenario"] == "heat" else zone["usual"]
    if start < target:  # zonele se umplu încet și se golesc repede
        return min(target, start + 0.0035 * minutes)
    return target + (start - target) * math.exp(-minutes / 6)


def _temperature(t: float) -> float:
    p = _phase(t)
    target = 37.5 if p["scenario"] == "heat" else 29.0
    step = 0.2 * max(0.0, t - p["at"])
    return min(target, p["temp"] + step) if target > p["temp"] else max(target, p["temp"] - step)


def _people(zone: dict, t: float) -> int:
    """Câți oameni „numără senzorul”: simularea plus un du-te-vino mic, diferit în fiecare zonă."""
    wobble = 0.008 * math.sin(t / 4 + zone["lat"] * 5000)
    return round(zone["capacity"] * max(0.0, _density(zone, t) + wobble))


def simulate(scenario: str) -> dict:
    """Pornește un scenariu de demo și întoarce starea pentru organizator."""
    if scenario not in SCENARIOS:
        raise Invalid(f"Scenariul nu există. Alege unul dintre: {', '.join(SCENARIOS)}.")
    with _lock:
        t = _now()
        phase = {"at": t, "scenario": scenario, "people": {z["slug"]: _density(z, t) for z in _zones()}, "temp": _temperature(t)}
        _phases.append(phase)
        del _phases[:-20]
        _active.clear()
    return organizer_status()


# ---------------------------------------------------------------- tendința, estimarea, avertizările


def _level(density: float) -> str:
    return "danger" if density >= DANGER else "crowded" if density >= CROWDED else "busy" if density >= BUSY else "ok"


def _measure() -> tuple[list[dict], float, float]:
    """Zonele (CrowdZone, plus `_slope` pe minut), temperatura și cât crește ea pe minut."""
    t = _now()
    zones = []
    for z in _zones():
        density = _people(z, t) / z["capacity"]
        slope = (density - _people(z, t - WINDOW) / z["capacity"]) / WINDOW
        forecast = max(0.0, density + slope * HORIZON)
        change = slope * HORIZON
        zones.append({
            "slug": z["slug"], "name": z["name"], "lat": z["lat"], "lng": z["lng"],
            "capacity": z["capacity"], "people": _people(z, t), "density": round(density, 3), "level": _level(density),
            "trend": "up" if change > 0.1 else "down" if change < -0.1 else "steady",
            "forecast_density": round(forecast, 3), "forecast_level": _level(forecast),
            "_slope": slope, "_where": z["where"],
        })
    temp = _temperature(t)
    return zones, temp, (temp - _temperature(t - WINDOW)) / WINDOW


def _first_minute(risky) -> int | None:
    """Peste câte minute (0–30) devine adevărat `risky(minut)`."""
    return next((m for m in range(HORIZON + 1) if risky(m)), None)


def _in_minutes(m: int) -> str:
    return "Acum" if m == 0 else "Într-un minut" if m == 1 else f"În {m} minute" if m < 20 else f"În {m} de minute"


def _alerts(zones: list[dict], temp: float, temp_slope: float) -> tuple[list[dict], list[dict]]:
    """Avertizările de acum (SafetyAlert) și cele critice apărute chiar la apelul ăsta."""
    now = datetime.now(TZ)
    found = []

    def add(id_: str, kind: str, severity: str, zone: dict, minutes: int, title: str, body: str) -> None:
        found.append({
            "id": id_, "kind": kind, "severity": severity, "zone_slug": zone["slug"], "title": title, "body": body,
            "predicted_for": (now + timedelta(minutes=minutes)).isoformat(timespec="seconds"),
        })

    for z in zones:
        id_ = f"crowd-{z['slug']}"
        m = _first_minute(lambda m: z["density"] + z["_slope"] * m >= DANGER)
        if m is None:
            if id_ not in _active or z["forecast_density"] < CLEAR:
                continue
            m = HORIZON
        add(id_, "crowd", "critical", z, m,
            f"{_in_minutes(m)}, zona {z['_where']} {'e periculos de plină' if m == 0 else 'devine periculoasă'}",
            f"Sunt {z['people']} de oameni la {z['capacity']} de locuri. Oprește accesul în zonă și trimite oamenii spre alte zone.")

    def hot(z: dict, m: int) -> bool:
        return temp + temp_slope * m >= HOT and z["density"] >= HOT_CROWD

    # O singură avertizare de căldură, pentru zona cea mai plină
    fullest = max(zones, key=lambda z: z["density"])
    m = _first_minute(lambda m: hot(fullest, m))
    if m is not None:
        places = ", ".join(z["name"] for z in zones if hot(z, m))
        add("heat", "heat", "critical" if m == 0 else "warning", fullest, m,
            f"{_in_minutes(m)}, căldura poate aduce un val de cazuri medicale",
            f"Temperatura trece de {HOT:.0f} °C în zone aglomerate: {places}. Trimite apă și echipe de prim ajutor.")

    for id_ in set(_active) - {a["id"] for a in found}:
        del _active[id_]
    new_critical = []
    for a in found:
        key = a["id"]
        if a["severity"] == "critical" and _notified.get(key) != _phases[-1]["at"]:
            _notified[key] = _phases[-1]["at"]
            new_critical.append(a)
        a["created_at"] = _active.setdefault(key, now.isoformat(timespec="seconds"))
    found.sort(key=lambda a: (a["severity"] != "critical", a["predicted_for"]))
    return found, new_critical


_notified: dict[str, float] = {}  # id-ul avertizării -> scenariul în care am anunțat-o, ca să o trimitem o singură dată


def _status() -> dict:
    with _lock:
        _phase(_now())
        zones, temp, temp_slope = _measure()
        alerts, new_critical = _alerts(zones, temp, temp_slope)
    for a in new_critical:
        _notify(a)
    return {
        "updated_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "temperature_c": round(temp, 1),
        "zones": [{k: v for k, v in z.items() if not k.startswith("_")} for z in zones],
        "alerts": alerts,
    }


def _notify(alert: dict) -> None:
    notifications.notify_role("organizer", "safety", alert["title"], alert["body"], link="/organizator")


# ---------------------------------------------------------------- ce folosesc ruterul și asistentul


def organizer_status() -> dict:
    """LiveStatus complet: cu estimarea pe 30 de minute și toate avertizările."""
    return _status()


def live_status() -> dict:
    """LiveStatus pentru vizitatori: fără estimări, doar avertizările care îi privesc, scrise pentru ei."""
    status = _status()
    level = {z["slug"]: z["level"] for z in status["zones"]}
    name = {z["slug"]: z["name"] for z in status["zones"]}
    alerts = []
    for a in status["alerts"]:
        if a["kind"] == "heat":
            alerts.append({**a, "title": "E foarte cald", "body": "Bea apă și stai la umbră. Punctele de apă și de prim ajutor sunt pe hartă."})
        elif level[a["zone_slug"]] in ("crowded", "danger"):
            alerts.append({**a, "title": f"Aglomerat: {name[a['zone_slug']]}", "body": "Alege altă zonă sau revino mai târziu."})
    zones = [{k: v for k, v in z.items() if not k.startswith("forecast_")} for z in status["zones"]]
    return {**status, "zones": zones, "alerts": alerts}


def list_zones(planet: str = PLANET) -> list[dict]:
    """Zonele unei planete (Zone): centrul și raza pentru GPS, locul de pe desen și cât de aglomerat e acum.

    Pe VALURI nivelul e cel din `/live`. Celelalte planete nu au simulator, deci arată nivelul obișnuit al zonei.
    O planetă fără zone întoarce o listă goală.
    """
    live = {z["slug"]: z["level"] for z in _status()["zones"]} if planet == PLANET else {}
    return [
        {k: z[k] for k in ("slug", "planet", "name", "lat", "lng", "radius_m", "x", "y", "size")}
        | {"level": live.get(z["slug"]) or _level(z["usual"])}
        for z in _all_zones() if z["planet"] == planet
    ]


# ---------------------------------------------------------------- autobuzul și cazarea


def list_trips(day: str | None = None, from_: str | None = None) -> list[dict]:
    """Cursele (TransportTrip) care pleacă într-o zi, în ordinea orei. `from_` e orașul sau „stațiune”.

    Fără `day`: azi, dacă suntem în sezon, altfel prima zi de sezon. Include și cursele pline (`seats_left: 0`).
    Cursele sunt produse din bookables.json, deci locurile se numără și se vând ca la mese și padel.
    """
    if day is None:
        day = min(max(datetime.now(TZ).date(), content.SEASON_START), content.SEASON_END).isoformat()
    trips = []
    for slot in content.slot_availability("transport", day):
        route, minutes = content.trip_details(slot["sku"])
        if from_ and route["from"].casefold() != from_.strip().casefold():
            continue
        departs = datetime.combine(date.fromisoformat(slot["date"]), datetime.strptime(slot["time"], "%H:%M").time(), TZ)
        trips.append({
            "id": f"{slot['sku']}-{slot['date']}-{slot['time'].replace(':', '')}",
            **route,
            "departs_at": departs.isoformat(),
            "arrives_at": (departs + timedelta(minutes=minutes)).isoformat(),
            "seats_left": slot["qty_left"],
            "product": slot["product"],
            "selection": {"date": slot["date"], "time": slot["time"]},
        })
    return sorted(trips, key=lambda t: t["departs_at"])


def list_lodging() -> list[dict]:
    """Cazările (Lodging): întâi cele verificate, apoi după distanță."""
    return sorted(_load("lodging.json"), key=lambda x: (not x["verified"], x["distance_km"]))
