"""Owner: Robert. Rezervările de autobuz: scaun rezervat (numerotat, dublu), scaun nerezervat (orice cursă a
liniei în ziua aceea), în picioare (jumătate, doar din stațiile apropiate), cu QR verificat de șofer.

Până când Ayan le mută în coș, bilete și tabelele lui (#276), rezervările stau în docstore (`bus.bookings`),
iar plata e simulată aici. Un singur proces de server: blocajul `_lock` ține un loc la un singur om.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import threading
from datetime import date, datetime, timedelta

from app.core import docstore
from app.buses import schedule as sc

COL = "bus.bookings"
FREE_SCANS = "bus.free_scans"  # biletele nerezervate din coș, scanate: pe ce cursă și de ce șofer (nucleul nu ține cursa)
EXTRA = "bus.extra"   # autobuzele puse în plus pe o cursă, după rezervări
MAX_PER_RUN = 6       # câte locuri ia un cont pe aceeași cursă (și câte bilete nerezervate pe linie, sens și zi)
MAX_PER_DAY = 20      # câte bilete de autobuz are un cont într-o zi, pe toate cursele (plata e simulată)
LAST_DAY = date(2027, 9, 30)
_lock = threading.Lock()


class BusError(ValueError):
    """Mesajul e pentru om."""


# ------------------------------------------------------------------ QR


def _secret() -> bytes:
    return os.environ.get("TICKET_SECRET", "dev-secret-schimba-ma").encode()


def qr_token(code: str) -> str:
    sig = hmac.new(_secret(), f"bus:{code}".encode(), hashlib.sha256).hexdigest()[:16]
    return f"WZB.{code}.{sig}"


def code_from(token: str) -> str | None:
    try:
        prefix, code, sig = (token or "").strip().split(".")
    except ValueError:
        return None
    if prefix != "WZB" or not hmac.compare_digest(qr_token(code).split(".")[2], sig):
        return None
    return code


# ------------------------------------------------------------------ locuri


def _active(**filters) -> list[dict]:
    return [b for b in docstore.find(COL, **filters) if b["status"] in ("paid", "used")]


def extra_buses(run_id: str) -> int:
    return int((docstore.get(EXTRA, run_id) or {}).get("extra", 0))


def run(run_id: str) -> dict | None:
    return sc.build_run(run_id, extra_buses(run_id))


def _core_occupancy(r: dict, held: bool = True) -> tuple[set[tuple[int, int]], int]:
    """Locurile ocupate în nucleu, pe autobuze: biletele plătite și (cu `held`) cele ținute acum în coșuri."""
    from app.buses.store import bus_run
    from app.core import bus as core_bus

    seats: set[tuple[int, int]] = set()
    standing = 0
    for k in range(1, r["buses"] + 1):
        occ = core_bus.occupancy(bus_run(r["id"], k))
        seats |= {(k, int(s)) for s in [*occ["seats_taken"], *(occ["seats_held"] if held else [])] if str(s).isdigit()}
        standing += occ["standing"] + (occ["standing_held"] if held else 0)
    return seats, standing


def seats_left(r: dict, held: bool = True) -> dict:
    """Ce a mai rămas pe o cursă: scaune rezervate, locuri în picioare și scaunele rezervate ocupate.
    Numără și rezervările vechi (docstore), și biletele din coșul comun (nucleul lui Ayan)."""
    bus = sc.data()["bus"]
    taken = _active(run_id=r["id"])
    seats = {(b["bus"], b["seat"]) for b in taken if b["kind"] == "reserved"}
    standing = len([b for b in taken if b["kind"] == "standing"])
    core_seats, core_standing = _core_occupancy(r, held)
    seats |= core_seats
    standing += core_standing
    return {
        "reserved": max(0, r["buses"] * bus["reserved_seats"] - len(seats)),
        "standing": max(0, r["buses"] * bus["standing"] - standing),
        "taken": sorted([b, s] for b, s in seats),
    }


def free_left(line_slug: str, direction: str, day: date) -> int:
    """Scaunele nerezervate ale zilei (15 pe autobuz, pe toate cursele), minus biletele nerezervate vândute."""
    bus = sc.data()["bus"]
    unreserved = bus["seats"] - bus["reserved_seats"]
    total = sum(run(rid)["buses"] * unreserved for rid in sc.runs_for(line_slug, direction, day))
    sold = len(_active(line=line_slug, direction=direction, service_date=day.isoformat(), kind="free"))
    from app.core import bus as core_bus

    sold += core_bus.free_tickets(day.isoformat(), f"bus-{line_slug}")  # bilete din coș, pe orice sens al zilei
    return max(0, total - sold)


def carpool_seats_leaving(start: datetime, end: datetime) -> int:
    """Câte locuri în mașini pleacă din festival în fereastra asta (carpooling-ul lui Ayan, #276)."""
    try:
        from app.core import carpool

        return int(carpool.seats_leaving(start, end))
    except Exception:  # carpooling-ul e un bonus: fără el, suplimentarea ține cont doar de rezervări
        return 0


def _maybe_supplement(r: dict) -> None:
    """Rezervările au umplut 80% din locurile cu loc la cursa asta: mai punem un autobuz (până la max_buses).
    La întoarcerea din festival, locurile din mașinile care pleacă în același timp scad din cerere."""
    bus = sc.data()["bus"]
    cap = r["buses"] * (bus["reserved_seats"] + bus["standing"])
    left = seats_left(r, held=False)  # doar locurile plătite: coșurile neplătite nu cer autobuze în plus
    taken = cap - left["reserved"] - left["standing"]
    if r["direction"] == "back":
        at = datetime.fromisoformat(r["departs_at"])
        taken = max(0, taken - carpool_seats_leaving(at - timedelta(minutes=15), at + timedelta(minutes=15)))
    if taken >= 0.8 * cap and r["buses"] < sc.data()["max_buses"]:
        docstore.put(EXTRA, r["id"], {"extra": extra_buses(r["id"]) + 1, "at": sc.now().isoformat()})


# ------------------------------------------------------------------ rezervare


def _check_day(day: date) -> None:
    if day < sc.now().date() - timedelta(days=1) or day > LAST_DAY:
        raise BusError("Se poate rezerva doar de azi până la sfârșitul sezonului.")


def book(user: dict, *, line_slug: str, direction: str, stop_slug: str, kind: str, day: date | None = None,
         run_id: str | None = None, bus: int | None = None, seat: int | None = None) -> dict:
    """Rezervă și plătește (simulat) un loc. Întoarce rezervarea, cu QR-ul."""
    if kind not in sc.KINDS:
        raise BusError("Alege scaun rezervat, scaun nerezervat sau în picioare.")
    if not sc.stop(line_slug, stop_slug) or direction not in sc.DIRECTIONS:
        raise BusError("Stația nu e pe linia asta.")
    now = sc.now()
    r = None
    if kind == "free":
        if not day:
            raise BusError("Alege ziua.")
    else:
        r = run(run_id or "")
        if not r or r["line"] != line_slug or r["direction"] != direction:
            raise BusError("Cursa nu există.")
        day = date.fromisoformat(r["service_date"])
        at = sc.stop_time(r, stop_slug)
        if at - now < timedelta(minutes=sc.data()["reserve_until_minutes"]):
            raise BusError("Locurile pe cursa asta se rezervă până cu o oră înainte de plecare. Ia un bilet nerezervat.")
        if kind == "standing" and not sc.standing_allowed(line_slug, stop_slug):
            raise BusError("În picioare se merge doar din stațiile la cel mult 30 de minute de festival.")
    _check_day(day)

    from app.core.store import store as core_store

    # același blocaj ca la coșul comun (services.add_item ține store.lock cât verifică și ține locul): rezervarea
    # veche și cea prin coș nu se pot suprapune pe același loc. Ordinea e mereu store.lock, apoi _lock.
    with core_store.lock, _lock:
        today = [b for b in _active(user_id=user["id"], service_date=day.isoformat())]
        if len(today) >= MAX_PER_DAY:
            raise BusError(f"Ai deja {MAX_PER_DAY} bilete de autobuz în ziua asta.")
        if r:
            mine = [b for b in _active(run_id=r["id"]) if b["user_id"] == user["id"]]
            if len(mine) >= MAX_PER_RUN:
                raise BusError(f"Ai deja {MAX_PER_RUN} locuri pe cursa asta.")
            left = seats_left(r)
            if kind == "standing" and left["standing"] <= 0:
                raise BusError("Nu mai sunt locuri în picioare pe cursa asta.")
            if kind == "reserved":
                taken = {tuple(x) for x in left["taken"]}
                per_bus = sc.data()["bus"]["reserved_seats"]
                if seat is None:  # primul loc liber
                    free = [(b, s) for b in range(1, r["buses"] + 1) for s in range(1, per_bus + 1) if (b, s) not in taken]
                    if not free:
                        raise BusError("Nu mai sunt scaune rezervabile pe cursa asta. Încearcă nerezervat sau în picioare.")
                    bus, seat = free[0]
                bus = bus or 1
                if not (1 <= bus <= r["buses"] and 1 <= seat <= per_bus):
                    raise BusError("Locul ăsta nu se poate rezerva.")
                if (bus, seat) in taken:
                    raise BusError(f"Locul {seat} din autobuzul {bus} tocmai a fost luat. Alege altul.")
        else:
            mine = [b for b in today if b["kind"] == "free" and b["line"] == line_slug and b["direction"] == direction]
            if len(mine) >= MAX_PER_RUN:
                raise BusError(f"Ai deja {MAX_PER_RUN} bilete nerezervate pe linia asta, în ziua asta.")
            if free_left(line_slug, direction, day) <= 0:
                raise BusError("Nu mai sunt bilete nerezervate pe ziua asta.")

        code = secrets.token_hex(4).upper()
        st = sc.stop(line_slug, stop_slug)
        b = {
            "code": code, "user_id": user["id"], "first_name": user.get("first_name"),
            "line": line_slug, "line_name": sc.line(line_slug)["name"], "direction": direction,
            "service_date": day.isoformat(), "run_id": r["id"] if r else None, "stop": stop_slug, "stop_name": st["name"],
            "at": sc.stop_time(r, stop_slug).isoformat(timespec="minutes") if r else None,
            "kind": kind, "bus": bus if kind == "reserved" else None, "seat": seat if kind == "reserved" else None,
            "price": sc.price(line_slug, stop_slug, kind), "status": "paid", "paid": "simulat",
            "created_at": now.isoformat(timespec="seconds"), "used_at": None,
        }
        docstore.put(COL, code, b)
        if r:
            _maybe_supplement(r)
    return view(b)


def view(b: dict) -> dict:
    out = {**b, "qr": qr_token(b["code"])}
    if b["run_id"]:
        r = run(b["run_id"])
        out["departs_at"] = r["departs_at"] if r else None
    return out


def mine(user_id: int) -> list[dict]:
    items = [view(b) for b in docstore.find(COL, user_id=user_id) if b["status"] != "cancelled"]
    return sorted(items, key=lambda b: (b["service_date"], b["at"] or "99"))


def cancel(user: dict, code: str) -> dict:
    b = docstore.get(COL, code)
    if not b or b["user_id"] != user["id"] or b["status"] == "cancelled":
        raise BusError("Rezervarea nu există.")
    if b["status"] == "used":
        raise BusError("Ai urcat deja cu biletul ăsta.")
    if b["at"] and datetime.fromisoformat(b["at"]) - sc.now() < timedelta(minutes=sc.data()["cancel_free_minutes"]):
        raise BusError("Rezervarea se anulează gratuit cu cel puțin 2 ore înainte de plecare.")
    b = {**b, "status": "cancelled", "cancelled_at": sc.now().isoformat(timespec="seconds")}
    docstore.put(COL, b["code"], b)
    return view(b)


# ------------------------------------------------------------------ șoferul


def scan(token: str, run_id: str | None, driver: dict) -> dict:
    """Șoferul scanează QR-ul la urcare. `run_id` = cursa pe care o face (biletul nerezervat merge pe orice cursă
    a liniei, în ziua și în sensul lui). Un bilet se folosește o singură dată."""
    code = code_from(token)
    if not code:
        return {"ok": False, "reason": "Cod invalid: nu e un bilet de autobuz WAVEZ."}
    with _lock:
        b = docstore.get(COL, code)
        if not b or b["status"] == "cancelled":
            return {"ok": False, "reason": "Rezervarea nu există sau a fost anulată."}
        if b["status"] == "used":
            return {"ok": False, "reason": f"Bilet deja folosit, la {b['used_at'][11:16]}.", "booking": view(b)}
        r = run(run_id) if run_id else None
        if r:
            same_line = b["line"] == r["line"] and b["direction"] == r["direction"] and b["service_date"] == r["service_date"]
            if not same_line or (b["run_id"] and b["run_id"] != r["id"]):
                when = f"cursa de la {b['at'][11:16]}" if b["at"] else f"{b['line_name']}, {b['service_date']}"
                return {"ok": False, "reason": f"Biletul e pentru {when}, nu pentru cursa asta.", "booking": view(b)}
        b = {**b, "status": "used", "used_at": sc.now().isoformat(timespec="seconds"), "used_by": driver["id"], "used_run": run_id}
        docstore.put(COL, code, b)
    what = {"reserved": f"Autobuzul {b['bus']}, locul {b['seat']}", "standing": "În picioare", "free": "Scaun nerezervat"}[b["kind"]]
    return {"ok": True, "reason": f"{what} · {b['first_name'] or 'pasager'} · urcă la {b['stop_name']}", "booking": view(b)}


def bus_occupancy(r: dict, bus: int) -> dict:
    """Cât e de plin un autobuz al plecării: scaune rezervate și locuri în picioare (vândute), plus câți au urcat
    cu bilet nerezervat (scanați de șofer pe cursa asta). `level`: liber, se-umple, aproape-plin, plin."""
    from app.buses.store import bus_run
    from app.core import bus as core_bus

    cfg = sc.data()["bus"]
    legacy = _active(run_id=r["id"])
    occ = core_bus.occupancy(bus_run(r["id"], bus))
    reserved = len(occ["seats_taken"]) + len([b for b in legacy if b["kind"] == "reserved" and (b.get("bus") or 1) == bus])
    standing = occ["standing"] + (len([b for b in legacy if b["kind"] == "standing"]) if bus == 1 else 0)
    free_on = (len([b for b in docstore.find(COL, kind="free", used_run=r["id"]) if b["status"] == "used"])
               + len(docstore.find(FREE_SCANS, run_id=r["id"]))) if bus == 1 else 0
    unreserved = cfg["seats"] - cfg["reserved_seats"]
    cap = cfg["reserved_seats"] + cfg["standing"]
    share = (reserved + standing) / cap if cap else 0
    level = "plin" if share >= 0.95 else "aproape-plin" if share >= 0.75 else "se-umple" if share >= 0.4 else "liber"
    return {"reserved": reserved, "reserved_total": cfg["reserved_seats"], "standing": standing,
            "standing_total": cfg["standing"], "free_on_board": free_on, "free_total": unreserved,
            "share": round(share, 2), "level": level}


def passengers(run_id: str) -> list[dict]:
    """Pasagerii cu loc pe plecare: rezervările vechi și biletele din coșul comun (pe toate autobuzele ei)."""
    from app.buses.store import departure_of
    from app.core import bus as core_bus
    from app.core.store import store as core_store

    out = [view(b) for b in _active(run_id=run_id)]
    with core_store.lock:
        codes = [t["code"] for t in core_store.tickets.values()
                 if (t.get("run_id") or "").split("~")[0] == run_id and t["status"] != "cancelled"]
    for code in codes:
        t = core_bus.ticket(code)
        dep = departure_of(t) or {}
        r = dep.get("run")
        st = sc.stop(r["line"], t.get("stop") or "") if r else None
        out.append({"code": code, "source": "cart", "kind": "reserved" if t.get("seat") else "standing",
                    "bus": dep.get("bus"), "seat": int(t["seat"]) if str(t.get("seat") or "").isdigit() else None,
                    "stop_name": (st or {}).get("name", t.get("stop")), "at": dep.get("at"),
                    "first_name": t.get("holder_name"), "status": "used" if t["status"] == "checked_in" else "paid"})
    return sorted(out, key=lambda p: (p.get("bus") or 1, p.get("seat") or 99))
