"""Owner: Robert. Regulile autobuzelor pentru coșul comun (nucleul lui Ayan, app/core/bus.py, #276).

Coșul cheamă `check_availability(sku, qty, selection)` la adăugare, la schimbarea cantității și la plată.
Nucleul verifică singur prețul stației, locul numerotat (liber, ne-ținut în alt coș) și `standing_max`; aici:
cursa există și e a liniei produsului, ora din `selection` e ora cursei în stația aceea, rezervarea (scaun sau
în picioare) se închide cu o oră înainte, în picioare doar din stațiile apropiate, ziua e în fereastra de vânzare,
iar biletele nerezervate nu trec de scaunele nerezervate ale zilei.

Autobuzele unei plecări: în nucleu, fiecare autobuz e o cursă separată (`claim_seats` ține un loc pe `run_id`).
Autobuzul 1 are id-ul plecării, autobuzele în plus au `<plecare>~<n>` (de exemplu `nord-to-2027-07-16-1700~2`).
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

from app.buses import schedule as sc
from app.core.errors import Conflict, Invalid

LAST_DAY = date(2027, 9, 30)


def bus_run(departure_id: str, bus: int) -> str:
    """Id-ul cursei unui autobuz din plecare, cum îl ține nucleul."""
    return departure_id if bus <= 1 else f"{departure_id}~{bus}"


def split_run(run_id: str) -> tuple[str, int]:
    """(id-ul plecării, numărul autobuzului)."""
    base, _, n = (run_id or "").partition("~")
    return base, int(n) if n.isdigit() else 1


def line_of(sku: str) -> str | None:
    from app.core.store import store

    return (store.products.get(sku) or {}).get("line")


def sku_of(line_slug: str) -> str:
    return f"bus-{line_slug}"


def _limits(sku: str, qty: int, selection: dict, cart: dict, exclude_uid: str | None) -> None:
    """#313: aceleași limite pe cont ca la rezervarea veche: cel mult 6 locuri pe aceeași plecare (sau 6 bilete
    nerezervate pe linie și zi) și 20 de bilete de autobuz pe zi. Se numără biletele plătite ale contului,
    rezervările lui vechi și liniile de autobuz din coș; la un coș fără cont, doar coșul."""
    from app.buses import bookings
    from app.core import bus as core_bus
    from app.core.store import store as core_store

    mine_sel = dict(selection)
    day = selection.get("date")
    base = split_run(selection.get("run") or "")[0] if selection.get("run") else None
    same = (lambda s: s.get("kind") == "free" and s.get("date") == day) if not base else \
        (lambda s: split_run(s.get("run") or "")[0] == base)
    # liniile de autobuz din coș, fără linia schimbată acum și fără cele identice (sunt deja în `qty`)
    lines = [it for it in cart.get("items", []) if it["uid"] != exclude_uid
             and core_bus.is_bus(core_store.products.get(it["sku"])) and (it.get("selection") or {}) != mine_sel]
    in_cart_same = sum(it["qty"] for it in lines if it["sku"] == sku and same(it.get("selection") or {}))
    in_cart_day = sum(it["qty"] for it in lines if (it.get("selection") or {}).get("date") == day)
    paid_same = paid_day = 0
    user_id = cart.get("user_id")
    if user_id:
        for t in core_bus.tickets_of(user_id):
            if t["status"] == "cancelled":
                continue
            paid_day += t.get("date") == day
            paid_same += t["sku"] == sku and same({"kind": t.get("kind"), "date": t.get("date"), "run": t.get("run_id")})
        for b in bookings._active(user_id=user_id, service_date=day):
            paid_day += 1
            paid_same += (b["run_id"] or "") == base if base else (b["kind"] == "free" and b["line"] == line_of(sku))
    if paid_same + in_cart_same + qty > bookings.MAX_PER_RUN:
        what = "locuri pe plecarea asta" if base else "bilete nerezervate pe linia asta, în ziua asta"
        raise Conflict(f"Poți lua cel mult {bookings.MAX_PER_RUN} {what}.")
    if paid_day + in_cart_day + qty > bookings.MAX_PER_DAY:
        raise Conflict(f"Poți avea cel mult {bookings.MAX_PER_DAY} bilete de autobuz într-o zi.")


def check_availability(sku: str, qty: int, selection: dict, cart: dict | None = None, exclude_uid: str | None = None) -> None:
    from app.buses import bookings

    # doar produsele liniilor mele (buses.json); altele (de exemplu cele din testele nucleului) au regulile lor
    if sku not in {p["sku"] for p in sc.data().get("products", [])}:
        return
    line = line_of(sku)
    kind, stop = selection.get("kind"), selection.get("stop")
    if not line or not sc.line(line):
        raise Invalid("Produsul nu e o linie de autobuz.")
    if not sc.stop(line, stop or ""):
        raise Invalid("Stația nu e pe linia asta.")
    try:
        day = date.fromisoformat(selection.get("date") or "")
    except ValueError:
        raise Invalid("Alege ziua (format AAAA-LL-ZZ).") from None
    now = sc.now()
    if day < (now - timedelta(hours=6)).date() or day > LAST_DAY:
        raise Invalid("Se poate rezerva doar de azi până la sfârșitul sezonului.")

    if cart is not None:
        _limits(sku, qty, selection, cart, exclude_uid)

    if kind == "free":
        bus_cfg = sc.data()["bus"]
        unreserved = bus_cfg["seats"] - bus_cfg["reserved_seats"]
        from app.core import bus as core_bus

        cap = sum(bookings.run(rid)["buses"] * unreserved for direction in sc.DIRECTIONS for rid in sc.runs_for(line, direction, day))
        if core_bus.free_tickets(day.isoformat(), sku) + qty > cap:
            raise Conflict("Nu mai sunt bilete nerezervate pe ziua asta.")
        return

    base, n = split_run(selection.get("run") or "")
    r = bookings.run(base)
    if not r or r["line"] != line or r["service_date"] != day.isoformat():
        raise Invalid("Cursa nu există pe linia și în ziua asta.")
    if not 1 <= n <= r["buses"]:
        raise Invalid("Autobuzul ăsta nu face cursa.")
    at = sc.stop_time(r, stop)
    if at is None or at.strftime("%H:%M") != selection.get("time"):
        raise Invalid("Ora nu e a cursei în stația asta.")
    if at - now < timedelta(minutes=sc.data()["reserve_until_minutes"]):
        raise Conflict("Locurile pe cursa asta se rezervă până cu o oră înainte de plecare. Ia un bilet nerezervat.")
    if kind == "standing" and not sc.standing_allowed(line, stop):
        raise Invalid("În picioare se merge doar din stațiile la cel mult 30 de minute de festival.")
    # rezervările vechi (docstore) ocupă și ele locuri: nucleul nu le vede, deci le verificăm aici
    legacy = [b for b in bookings._active(run_id=base)]
    if kind == "seat":
        seat = int(selection.get("seat") or 0)
        if any(b["kind"] == "reserved" and (b.get("bus") or 1) == n and b.get("seat") == seat for b in legacy):
            raise Conflict(f"Locul {seat} e deja luat pe cursa asta. Alege alt loc.")
    if kind == "standing":
        if bookings.seats_left(r)["standing"] < qty:
            raise Conflict("Nu mai sunt locuri în picioare pe cursa asta.")
    bookings._maybe_supplement(r)  # cursa se umple: încă un autobuz, înainte să rămână lumea fără loc


def departure_of(ticket: dict) -> dict | None:
    """Plecarea unui bilet din nucleu (după `run_id`), cu ora la stație; None la nerezervat."""
    from app.buses import bookings

    if not ticket.get("run_id"):
        return None
    base, n = split_run(ticket["run_id"])
    r = bookings.run(base)
    if not r:
        return None
    at = sc.stop_time(r, ticket.get("stop") or "")
    return {"run": r, "bus": n, "at": at.isoformat(timespec="minutes") if isinstance(at, datetime) else None}
