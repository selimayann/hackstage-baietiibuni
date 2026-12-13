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
from app.core import discounts, notifications
from app.core.errors import Invalid
from app.festival import gates

TZ = ZoneInfo("Europe/Bucharest")
SPEED = 15  # timpul simulat merge de 15 ori mai repede: 30 de minute trec în 2, cât să se vadă în demo
HORIZON = 30  # minute, cât de departe estimăm
WINDOW = 5  # minute, din cât trecut calculăm tendința
STEADY = 0.15  # schimbare estimată în 30 de minute sub care zona e „stabilă” și prognoza rămâne cât e acum
SCENARIOS = ("normal", "surge", "heat")
SURGE_ZONE = "fata-scenei"

BUSY, CROWDED, DANGER = 0.60, 0.80, 0.95
CLEAR = 0.90  # o avertizare pornită se stinge abia sub pragul ăsta, ca să nu clipească
CROWD_HOLD = 45  # minute simulate (3 reale): cât rămâne sigur aprinsă o avertizare de zonă, chiar dacă prognoza coboară puțin
CROWD_CLEAR = 0.80  # avertizarea de zonă: până zona și prognoza ei coboară sub „aglomerat”
HOT, HOT_CROWD = 35.0, 0.60  # caniculă periculoasă: ambele praguri trecute deodată
HEAT_UP = 1.0  # °C pe minut simulat: de la 29 la 35 în 6 minute simulate (24 de secunde reale)

# Oferta anti-aglomerație: când o zonă se umple, trimitem o parte din oameni la mâncare, în altă zonă
OFFER_AHEAD = 15  # minute: o pornim când zona devine aglomerată cel târziu peste atât
OFFER_SLOPE = 0.008  # creștere pe minut; sub atât e du-te-vino normal
OFFER_PERCENT, OFFER_MINUTES, OFFER_MAX = 20, 15, 3  # cel mult 3 pe scenariu
OFFER_NEAR = 900  # metri
CURVE = 45  # minute, cât din trecut arătăm pe grafic
REACT = 3  # minute, până ajunge lumea să asculte un sfat sau o ofertă

_clock = time.monotonic  # înlocuit în teste
_lock = threading.Lock()
# Fiecare scenariu pornește de la starea lăsată de cel dinainte: {"at", "scenario", "people", "temp", "queues"},
# plus ce am făcut noi între timp: {"offers", "advice"} și de când e aprinsă fiecare avertizare de zonă: {"held"}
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
        _phases.append({
            "at": t - WINDOW, "scenario": "normal", "people": {z["slug"]: z["usual"] for z in _zones()}, "temp": 29.0,
            "queues": {g["slug"]: 0.0 for g in gates.all_gates()}, "offers": [], "advice": None, "held": {},
        })
    return next((p for p in reversed(_phases) if p["at"] <= t), _phases[0])


def _offer_minutes(offer: dict, t: float) -> float:
    """Câte minute a avut oferta efect până acum."""
    return max(0.0, min(t, offer["ends"]) - offer["starts"] - REACT)


def _density(zone: dict, t: float, with_offers: bool = True) -> float:
    p = _phase(t)
    offers = p["offers"] if with_offers else []
    density = _without_offers(zone, p, t)
    for o in offers:
        if o["from_zone"] == zone["slug"]:  # cât merge oferta, zona crește de vreo patru ori mai încet
            density -= 0.009 * _offer_minutes(o, t)
        elif o["to_zone"] == zone["slug"]:  # vin oameni la mâncare, apoi pleacă încet
            density += 0.006 * _offer_minutes(o, t) * math.exp(-max(0.0, t - o["ends"]) / 15)
    return density


