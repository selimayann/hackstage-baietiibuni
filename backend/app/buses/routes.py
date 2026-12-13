"""Owner: Robert. Rutele autobuzelor (/api/bus/…, /api/me/bus). Contract: docs/API_CONTRACT.md, „Drum: autobuze”.

Până le înregistrează Ayan în main.py (#276), routerul e inclus din routers/community.py (al meu).
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.buses import bookings, live, schedule as sc
from app.core import auth

router = APIRouter(tags=["buses"])


def _driver(user: dict = Depends(auth.require_user)) -> dict:
    # rolul `driver` vine de la Ayan (#276); până atunci, organizatorul poate face și „Modul șofer”
    if user.get("role") not in ("driver", "organizer"):
        raise HTTPException(403, "Doar șoferii (și organizatorul) folosesc modul șofer.")
    return user


def _bad(e: bookings.BusError):
    raise HTTPException(400, str(e)) from e


@router.get("/bus/lines")
def lines() -> dict:
    d = sc.data()
    return {
        "festival": d["festival"], "bus": d["bus"],
        "reserve_until_minutes": d["reserve_until_minutes"], "cancel_free_minutes": d["cancel_free_minutes"],
        "lines": [{
            "slug": ln["slug"], "name": ln["name"], "color": ln["color"],
            "stops": [{**s, "prices": {k: sc.price(ln["slug"], s["slug"], k) for k in sc.KINDS},
                       "standing": sc.standing_allowed(ln["slug"], s["slug"])} for s in ln["stops"]],
        } for ln in d["lines"]],
    }


@router.get("/bus/departures")
def departures(line: str, stop: str, direction: str = Query("to", pattern="^(to|back)$"), day: date | None = None) -> dict:
    """Plecările unei zile, văzute din stația omului: ora la stație, câte autobuze și ce locuri au rămas."""
    if not sc.stop(line, stop):
        raise HTTPException(404, "Stația nu e pe linia asta.")
    now = sc.now()
    day = day or now.date()
    deadline = timedelta(minutes=sc.data()["reserve_until_minutes"])
    out = []
    for rid in sc.runs_for(line, direction, day):
        r = bookings.run(rid)
        at = sc.stop_time(r, stop)
        if at < now - timedelta(minutes=5):
            continue
        left = bookings.seats_left(r)
        out.append({
            "id": rid, "at": at.isoformat(timespec="minutes"), "departs_at": r["departs_at"], "arrives_at": r["arrives_at"],
            "buses": r["buses"], "planned_buses": r["planned_buses"],
            "reserved_left": left["reserved"], "standing_left": left["standing"] if sc.standing_allowed(line, stop) else 0,
            "bookable": at - now >= deadline,
        })
    return {
        "line": line, "stop": stop, "direction": direction, "day": day.isoformat(),
        "prices": {k: sc.price(line, stop, k) for k in sc.KINDS}, "standing_ok": sc.standing_allowed(line, stop),
        "free_left": bookings.free_left(line, direction, day), "departures": out,
    }


@router.get("/bus/runs/{run_id}")
def run_detail(run_id: str) -> dict:
    r = bookings.run(run_id)
    if not r:
        raise HTTPException(404, "Cursa nu există.")
    return {**r, **bookings.seats_left(r)}


@router.get("/bus/live")
def live_buses() -> dict:
    return {"at": sc.now().isoformat(timespec="seconds"), "buses": live.buses()}


class BookBody(BaseModel):
    line: str
    direction: str = Field(pattern="^(to|back)$")
    stop: str
    kind: str = Field(pattern="^(reserved|free|standing)$")
    run_id: str | None = None
    day: date | None = None
    bus: int | None = Field(default=None, ge=1, le=10)
    seat: int | None = Field(default=None, ge=1, le=60)


@router.post("/bus/book")
def book(body: BookBody, user: dict = Depends(auth.require_user)) -> dict:
    """Rezervă și plătește (simulat) un loc. Prețul: după stație; rezervat = dublu, în picioare = jumătate."""
    try:
        return bookings.book(user, line_slug=body.line, direction=body.direction, stop_slug=body.stop, kind=body.kind,
                             day=body.day, run_id=body.run_id, bus=body.bus, seat=body.seat)
    except bookings.BusError as e:
        _bad(e)


@router.get("/me/bus")
def my_bookings(user: dict = Depends(auth.require_user)) -> list[dict]:
    out = []
    for b in bookings.mine(user["id"]):
        if b["run_id"] and b["status"] == "paid":
            b["eta"] = live.eta(b["run_id"], b["stop"])
        out.append(b)
    return out


@router.delete("/me/bus/{code}")
def cancel(code: str, user: dict = Depends(auth.require_user)) -> dict:
    try:
        return bookings.cancel(user, code)
    except bookings.BusError as e:
        _bad(e)


# ------------------------------------------------------------------ modul șofer


class StartBody(BaseModel):
    run_id: str


class PositionBody(BaseModel):
    lat: float
    lng: float
    heading: float | None = None
    speed: float | None = None


class ScanBody(BaseModel):
    token: str = Field(max_length=200)


@router.get("/bus/driver")
def driver_state(user: dict = Depends(_driver)) -> dict:
    rid = live.driving(user)
    r = bookings.run(rid) if rid else None
    return {"run": r, "passengers": bookings.passengers(rid) if rid else []}


@router.post("/bus/driver/start")
def driver_start(body: StartBody, user: dict = Depends(_driver)) -> dict:
    try:
        return live.start(user, body.run_id)
    except bookings.BusError as e:
        _bad(e)


@router.post("/bus/driver/position")
def driver_position(body: PositionBody, user: dict = Depends(_driver)) -> dict:
    try:
        return live.report(user, body.lat, body.lng, body.heading, body.speed)
    except bookings.BusError as e:
        _bad(e)


@router.post("/bus/driver/finish")
def driver_finish(user: dict = Depends(_driver)) -> dict:
    live.finish(user)
    return {"ok": True}


@router.post("/bus/driver/scan")
def driver_scan(body: ScanBody, user: dict = Depends(_driver)) -> dict:
    return bookings.scan(body.token, live.driving(user), user)
