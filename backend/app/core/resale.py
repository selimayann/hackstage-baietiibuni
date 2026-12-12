"""Owner: Ayan. Revânzarea biletelor între fani (WAVEZ), fără speculă.

- Prețul cerut nu poate trece de cât a plătit vânzătorul pe bilet (cu tot cu taxe, minus cuponul): 422.
- La cumpărare biletul vechi e anulat, iar cumpărătorul primește unul nou, cu alt cod QR, într-o comandă
  pe contul lui. Vânzătorul nu mai poate intra cu QR-ul vechi.
- Plata e SIMULATĂ, ca la checkout. Prețul ajunge în portofelul (simulat) al vânzătorului.
- Cumpărarea prin revânzare nu dă puncte: altfel două conturi și-ar plimba un bilet ca să le adune.
- Taxa de transfer și schimbare de nume (ca la festivalurile mari): 10% din preț, minimum 10 lei, o plătește
  vânzătorul din suma primită și rămâne la organizator. Anunțul arată cât primește vânzătorul.

Anunțurile stau în docstore, colecția `core.resale`.
"""
from __future__ import annotations

import secrets
import threading
from datetime import datetime, timezone

from app.core import docstore, notifications, services, wallet
from app.core.errors import Conflict, Forbidden, Invalid, NotFound, Unprocessable

COLLECTION = "core.resale"
MIN_PRICE = 1.0
MAX_ACTIVE_PER_ACCOUNT = 10
TRANSFER_FEE_RATE = 0.10   # taxa de transfer și schimbare de nume, plătită de vânzător
TRANSFER_FEE_MIN = 10.0


def transfer_fee(price: float) -> float:
    """Taxa reținută din prețul vânzării; niciodată mai mare decât prețul."""
    return round(min(price, max(TRANSFER_FEE_MIN, price * TRANSFER_FEE_RATE)), 2)
_lock = threading.Lock()  # un anunț nu se vinde de două ori


def _lei(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".").replace(".", ",") + " lei"


def _view(listing: dict, user_id: int | None) -> dict:
    mine = user_id is not None and listing["seller_id"] == user_id
    return {
        **{k: listing.get(k) for k in (
            "id", "event_slug", "event_title", "product_name", "valid_on", "price", "face_value", "max_price",
            "seller_first_name", "status", "created_at",
        )},
        "mine": mine,
        "transfer_fee": transfer_fee(listing["price"]),
        "seller_gets": round(listing["price"] - transfer_fee(listing["price"]), 2),
        "ticket_code": listing["ticket_code"] if mine else None,  # codul e secretul biletului: doar vânzătorul îl vede
    }


def _still_sellable(listing: dict) -> bool:
    """Biletul a fost între timp folosit, anulat sau evenimentul a început: anunțul nu mai are ce vinde."""
    try:
        info = services.ticket_purchase(listing["ticket_code"])
    except NotFound:
        return False
    return info["status"] == "valid" and not info["started"]


def _close(listing: dict, status: str, **extra) -> dict:
    listing = {**listing, "status": status, **extra}
    docstore.put(COLLECTION, listing["id"], listing)
    return listing


def _active() -> list[dict]:
    """Anunțurile active care încă au ce vinde; pe cele rămase fără bilet le retrage."""
    out = []
    for listing in docstore.find(COLLECTION, status="active"):
        if _still_sellable(listing):
            out.append(listing)
        else:
            _close(listing, "cancelled")
    return out


def listings(user_id: int | None = None, event: str | None = None) -> list[dict]:
    """Public: anunțurile active, cele mai ieftine primele."""
    rows = [l for l in _active() if not event or l["event_slug"] == event]
    return [_view(l, user_id) for l in sorted(rows, key=lambda l: (l["price"], l["created_at"]))]


def mine(user_id: int) -> list[dict]:
    """Anunțurile contului, cu tot cu cele vândute sau retrase, cele mai noi primele."""
    _active()  # ca un anunț rămas fără bilet să nu mai apară ca activ
    rows = docstore.find(COLLECTION, seller_id=user_id)
    return [_view(l, user_id) for l in sorted(rows, key=lambda l: l["created_at"], reverse=True)]