def _without_offers(zone: dict, p: dict, t: float) -> float:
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
    # Se încălzește repede, cât să vină avertizarea în ~25 de secunde reale de la „Caniculă”; se răcește încet
    step = (HEAT_UP if target > p["temp"] else 0.2) * max(0.0, t - p["at"])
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
        before = _phase(t)
        phase = {
            "at": t, "scenario": scenario, "people": {z["slug"]: _density(z, t) for z in _zones()}, "temp": _temperature(t),
            "queues": {g["slug"]: gates.queue(g, before, t) for g in gates.all_gates()}, "offers": [], "advice": None, "held": {},
        }
        _phases.append(phase)
        del _phases[:-20]
        _active.clear()
    return organizer_status()


# ---------------------------------------------------------------- tendința, estimarea, avertizările


def _level(density: float) -> str:
    return "danger" if density >= DANGER else "crowded" if density >= CROWDED else "busy" if density >= BUSY else "ok"


def _measure(t: float) -> tuple[list[dict], float, float]:
    """Zonele (CrowdZone, plus `_slope` pe minut), temperatura și cât crește ea pe minut."""
    zones = []
    for z in _zones():
        density = _people(z, t) / z["capacity"]
        slope = (density - _people(z, t - WINDOW) / z["capacity"]) / WINDOW
        if abs(slope * HORIZON) <= STEADY:  # du-te-vino: nu-l ducem 30 de minute înainte, altfel prognoza sare la fiecare citire
            slope = 0.0
        forecast = max(0.0, density + slope * HORIZON)
        change = slope * HORIZON
        zones.append({
            "slug": z["slug"], "name": z["name"], "lat": z["lat"], "lng": z["lng"],
            "capacity": z["capacity"], "people": _people(z, t), "density": round(density, 3), "level": _level(density),
            "trend": "up" if change > STEADY else "down" if change < -STEADY else "steady",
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


def _alerts(zones: list[dict], temp: float, temp_slope: float, doors: list[dict]) -> tuple[list[dict], list[dict]]:
    """Avertizările de acum (SafetyAlert) și cele critice apărute chiar la apelul ăsta."""
    now = datetime.now(TZ)
    t, held = _now(), _phases[-1]["held"]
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
            # Rămâne aprinsă cât zona e încă aglomerată: oferta simulată aplatizează prognoza și o făcea să clipească.
            calm = max(z["forecast_density"], z["density"]) < CROWD_CLEAR
            if id_ not in held or (calm and t - held[id_] >= CROWD_HOLD):
                held.pop(id_, None)
                continue
            m = HORIZON
        held.setdefault(id_, t)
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

    for g in doors:
        wait, ahead = g["wait_minutes"], g["forecast_minutes"]
        if max(wait, ahead) < (gates.CLEAR if f"gate-{g['slug']}" in _active else gates.QUEUE):
            continue
        now_queued = gates.queued_now(g)
        when = "acum" if now_queued else f"{_in_minutes(gates.AHEAD).lower()}"
        why = [
            f"{'Un autobuz ajunge' if b['count'] == 1 else str(b['count']) + ' autobuze ajung'} la "
            f"{(now + timedelta(minutes=b['minutes'])):%H:%M}, cu {_people_ro(b['people'])}."
            for b in g["buses"]
        ]
        todo = []
        if g["extra_lanes"]:
            todo.append(f"Deschide încă {'o linie' if g['extra_lanes'] == 1 else str(g['extra_lanes']) + ' linii'} la {g['name']}.")
        if g["better"]:
            todo.append(f"{_gate_name(doors, g['better'])} e liberă.")
        add(f"gate-{g['slug']}", "crowd", "warning", g, 0 if now_queued else gates.AHEAD,
            f"{g['name']}: {when}, coadă de aproximativ {_about(wait if now_queued else ahead)}", " ".join(why + todo))

    for id_ in set(_active) - {a["id"] for a in found}:
        del _active[id_]
    new_alerts = []
    for a in found:
        key = a["id"]
        if (a["severity"] == "critical" or key.startswith("gate-")) and _notified.get(key) != _phases[-1]["at"]:
            _notified[key] = _phases[-1]["at"]
            new_alerts.append(a)
        a["created_at"] = _active.setdefault(key, now.isoformat(timespec="seconds"))
    found.sort(key=lambda a: (a["severity"] != "critical", a["predicted_for"]))
    return found, new_alerts


def _people_ro(n: int) -> str:
    return "un om" if n == 1 else f"{n} {'de ' if n % 100 == 0 or n % 100 >= 20 else ''}oameni"


def _about(minutes: int) -> str:
    """Din 5 în 5: estimarea nu e la minut."""
    n = max(5, 5 * round(minutes / 5))
    return f"{n} {'de ' if n >= 20 else ''}minute"


def _gate_name(doors: list[dict], slug: str) -> str:
    return next(g["name"] for g in doors if g["slug"] == slug)


# ---------------------------------------------------------------- ce facem noi: oferta pe zone și sfatul de la porți


@lru_cache
def _food_zones() -> frozenset[str]:
    """Zonele care au standuri de mâncare."""
    food = [p for p in content.base_places() if p["category"] == "mancare"]  # fără cozi: ele cer lacătul de aici
    return frozenset(z["slug"] for z in _zones() if any(_meters(p, z) <= z["radius_m"] for p in food))


def _meters(a: dict, b: dict) -> float:
    east = (a["lng"] - b["lng"]) * 111_195 * math.cos(math.radians(a["lat"]))
    return math.hypot((a["lat"] - b["lat"]) * 111_195, east)


def _start_offer(zones: list[dict], t: float) -> None:
    """Pornește oferta pentru prima zonă care urmează să se aglomereze, spre cea mai liberă zonă cu mâncare de lângă ea."""
    offers = _phase(t)["offers"]
    if len(offers) >= OFFER_MAX or any(t < o["ends"] for o in offers):
        return
    filling = [z for z in zones if z["_slope"] >= OFFER_SLOPE and z["density"] + z["_slope"] * OFFER_AHEAD >= CROWDED]
    for z in sorted(filling, key=lambda z: -z["density"]):
        free = [o for o in zones if o["slug"] != z["slug"] and o["slug"] in _food_zones()
                and max(o["density"], o["forecast_density"]) < CROWDED and _meters(o, z) <= OFFER_NEAR]
        if not free:
            continue
        limits = discounts.settings()  # organizatorul hotărăște dacă se dau reduceri și cât de mari
        if not limits["enabled"]:
            return
        to = min(free, key=lambda o: o["density"])
        offers.append({
            "from_zone": z["slug"], "to_zone": to["slug"], "percent": min(OFFER_PERCENT, limits["max_percent"]),
            "starts": t, "ends": t + OFFER_MINUTES,
        })
        return


def _offers_out(t: float) -> list[dict]:
    """Ofertele din scenariul de acum (CrowdOffer), cu efectul lor în simulare. Cea mai nouă e prima."""
    by_slug = {z["slug"]: z for z in _zones()}
    out = []
    for i, o in enumerate(_phase(t)["offers"]):
        source, to = by_slug[o["from_zone"]], by_slug[o["to_zone"]]
        out.append({
            "id": f"crowd-{round(_phase(t)['at'])}-{i}", "from_zone": source["slug"], "from_name": source["name"],
            "to_zone": to["slug"], "to_name": to["name"], "percent": o["percent"],
            "active": t < o["ends"], "minutes_left": max(0, math.ceil(o["ends"] - t)),
            "density": round(_density(source, t), 3), "density_without": round(_density(source, t, with_offers=False), 3),
        })
    out.reverse()
    if out:
        source, start = by_slug[out[0]["from_zone"]], max(_phase(t)["at"], t - CURVE)
        steps = max(1, round(t - start))
        times = [start + (t - start) * i / steps for i in range(steps + 1)]
        out[0]["curve"] = [
            {"density": round(_density(source, x), 3), "density_without": round(_density(source, x, with_offers=False), 3)} for x in times
        ]
    return out


_notified: dict[str, float] = {}  # id-ul avertizării -> scenariul în care am anunțat-o, ca să o trimitem o singură dată


def _status() -> dict:
    real = gates.real_data()
    with _lock:
        t = _now()
        phase = _phase(t)
        zones, temp, temp_slope = _measure(t)
        doors = gates.measure(phase, _phase(t - WINDOW), t, WINDOW, real)
        alerts, new_alerts = _alerts(zones, temp, temp_slope, doors)
        _start_offer(zones, t)
        offers = _offers_out(t)
        queued = next((g for g in doors if g["better"] and f"gate-{g['slug']}" in _active), None)
        if queued and not phase["advice"]:  # avertizarea a plecat: peste câteva minute lumea începe să se împartă
            phase["advice"] = {"to": queued["better"], "at": t + REACT}
    for a in new_alerts:
        _notify(a)
    return {
        "updated_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "temperature_c": round(temp, 1),
        "zones": [{k: v for k, v in z.items() if not k.startswith("_")} for z in zones],
        "alerts": alerts,
        "gates": doors,
        "to_enter": gates.SIM_TO_ENTER + real["to_enter"],
        "offers": offers,
    }


def _notify(alert: dict) -> None:
    notifications.notify_role("organizer", "safety", alert["title"], alert["body"], link="/organizator")


# ---------------------------------------------------------------- ce folosesc ruterul și asistentul


def organizer_status() -> dict:
    """LiveStatus complet: cu estimarea pe 30 de minute și toate avertizările."""
    return _status()


def live_status() -> dict:
    """LiveStatus pentru vizitatori: avertizările care îi privesc, scrise pentru ei. Estimarea o văd doar la porți."""
    status = _status()
    level = {z["slug"]: z["level"] for z in status["zones"]}
    name = {z["slug"]: z["name"] for z in status["zones"]}
    alerts = []
    doors = {g["slug"]: g for g in status["gates"]}
    for a in status["alerts"]:
        if a["zone_slug"] in doors:
            g = doors[a["zone_slug"]]
            when = "e coadă acum" if gates.queued_now(g) else f"se face coadă {_in_minutes(gates.AHEAD).lower()}"
            body = f"{_gate_name(status['gates'], g['better'])} e liberă. Intră pe acolo." if g["better"] else "Ia-ți puțin timp în plus."
            alerts.append({**a, "title": f"La {g['name']} {when}", "body": body})
        elif a["kind"] == "heat":
            alerts.append({**a, "title": "E foarte cald", "body": "Bea apă și stai la umbră. Punctele de apă și de prim ajutor sunt pe hartă."})
        elif level[a["zone_slug"]] in ("crowded", "danger"):
            alerts.append({**a, "title": f"Aglomerat: {name[a['zone_slug']]}", "body": "Alege altă zonă sau revino mai târziu."})
    zones = [{k: v for k, v in z.items() if not k.startswith("forecast_")} for z in status["zones"]]
    # Ofertele nu ajung aici cât timp reducerea nu se poate folosi la stand (#210, partea lui Ayan)
    return {
        "updated_at": status["updated_at"], "temperature_c": status["temperature_c"], "zones": zones, "alerts": alerts,
        "gates": [{k: g[k] for k in ("slug", "name", "aliases", "wait_minutes", "forecast_minutes", "level", "better")} for g in status["gates"]],
    }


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


def zones_past(minutes: int) -> list[dict]:
    """Ce au citit senzorii simulați în ultimele minute, de la cel mai vechi la acum, fără avertizări și oferte:
    zonele cu `density`, temperatura și minutul simulat."""
    with _lock:
        now = _now()
        return [
            {"zones": [{**z, "density": _people(z, t) / z["capacity"]} for z in _zones()], "temperature": _temperature(t), "minute": t}
            for t in (now - m for m in range(minutes, -1, -1))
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
