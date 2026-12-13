"""Owner: Robert. Unde sunt autobuzele acum.

- Simulate: fiecare cursă care merge acum după orar își are autobuzele pe traseu (între stații, după oră),
  ca pe hartă să se plimbe mereu câteva autobuze, spre festival și înapoi (și la testare, în afara sezonului).
- Reale: șoferul pornește cursa în „Modul șofer”, iar telefonul trimite GPS-ul la câteva secunde. Poziția reală
  înlocuiește autobuzul simulat (autobuzul 1 al cursei). Pozițiile stau în memorie (o singură instanță de server);
  tabelul lui Ayan (#276) le va păstra.
"""
from __future__ import annotations

import math
import threading
from datetime import datetime, timedelta

from app.buses import bookings, schedule as sc

REAL_FRESH = timedelta(minutes=3)   # o poziție reală mai veche de atât nu mai e „live”
STAGGER_MIN = 2                     # autobuzele aceleiași plecări pleacă la 2 minute unul după altul
KMH = 50                            # pentru „ajunge în X minute” de la poziția reală
_real: dict[str, dict] = {}         # run_id → ultima poziție trimisă de șofer
_driving: dict[int, str] = {}       # id-ul șoferului → cursa pe care o face
_lock = threading.Lock()


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    k = math.pi / 180
    x = (b[1] - a[1]) * k * math.cos((a[0] + b[0]) / 2 * k)
    y = (b[0] - a[0]) * k
    return 6371 * math.hypot(x, y)


def _heading(a: dict, b: dict) -> float:
    k = math.pi / 180
    return (math.degrees(math.atan2((b["lng"] - a["lng"]) * math.cos(a["lat"] * k), b["lat"] - a["lat"])) + 360) % 360


def _on_route(r: dict, at: datetime) -> dict | None:
    """Poziția după orar: între două stații, proporțional cu timpul. None dacă nu e pe drum."""
    stops = r["stops"]
    times = [datetime.fromisoformat(s["at"]) for s in stops]
    if not times[0] <= at <= times[-1]:
        return None
    for i in range(len(stops) - 1):
        if times[i] <= at <= times[i + 1]:
            a, b = stops[i], stops[i + 1]
            span = (times[i + 1] - times[i]).total_seconds() or 1
            f = (at - times[i]).total_seconds() / span
            return {"lat": a["lat"] + (b["lat"] - a["lat"]) * f, "lng": a["lng"] + (b["lng"] - a["lng"]) * f,
                    "heading": round(_heading(a, b)), "next": i + 1}
    return None


def active_runs(now: datetime | None = None) -> list[dict]:
    """Cursele pe drum acum (și cele pornite de un șofer), din ziua de serviciu de azi și de ieri (după miezul nopții)."""
    now = now or sc.now()
    out, seen = [], set()
    for day in (now.date() - timedelta(days=1), now.date()):
        for ln in sc.data()["lines"]:
            for direction in sc.DIRECTIONS:
                for rid in sc.runs_for(ln["slug"], direction, day):
                    r = sc.build_run(rid)
                    start = datetime.fromisoformat(r["departs_at"])
                    end = datetime.fromisoformat(r["arrives_at"]) + timedelta(minutes=STAGGER_MIN * 3)
                    if start <= now <= end or rid in _real:
                        if rid not in seen:
                            seen.add(rid)
                            out.append(bookings.run(rid) or r)
    return out


def _real_fresh(rid: str, now: datetime) -> dict | None:
    p = _real.get(rid)
    return p if p and now - datetime.fromisoformat(p["at"]) <= REAL_FRESH else None


