"""Owner: Onete. Date pentru hartă, locații, FAQ, regulament, camping. Folosite de routere și de asistent (Petru).
Semnăturile sunt fixate în docs/API_CONTRACT.md."""
from __future__ import annotations

import hashlib
import json
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

from app.core.errors import Conflict, Invalid, NotFound

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

CATEGORIES = (
    "toalete", "intrari", "medical", "water", "mancare", "cafea", "shopping",
    "nightlife", "entertainment", "activitati", "evenimente", "info",
)
SEASON_START, SEASON_END = date(2027, 7, 1), date(2027, 8, 31)
MAX_NIGHTS = 14
MAX_GUESTS = 12


@lru_cache
def _load(name: str):
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


# ---------------------------------------------------------------- hartă, locații, FAQ, regulament


def list_places(category: str | None = None) -> list[dict]:
    """Locurile de pe hartă. Standurile au și `now`: coada de acum, în cuvinte (`queue`) și ca nivel, ca asistentul să știe
    unde e liber. `GET /places` nu îl trimite, pentru că telefonul ține locurile minte; harta citește `GET /stands`."""
    from app.festival import stands  # importat aici: festivalul folosește la rândul lui locurile

    if category and category not in CATEGORIES:
        raise Invalid(f"Categoria nu există. Alege una dintre: {', '.join(CATEGORIES)}.")
    now = {s["slug"]: {"queue": stands.queue_ro(s), "level": s["level"], "simulated": True} for s in stands.list_stands()}
    return [p | ({"now": now[p["slug"]]} if p["slug"] in now else {}) for p in base_places() if not category or p["category"] == category]


def base_places() -> list[dict]:
    """Locurile din places.json, fără coada de acum. Simulatorul o folosește pe asta, altfel s-ar aștepta pe sine."""
    return [_with_products(p) for p in _load("places.json")]


def list_products() -> list[dict]:
    """Ce se poate cumpăra la standuri: slug, name, aliases, stands, plus `adults_only` și `cold` unde e cazul."""
    return _load("products.json")["products"]


def stand_popularity(slug: str) -> float:
    return _load("products.json")["popular"].get(slug, 1.0)


def stand_source(slug: str) -> str:
    """De unde știm coada: `orders`, `payments` sau `none` (fără nicio sursă, ori standul a cerut să n-o arătăm)."""
    queue = _load("products.json")["queue"]
    return "none" if slug in queue["none"] or slug in queue["refused"] else "payments" if slug in queue["payments"] else "orders"


@lru_cache
def _sold_at() -> dict[str, list[str]]:
    sold: dict[str, list[str]] = {}
    for p in list_products():
        for slug in p["stands"]:
            sold.setdefault(slug, []).append(p["name"])
    return sold


def _with_products(place: dict) -> dict:
    """Standurile fără descriere spun ce vând, ca să le găsească și căutarea („shaorma”), nu doar numele."""
    sold = _sold_at().get(place["slug"])
    return {**place, "description": f"{', '.join(sold)}."} if sold and not place.get("description") else dict(place)


def list_locations() -> list[dict]:
    return [dict(loc) for loc in _load("locations.json")]


def list_faq() -> list[dict]:
    return [dict(f) for f in _load("faq.json")]


@lru_cache
def get_regulament() -> str:
    return (DATA_DIR / "regulament.md").read_text(encoding="utf-8")


# ---------------------------------------------------------------- rezervări


