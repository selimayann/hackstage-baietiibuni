"""Owner: Ayan. Autobuzele, partea din nucleu (#276): produsul din coș, biletul cu cursă și loc, locurile ocupate
și ultima poziție a fiecărei curse.

Liniile, orarul, cursele, harta și „Modul șofer” sunt ale lui Robert (app/buses/**, routers/buses.py). De aici
folosește funcțiile de mai jos; tabelele `bus_positions` și `bus_seats` sunt în app/core/db.py.

Produsul vine din app/data/buses.json (al lui Robert), cheia `products`, cu `needs_selection: "bus"`. Prețul NU e
un SKU pe stație și fel de loc: un produs pe linie are tabelul `prices` (stația de urcare → felul locului → preț
de bază), iar pricing.unit_price ia prețul din el după `selection`. O stație fără `standing` în tabel nu vinde
locuri în picioare.

`selection` pentru un produs de autobuz (toate valorile sunt text):

    {"date": "2027-07-10", "stop": "mamaia", "kind": "free"}                                # orice cursă din zi
    {"date": "2027-07-10", "time": "01:30", "run": "<id>", "stop": "…", "kind": "standing"}  # în picioare, pe cursă
    {"date": "2027-07-10", "time": "01:30", "run": "<id>", "stop": "…", "kind": "seat", "seat": "12"}

Ce verifică nucleul: stația și felul locului au preț, locul numerotat există și nu e luat (nici plătit, nici ținut
în alt coș), locurile în picioare încap în `standing_max`. Restul regulilor (cursa există și e pe linia asta, ora
se potrivește, rezervarea cu o oră înainte) le pune Robert în `app/buses/store.py`:

    def check_availability(sku: str, qty: int, selection: dict) -> None   # ridică Invalid sau Conflict

Dacă funcția există, coșul o cheamă la adăugare, la schimbarea cantității și încă o dată la plată.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import delete, insert, select
from sqlalchemy.exc import IntegrityError

from app.core import db, pricing
from app.core.errors import Conflict, Invalid, NotFound
from app.core.store import store

KINDS = ("seat", "free", "standing")
DEFAULT_SEATS = 50
DEFAULT_STANDING = 15
_NO_KIND = {
    "seat": "Din stația asta nu se vând locuri rezervate.",
    "free": "Din stația asta nu se vând bilete fără loc rezervat.",
    "standing": "Din stația asta nu se vând locuri în picioare.",
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def is_bus(product: dict | None) -> bool:
    return bool(product) and product.get("needs_selection") == "bus"


def _product(sku: str) -> dict:
    p = store.products.get(sku)
    if not is_bus(p):
        raise NotFound("Produsul de autobuz nu există.")
    return p


# ------------------------------------------------ coș: ce s-a ales și dacă mai e loc


def validate_selection(product: dict, selection: dict | None) -> dict:
    """`selection` curățat, în forma din capul fișierului. Ridică Invalid cu un mesaj pe înțelesul omului."""
    sel = {k: str(v).strip() for k, v in (selection or {}).items() if v is not None}
    prices = product.get("prices") or {}
    stop, kind = sel.get("stop", ""), sel.get("kind", "")
    if stop not in prices:
        raise Invalid("Alege stația de urcare.")
    if kind not in KINDS:
        raise Invalid("Alege felul locului: scaun rezervat, scaun nerezervat sau în picioare.")
    if kind not in prices[stop]:
        raise Invalid(_NO_KIND[kind])
    try:
        out = {"date": date.fromisoformat(sel.get("date", "")).isoformat()}
    except ValueError:
        raise Invalid("Alege ziua (format AAAA-LL-ZZ).") from None
    if kind != "free":
        run = sel.get("run", "")
        if not run or len(run) > 60:
            raise Invalid("Alege cursa.")
        try:
            out["time"] = time.fromisoformat(sel.get("time", "")).strftime("%H:%M")
        except ValueError:
            raise Invalid("Alege ora plecării (HH:MM).") from None
        out["run"] = run
    out.update(stop=stop, kind=kind)
    if kind == "seat":
        seats, seat = int(product.get("seats") or DEFAULT_SEATS), sel.get("seat", "")
        if not seat.isdigit() or not 1 <= int(seat) <= seats:
            raise Invalid(f"Alege un loc între 1 și {seats}.")
        out["seat"] = str(int(seat))
    return out


def _held(run_id: str, skip_cart: str | None = None) -> tuple[set[str], int]:
    """Locurile numerotate și locurile în picioare ținute în coșurile a căror rezervare n-a expirat."""
    now, seats, standing = _now(), set(), 0
    with store.lock:
        for c in store.carts.values():
            if c["id"] == skip_cart or not c["hold_expires_at"] or c["hold_expires_at"] <= now:
                continue
            for it in c["items"]:
                sel = it.get("selection") or {}
                if sel.get("run") != run_id or not is_bus(store.products.get(it["sku"])):
                    continue
                if sel.get("kind") == "seat":
                    seats.add(sel["seat"])
                elif sel.get("kind") == "standing":
                    standing += it["qty"]
    return seats, standing


def _hook():
    """`check_availability` din app/buses/store.py (Robert), dacă există."""
    import importlib

    try:   # pachetul app.buses există deja (Robert), dar fără store.py: atunci nu avem ce chema
        buses = importlib.import_module("app.buses.store")
    except ModuleNotFoundError as exc:
        if exc.name in ("app.buses", "app.buses.store"):
            return None
        raise
    return getattr(buses, "check_availability", None)


def check(cart: dict, sku: str, extra: int, sel: dict, exclude_uid: str | None = None) -> None:
    """Pentru coș: ridică Invalid sau Conflict dacă `extra` unități în plus nu încap pe cursă.

    Se numără locurile plătite, cele ținute în alte coșuri și celelalte linii din coșul ăsta (fără `exclude_uid`)."""
    p = store.products[sku]
    others = [it for it in cart["items"] if it["sku"] == sku and it["uid"] != exclude_uid]
    mine = sum(it["qty"] for it in others if it.get("selection") == sel)
    if sel["kind"] == "seat":
        if mine + extra > 1:
            raise Invalid("Un loc numerotat e pentru o singură persoană. Alege câte un loc pentru fiecare.")
        held, _ = _held(sel["run"], skip_cart=cart.get("id"))
        if sel["seat"] in held or sel["seat"] in seats_paid(sel["run"]):
            raise Conflict(f"Locul {sel['seat']} e deja luat pe cursa asta. Alege alt loc.")
    elif sel["kind"] == "standing":
        most = int(p.get("standing_max") or DEFAULT_STANDING)
        _, held = _held(sel["run"], skip_cart=cart.get("id"))
        mine = sum(it["qty"] for it in others
                   if (it.get("selection") or {}).get("run") == sel["run"] and it["selection"].get("kind") == "standing")
        left = most - standing_paid(sel["run"]) - held
        if mine + extra > left:
            raise Conflict("Nu mai sunt locuri în picioare pe cursa asta." if left <= 0
                           else "Ai deja în coș toate locurile în picioare rămase pe cursa asta." if left <= mine
                           else "Mai e doar un loc în picioare pe cursa asta." if left == 1
                           else f"Mai sunt doar {left} locuri în picioare pe cursa asta.")
    hook = _hook()
    if hook:
        # #313 (Robert): regulile primesc și coșul (contul și ce mai e în el), dacă le cer, pentru limitele pe cont
        import inspect

        wants = inspect.signature(hook).parameters
        extra_kw = {k: v for k, v in (("cart", cart), ("exclude_uid", exclude_uid)) if k in wants}
        hook(sku, mine + extra, dict(sel), **extra_kw)


# ------------------------------------------------ locurile ocupate (tabelul bus_seats)


def seats_paid(run_id: str) -> set[str]:
    """Locurile numerotate deja luate pe cursă (rândurile din `bus_seats`)."""
    with store.engine.connect() as conn:
        return {r[0] for r in conn.execute(select(db.bus_seats.c.seat).where(db.bus_seats.c.run_id == run_id))}


def standing_paid(run_id: str) -> int:
    """Biletele „în picioare” plătite pe cursă (au cursă, dar nu au loc numerotat)."""
    with store.lock:
        return sum(1 for t in store.tickets.values()
                   if t.get("run_id") == run_id and not t.get("seat") and t["status"] != "cancelled")


def claim_seats(run_id: str, seats: list[str], ticket_codes: list[str] | None = None, user_id: int | None = None) -> None:
    """Ocupă locurile pe cursă, toate sau niciunul. Ridică Conflict dacă unul e deja luat (constrângerea unică
    pe cursă + loc din `bus_seats`). La plată o cheamă nucleul; Robert o poate chema pentru un loc dat pe loc de șofer."""
    claim([(run_id, seat, (ticket_codes or [None] * len(seats))[i]) for i, seat in enumerate(seats)], user_id)


def claim(rows: list[tuple[str, str, str | None]], user_id: int | None = None) -> None:
    """Ca `claim_seats`, pentru mai multe curse deodată: rânduri (cursă, loc, codul biletului)."""
    if not rows:
        return
    now = _now()
    values = [{"run_id": run, "seat": str(seat), "ticket_code": code, "user_id": user_id, "created_at": now}
              for run, seat, code in rows]
    try:
        with store.engine.begin() as conn:
            conn.execute(insert(db.bus_seats), values)
    except IntegrityError:
        taken = next((str(seat) for run, seat, _ in rows if str(seat) in seats_paid(run)), None)
        raise Conflict(f"Locul {taken} tocmai a fost luat de altcineva. Alege alt loc." if taken
                       else "Un loc tocmai a fost luat de altcineva. Alege alt loc.") from None


def release_seats(run_id: str, seats: list[str]) -> int:
    """Eliberează locuri de pe o cursă. Întoarce câte erau ocupate."""
    if not seats:
        return 0
    with store.engine.begin() as conn:
        return conn.execute(delete(db.bus_seats).where(
            db.bus_seats.c.run_id == run_id, db.bus_seats.c.seat.in_([str(s) for s in seats]))).rowcount


def occupancy(run_id: str) -> dict:
    """Cât e ocupat pe o cursă: locurile numerotate plătite și cele ținute acum în coșuri (ambele sunt
    de arătat ca ocupate pe planul autobuzului), plus locurile în picioare."""
    held_seats, held_standing = _held(run_id)
    paid = seats_paid(run_id)
    key = lambda s: (len(s), s)  # noqa: E731 — „2” înaintea lui „10”
    return {
        "run_id": run_id,
        "seats_taken": sorted(paid, key=key),
        "seats_held": sorted(held_seats - paid, key=key),
        "standing": standing_paid(run_id),
        "standing_held": held_standing,
    }


def free_tickets(day: str, sku: str | None = None) -> int:
    """Câte bilete fără loc rezervat sunt valabile în ziua aceea (pe toate liniile sau doar pe produsul `sku`)."""
    with store.lock:
        return sum(1 for t in store.tickets.values()
                   if is_bus(store.products.get(t["sku"])) and not t.get("run_id") and t["status"] == "valid"
                   and t["valid_on"] == day and (sku is None or t["sku"] == sku))


# ------------------------------------------------ prețuri și bilete


def price_table(sku: str) -> dict:
    """Prețurile unui produs de autobuz, cu tot cu comisioane: {stație: {fel: {base_price, fees, price_total}}}."""
    p, out = _product(sku), {}
    for stop, kinds in p["prices"].items():
        out[stop] = {}
        for kind in kinds:
            base, fees = pricing.unit_price(p, store.fee_policy, {"stop": stop, "kind": kind})
            out[stop][kind] = {"base_price": base, "fees": fees,
                               "price_total": pricing.r2(base + sum(f["amount"] for f in fees))}
    return out


def ticket(code: str) -> dict:
    """Biletul de autobuz, cu tot ce s-a ales la cumpărare. NotFound dacă nu există, Invalid dacă nu e de autobuz."""
    from app.core import services  # import local: services importă și el modulul ăsta

    info = services.ticket_purchase(code)
    p = info["product"]
    if not is_bus(p):
        raise Invalid("Biletul nu e de autobuz.")
    with store.lock:
        t = dict(store.tickets[info["code"]])
    sel = info["selection"] or {}
    return {
        "code": t["code"], "status": t["status"], "checked_in_at": t["checked_in_at"], "holder_name": t["holder_name"],
        "sku": p["sku"], "product_name": p["name"], "line": p.get("line"),
        "run_id": t.get("run_id"), "seat": t.get("seat"), "kind": sel.get("kind"), "stop": sel.get("stop"),
        "date": sel.get("date"), "time": sel.get("time"), "valid_on": t["valid_on"],
        "owner_id": info["owner_id"], "assigned_to": t.get("assigned_to"),
    }


def tickets_of(user_id: int) -> list[dict]:
    """Biletele de autobuz ale unui cont (cumpărate de el sau primite de la părinte), fără cele anulate."""
    with store.lock:
        codes = [t["code"] for t in store.tickets.values()
                 if is_bus(store.products.get(t["sku"])) and t["status"] != "cancelled"
                 and (t.get("assigned_to") == user_id or (store.orders.get(t["order"]) or {}).get("user_id") == user_id)]
    return sorted((ticket(c) for c in codes), key=lambda t: (t["date"] or "", t["time"] or ""))


def board(qr_payload: str, run_id: str, day: str, line: str | None = None) -> dict:
    """Urcarea în autobuz, pentru scanerul șoferului: verifică QR-ul exact ca poarta (cel viu, semnat de telefon,
    sau cel fix pentru un bilet neactivat) și, dacă biletul e bun pentru cursa asta, îl marchează folosit.

    - biletul cu cursă (scaun rezervat sau în picioare) urcă doar pe cursa lui;
    - biletul fără loc rezervat urcă pe orice cursă din ziua lui (`day`, AAAA-LL-ZZ) și, dacă dai `line`, doar pe linia lui.

    Cine are voie să scaneze verifică apelantul (`auth.require_role("driver")`). Întoarce biletul, ca `ticket()`.
    Ridică Invalid (QR greșit sau copiat, alt fel de bilet), Conflict (altă cursă, altă zi, deja folosit), NotFound."""
    from app.core import services

    code = services.scanned_code(qr_payload, f"autobuz, cursa {run_id}")
    info = ticket(code)
    if info["run_id"]:
        if info["run_id"] != run_id:
            raise Conflict(f"Biletul e pentru altă cursă: {info['date']}, ora {info['time']}.")
    elif info["date"] != day:
        raise Conflict(f"Biletul e valabil pe {info['date']}, nu azi.")
    elif line and info["line"] and info["line"] != line:
        raise Conflict("Biletul e pentru altă linie.")
    services.checkin_ticket(code)
    return ticket(code)


# ------------------------------------------------ pozițiile autobuzelor (tabelul bus_positions)


def _position_out(row) -> dict:
    return {"run_id": row["run_id"], "lat": row["lat"], "lng": row["lng"], "heading": row["heading"],
            "speed": row["speed"], "at": db.utc(row["at"]).isoformat(timespec="seconds")}


def set_position(run_id: str, lat: float, lng: float, heading: float | None = None, speed: float | None = None) -> dict:
    """Scrie ultima poziție a cursei (o înlocuiește pe cea veche). `heading` în grade (0 = nord), `speed` în km/h."""
    if not run_id or len(run_id) > 60:
        raise Invalid("Cursa nu e validă.")
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise Invalid("Coordonatele nu sunt valide.")
    row = {"run_id": run_id, "lat": float(lat), "lng": float(lng), "at": _now(),
           "heading": None if heading is None else float(heading) % 360,
           "speed": None if speed is None else max(0.0, float(speed))}
    with store.engine.begin() as conn:
        db.upsert(conn, db.bus_positions, [row])
    return _position_out(row)


def position(run_id: str) -> dict | None:
    with store.engine.connect() as conn:
        row = conn.execute(select(db.bus_positions).where(db.bus_positions.c.run_id == run_id)).mappings().first()
    return _position_out(row) if row else None


def positions(max_age_seconds: int | None = None) -> list[dict]:
    """Ultima poziție a fiecărei curse. Cu `max_age_seconds`, doar cele trimise în ultimele atâtea secunde."""
    query = select(db.bus_positions)
    if max_age_seconds is not None:
        query = query.where(db.bus_positions.c.at >= _now() - timedelta(seconds=max_age_seconds))
    with store.engine.connect() as conn:
        return [_position_out(r) for r in conn.execute(query.order_by(db.bus_positions.c.run_id)).mappings()]


def clear_position(run_id: str) -> None:
    """Cursa s-a terminat: autobuzul dispare de pe hartă."""
    with store.engine.begin() as conn:
        conn.execute(delete(db.bus_positions).where(db.bus_positions.c.run_id == run_id))