def create(user: dict, ticket_code: str, price: float, order_token: str | None = None) -> dict:
    code = ticket_code.strip().upper()
    services.require_ticket_owner(code, order_token, user["id"])
    info = services.ticket_purchase(code)
    if info["status"] != "valid":
        raise Conflict("Doar un bilet valabil se poate revinde.")
    if not info["resalable"]:
        raise Invalid("Doar biletele de intrare se pot revinde.")
    if info["started"]:
        raise Conflict("Evenimentul a început deja, biletul nu se mai poate revinde.")
    if info["assigned_to"] is not None:
        raise Conflict("Biletul e dat unui copil din familie. Ia-l înapoi din pagina Familie, apoi îl poți revinde.")
    price, cap = round(float(price), 2), info["paid"]
    if price > cap:
        raise Unprocessable(f"Prețul nu poate trece de cât ai plătit pe bilet: {_lei(cap)}.")
    if price < MIN_PRICE:
        raise Unprocessable(f"Prețul trebuie să fie de cel puțin {_lei(MIN_PRICE)}.")
    with _lock:
        active = docstore.find(COLLECTION, status="active")
        if any(l["ticket_code"] == code for l in active):
            raise Conflict("Biletul e deja la revânzare.")
        if sum(1 for l in active if l["seller_id"] == user["id"]) >= MAX_ACTIVE_PER_ACCOUNT:
            raise Conflict(f"Poți avea cel mult {MAX_ACTIVE_PER_ACCOUNT} bilete la revânzare în același timp.")
        event = info["event"]
        listing = {
            "id": secrets.token_hex(5), "ticket_code": code, "seller_id": user["id"],
            "seller_first_name": user["first_name"],
            "event_slug": event["slug"] if event else None, "event_title": event["title"] if event else None,
            "product_name": info["product"]["name"], "valid_on": info["valid_on"],
            "price": price, "face_value": info["face_value"], "max_price": cap,
            "status": "active", "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        docstore.put(COLLECTION, listing["id"], listing)
    return _view(listing, user["id"])


def cancel(user: dict, listing_id: str) -> None:
    with _lock:
        listing = docstore.get(COLLECTION, listing_id)
        if not listing:
            raise NotFound("Anunțul nu există.")
        if listing["seller_id"] != user["id"]:
            raise Forbidden("Doar vânzătorul poate retrage anunțul.")
        if listing["status"] == "sold":
            raise Conflict("Biletul s-a vândut deja.")
        if listing["status"] == "active":
            _close(listing, "cancelled")


def buy(user: dict, listing_id: str) -> dict:
    """Întoarce comanda nouă a cumpărătorului (cu biletul nou)."""
    with _lock:
        listing = docstore.get(COLLECTION, listing_id)
        if not listing:
            raise NotFound("Anunțul nu există.")
        if listing["status"] != "active":
            raise Conflict("Biletul s-a vândut deja." if listing["status"] == "sold" else "Anunțul a fost retras.")
        if listing["seller_id"] == user["id"]:
            raise Conflict("E anunțul tău: nu-ți poți cumpăra propriul bilet.")
        if not _still_sellable(listing):
            _close(listing, "cancelled")
            raise Conflict("Biletul nu mai e valabil, anunțul a fost retras.")
        order = services.transfer_ticket(listing["ticket_code"], user, listing["price"])
        _close(listing, "sold", buyer_id=user["id"], order_number=order["number"],
               sold_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    what = listing["product_name"] + (f", {listing['event_title']}" if listing["event_title"] else "")
    fee = transfer_fee(listing["price"])
    gets = round(listing["price"] - fee, 2)
    if gets > 0:
        wallet.credit(listing["seller_id"], gets, f"Revânzare: {what} (minus taxa de transfer {_lei(fee)})")
    notifications.notify(
        listing["seller_id"], "resale", "Biletul tău s-a vândut",
        f"{what}. Ai primit {_lei(gets)} în portofel (preț {_lei(listing['price'])}, taxa de transfer și schimbare de nume {_lei(fee)}).",
        link="/portofel",
    )
    return order
