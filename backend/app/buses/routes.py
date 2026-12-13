"""Owner: Robert. Rutele autobuzelor (/api/bus/…, /api/me/bus). Contract: docs/API_CONTRACT.md, „Drum: autobuze”.

Până le înregistrează Ayan în main.py (#276), routerul e inclus din routers/community.py (al meu).
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.buses import bookings, live, schedule as sc
from app.buses import store as bus_store
from app.core import auth
from app.core.errors import CoreError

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
        "line": line, "stop": stop, "direction": direction, "day": day.isoformat(), "sku": bus_store.sku_of(line),
        "prices": _prices(line, stop), "standing_ok": sc.standing_allowed(line, stop),
        "free_left": bookings.free_left(line, direction, day), "departures": out,
    }


def _prices(line: str, stop: str) -> dict:
    """Prețul final, cu comisioanele aplicației (din coșul comun); fără produs în catalog, prețul de bază."""
    from app.core import bus as core_bus

    try:
        table = core_bus.price_table(bus_store.sku_of(line)).get(stop, {})
    except CoreError:
        table = {}
    names = {"reserved": "seat", "free": "free", "standing": "standing"}
    return {k: table[names[k]]["price_total"] if names[k] in table else sc.price(line, stop, k) for k in sc.KINDS}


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
    """Biletele mele de autobuz: cele din coșul comun (cu QR-ul viu pe pagina biletului) și rezervările vechi."""
    out = [*_core_tickets(user), *bookings.mine(user["id"])]
    for b in out:
        if b["run_id"] and b["status"] == "paid":
            b["eta"] = live.eta(b["run_id"], b["stop"])
    return sorted(out, key=lambda b: (b["service_date"] or "", b["at"] or "99"))


def _core_tickets(user: dict) -> list[dict]:
    from app.core import bus as core_bus

    out = []
    for t in core_bus.tickets_of(user["id"]):
        line = t.get("line") or ""
        if not sc.line(line):
            continue
        dep = bus_store.departure_of(t)
        stop = sc.stop(line, t.get("stop") or "") or {}
        out.append({
            "code": t["code"], "source": "cart", "line": line, "line_name": sc.line(line)["name"],
            "direction": dep["run"]["direction"] if dep else None, "service_date": t.get("date"),
            "run_id": dep["run"]["id"] if dep else None, "stop": t.get("stop"), "stop_name": stop.get("name", t.get("stop")),
            "at": dep["at"] if dep else None, "kind": {"seat": "reserved"}.get(t.get("kind"), t.get("kind")),
            "bus": dep["bus"] if dep else None, "seat": int(t["seat"]) if str(t.get("seat") or "").isdigit() else None,
            "price": None, "status": "used" if t["status"] == "checked_in" else "paid", "used_at": t.get("checked_in_at"),
            "qr": None, "ticket_url": f"/bilet/{t['code']}",
        })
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
    occupancy = [{"bus": k, **bookings.bus_occupancy(r, k)} for k in range(1, r["buses"] + 1)] if r else []
    return {"run": r, "passengers": bookings.passengers(rid) if rid else [], "occupancy": occupancy}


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
    """Biletele din coșul comun (QR `VALURI…`, verificat ca la poartă, în nucleu) sau rezervările vechi (`WZB.`)."""
    token = body.token.strip()
    if token.upper().startswith("VALURI"):
        return _scan_core(token, live.driving(user), user["id"])
    return bookings.scan(token, live.driving(user), user)


def _scan_core(token: str, run_id: str | None, driver_id: int | None = None) -> dict:
    from app.core import bus as core_bus

    r = bookings.run(run_id) if run_id else None
    if not r:
        return {"ok": False, "reason": "Pornește întâi cursa."}
    parts = token.split(".")
    run_for_ticket = run_id
    try:
        t = core_bus.ticket(parts[1]) if len(parts) > 1 else None
    except CoreError:
        t = None
    if t and t.get("run_id") and bus_store.split_run(t["run_id"])[0] == run_id:
        run_for_ticket = t["run_id"]  # alt autobuz al aceleiași plecări: e tot cursa asta
    try:
        t = core_bus.board(token, run_for_ticket, r["service_date"], r["line"])
    except CoreError as e:
        return {"ok": False, "reason": str(e)}
    if not t.get("run_id"):  # nerezervat: notăm cursa și șoferul, ca schița și ocuparea să-l numere
        from app.core import docstore

        docstore.put(bookings.FREE_SCANS, t["code"], {"code": t["code"], "run_id": run_id, "used_by": driver_id,
                                                      "at": sc.now().isoformat(timespec="seconds")})
    dep = bus_store.departure_of(t)
    stop = (sc.stop(r["line"], t.get("stop") or "") or {}).get("name", t.get("stop"))
    who = t.get("holder_name") or "pasager"
    what = f"Autobuzul {dep['bus']}, locul {t['seat']}" if t.get("seat") else ("În picioare" if t.get("run_id") else "Scaun nerezervat")
    booking = {"code": t["code"], "kind": {"seat": "reserved"}.get(t.get("kind"), t.get("kind")),
               "bus": dep["bus"] if dep else None, "seat": int(t["seat"]) if str(t.get("seat") or "").isdigit() else None,
               "stop_name": stop, "first_name": who, "status": "used"}
    return {"ok": True, "reason": f"{what} · {who} · urcă la {stop}", "booking": booking}