def buses(now: datetime | None = None) -> list[dict]:
    """Toate autobuzele de pe hartă acum, cu stația următoare și când ajung acolo."""
    now = now or sc.now()
    out = []
    for r in active_runs(now):
        real = _real_fresh(r["id"], now)
        for k in range(r["buses"]):
            occ = bookings.bus_occupancy(r, k + 1)  # cât e de plin, pe hartă (culoarea și eticheta)
            if k == 0 and real:
                nxt = _next_stop_real(r, real)
                out.append({"run_id": r["id"], "line": r["line"], "color": r["color"], "direction": r["direction"],
                            "bus": 1, "lat": real["lat"], "lng": real["lng"], "heading": real.get("heading"),
                            "live": True, "seen_at": real["at"], "occupancy": occ, **nxt})
                continue
            pos = _on_route(r, now - timedelta(minutes=STAGGER_MIN * k))
            if not pos:
                continue
            s = r["stops"][pos["next"]]
            out.append({"run_id": r["id"], "line": r["line"], "color": r["color"], "direction": r["direction"],
                        "bus": k + 1, "lat": round(pos["lat"], 6), "lng": round(pos["lng"], 6), "heading": pos["heading"],
                        "live": False, "seen_at": None, "occupancy": occ, "next_stop": s["slug"], "next_stop_name": s["name"],
                        "next_at": (datetime.fromisoformat(s["at"]) + timedelta(minutes=STAGGER_MIN * k)).isoformat(timespec="minutes")})
    return out


def _next_stop_real(r: dict, p: dict) -> dict:
    """Stația spre care merge autobuzul real: prima de după cea mai apropiată deja trecută, după distanță."""
    here = (p["lat"], p["lng"])
    dists = [_km(here, (s["lat"], s["lng"])) for s in r["stops"]]
    i = min(range(len(dists)), key=dists.__getitem__)
    if i < len(dists) - 1 and dists[i] < 0.3:
        i += 1
    s = r["stops"][i]
    eta = datetime.fromisoformat(p["at"]) + timedelta(minutes=dists[i] / KMH * 60)
    return {"next_stop": s["slug"], "next_stop_name": s["name"], "next_at": eta.isoformat(timespec="minutes")}


def eta(run_id: str, stop_slug: str, now: datetime | None = None) -> dict | None:
    """Când ajunge la stația omului autobuzul cursei (cel mai apropiat de ea): ora și minutele rămase."""
    now = now or sc.now()
    r = bookings.run(run_id)
    if not r:
        return None
    st = next((s for s in r["stops"] if s["slug"] == stop_slug), None)
    if not st:
        return None
    at = datetime.fromisoformat(st["at"])
    real = _real_fresh(run_id, now)
    if real:
        km = _km((real["lat"], real["lng"]), (st["lat"], st["lng"]))
        at = max(now, now + timedelta(minutes=km / KMH * 60))
    return {"at": at.isoformat(timespec="minutes"), "minutes": max(0, round((at - now).total_seconds() / 60)), "live": bool(real)}


# ------------------------------------------------------------------ șoferul


def start(driver: dict, run_id: str) -> dict:
    r = bookings.run(run_id)
    if not r:
        raise bookings.BusError("Cursa nu există.")
    with _lock:
        _driving[driver["id"]] = run_id
    return r


def driving(driver: dict) -> str | None:
    return _driving.get(driver["id"])


def report(driver: dict, lat: float, lng: float, heading: float | None = None, speed: float | None = None) -> dict:
    rid = _driving.get(driver["id"])
    if not rid:
        raise bookings.BusError("Pornește întâi cursa.")
    if not (43.0 <= lat <= 45.5 and 27.0 <= lng <= 30.5):
        raise bookings.BusError("Poziția e în afara zonei litoralului.")
    p = {"lat": lat, "lng": lng, "heading": heading, "speed": speed, "at": sc.now().isoformat(timespec="seconds")}
    with _lock:
        _real[rid] = p
    return {"run_id": rid, **p}


def finish(driver: dict) -> None:
    with _lock:
        rid = _driving.pop(driver["id"], None)
        if rid:
            _real.pop(rid, None)