def camping_availability(date_from: str, date_to: str, guests: int) -> list[dict]:
    """Opțiunile de camping (CampingOption), cu locurile libere pentru fiecare noapte din interval.

    `price` și `product.price_total` sunt pe noapte, cu tot cu comisioane, pentru o unitate (parcelă, cort sau dom).
    Un grup are nevoie de ceil(guests / capacity) unități. Primele vin opțiunile în care grupul încape,
    de la cea mai ieftină la cea mai scumpă.
    """
    start, end = _parse_date(date_from), _parse_date(date_to)
    n = (end - start).days
    if not 1 <= n <= MAX_NIGHTS:
        raise Invalid(f"Intervalul trebuie să aibă între 1 și {MAX_NIGHTS} nopți.")
    if not 1 <= guests <= MAX_GUESTS:
        raise Invalid(f"Numărul de persoane trebuie să fie între 1 și {MAX_GUESTS}.")
    nights = [start + timedelta(days=i) for i in range(n)]
    for d in nights:
        _check_season(d)

    ranked = []
    for p in _products("camping"):
        view = _product_view(p)
        availability = [
            {"date": d.isoformat(), "qty_left": _qty_left(p, d), "price": view["price_total"]} for d in nights
        ]
        units = -(-guests // p["capacity"])
        fits = min(a["qty_left"] for a in availability) >= units
        option = {"product": view, "capacity": p["capacity"], "availability": availability}
        ranked.append((not fits, units * view["price_total"], option))
    ranked.sort(key=lambda r: r[:2])
    return [option for *_, option in ranked]


def slot_availability(kind: str, day: str) -> list[dict]:
    """Sloturile (BookableSlot) dintr-o zi pentru `kind` = "table", "padel" sau "transport". Include și sloturile ocupate."""
    d = _parse_date(day)
    _check_season(d)
    slots = []
    for p in _products(kind):
        view = _product_view(p)
        for t in p["times"]:
            slots.append({
                "sku": p["sku"],
                "date": d.isoformat(),
                "time": t,
                "qty_left": _qty_left(p, d, t),
                "price": view["price_total"],
                "product": view,
            })
    return slots


def trip_details(sku: str) -> tuple[dict, int]:
    """Ruta ({"from", "to"}) și durata în minute a unei curse de autobuz."""
    p = next(x for x in _products("transport") if x["sku"] == sku)
    return dict(p["route"]), p["duration_minutes"]


def trip_seats(sku: str) -> int:
    """Câte locuri are un autobuz."""
    return next(x for x in _products("transport") if x["sku"] == sku)["units_per_day"]


def check_availability(sku: str, qty: int, selection: dict) -> None:
    """Pentru coș: ridică Conflict dacă nu mai sunt `qty` unități libere în zilele sau la ora din `selection`.

    Ce e deja rezervat în coșuri se scade din disponibil, deci `qty` e doar cantitatea adăugată în plus.
    """
    p = next((x for x in _load("bookables.json") if x["sku"] == sku), None)
    if not p:
        raise NotFound("Produsul nu există.")
    if p["kind"] == "camping":
        start, end = _parse_date(selection.get("from", "")), _parse_date(selection.get("to", ""))
        when = [(start + timedelta(days=i), None) for i in range((end - start).days)]
    else:
        if selection.get("time") not in p["times"]:
            raise Invalid(f"Ora nu e disponibilă. Alege una dintre: {', '.join(p['times'])}.")
        when = [(_parse_date(selection.get("date", "")), selection["time"])]
    for d, _ in when:
        _check_season(d)
    left = min((_qty_left(p, d, t) for d, t in when), default=0)
    if qty > left:
        raise Conflict(
            f"„{p['name']}” nu mai are locuri libere atunci." if left == 0
            else f"„{p['name']}”: au mai rămas doar {left} locuri libere atunci."
        )


def _products(kind: str) -> list[dict]:
    return [p for p in _load("bookables.json") if p["kind"] == kind]


def _product_view(p: dict) -> dict:
    """Produsul în forma `Product` din contract, cu prețul total calculat de Ayan."""
    from app.core import services  # import local: services importă și el modulul ăsta

    return services.get_product(p["sku"])


def _parse_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise Invalid("Data trebuie să fie în formatul AAAA-LL-ZZ.") from None


def _check_season(d: date) -> None:
    if not SEASON_START <= d <= SEASON_END:
        raise Invalid(f"Sezonul e între {SEASON_START:%d.%m.%Y} și {SEASON_END:%d.%m.%Y}.")


def _qty_left(p: dict, d: date, time: str | None = None) -> int:
    from app.core.store import store as core

    capacity = p["units_per_day"]
    taken = _demo_taken(p["sku"], capacity, d, time) + _reserved(p["sku"], d, time)
    return max(0, min(capacity - taken, core.stock[p["sku"]]))


def _demo_taken(sku: str, capacity: int, d: date, time: str | None) -> int:
    """Ocupare fictivă pentru demo: mereu aceeași pentru aceeași zi și oră, mai mare în weekend."""
    digest = hashlib.sha256(f"{sku}|{d}|{time}".encode()).digest()
    weekend = 0.25 if d.weekday() >= 4 else 0.0
    return min(capacity, int(capacity * (digest[0] / 255 * 0.75 + weekend)))


def _reserved(sku: str, d: date, time: str | None) -> int:
    """Câte unități sunt luate de comenzile plătite și de coșurile a căror rezervare n-a expirat."""
    from app.core.store import store as core

    day, now = d.isoformat(), datetime.now(timezone.utc)

    def matches(it: dict) -> bool:
        sel = it.get("selection") or {}
        if it["sku"] != sku:
            return False
        if time is None:
            return sel.get("from", "") <= day < sel.get("to", "")
        return sel.get("date") == day and sel.get("time") == time

    with core.lock:
        active = [c for c in core.carts.values() if c["hold_expires_at"] and c["hold_expires_at"] > now]
        return sum(it["qty"] for src in (*core.orders.values(), *active) for it in src["items"] if matches(it))
