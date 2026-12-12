"""Owner: Ayan. Portofelul de festival: biletul și banii pentru băuturi în același loc.

Banii sunt SIMULAȚI: alimentarea nu contactează niciun procesator și nu cere date de card.
Soldul e suma tranzacțiilor (alimentări cu plus, plăți și returnări cu minus).
Un cont de minor nu poate cumpăra produse `adults_only` (alcool).
"""
from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import func, insert, select

from app.core import db, notifications
from app.core.errors import Conflict, Forbidden, Invalid, NotFound
from app.core.store import store

MIN_TOPUP = 10
MAX_TOPUP = 1000
MAX_BALANCE = 5000
_MENU_FILE = Path(__file__).resolve().parent.parent / "data" / "wallet_menu.json"
_MENU: list[dict] = json.loads(_MENU_FILE.read_text(encoding="utf-8"))["items"]
_BY_SKU = {m["sku"]: m for m in _MENU}
_lock = threading.Lock()  # un singur proces de backend: plata verifică soldul și scade sub același lacăt


def _lei(amount: float) -> str:
    return f"{amount:.2f}".rstrip("0").rstrip(".").replace(".", ",") + " lei"


def menu() -> list[dict]:
    return [dict(m) for m in _MENU]


def balance(user_id: int, conn=None) -> float:
    stmt = select(func.coalesce(func.sum(db.wallet_tx.c.amount), 0)).where(db.wallet_tx.c.user_id == user_id)
    if conn is not None:
        return round(float(conn.execute(stmt).scalar() or 0), 2)
    with store.engine.connect() as c:
        return round(float(c.execute(stmt).scalar() or 0), 2)


def _add(conn, user_id: int, type_: str, amount: float, description: str, vendor: str | None = None) -> None:
    conn.execute(insert(db.wallet_tx).values(
        user_id=user_id, type=type_, amount=round(amount, 2), description=description[:200], vendor=vendor,
        created_at=datetime.now(timezone.utc),
    ))


def wallet(user: dict) -> dict:
    t = db.wallet_tx
    with store.engine.connect() as conn:
        rows = conn.execute(
            select(t).where(t.c.user_id == user["id"]).order_by(t.c.id.desc()).limit(50)).mappings().all()
        total = balance(user["id"], conn)
    return {
        "balance": total, "currency": "RON", "can_buy_alcohol": not user["is_minor"],
        "transactions": [{
            "id": str(r["id"]), "type": r["type"], "amount": round(r["amount"], 2), "description": r["description"],
            "vendor": r["vendor"], "at": db.utc(r["created_at"]).isoformat(timespec="seconds"),
        } for r in rows],
    }


def topup(user: dict, amount: float, for_user_id: int | None = None) -> dict:
    """Alimentare SIMULATĂ. Cu `for_user_id`, părintele alimentează portofelul copilului legat de contul lui."""
    amount = round(float(amount), 2)
    if not MIN_TOPUP <= amount <= MAX_TOPUP:
        raise Invalid(f"Poți alimenta între {MIN_TOPUP} și {MAX_TOPUP} de lei o dată.")
    target = user["id"]
    if for_user_id is not None and for_user_id != user["id"]:
        from app.core import family

        if not family.is_parent_of(user["id"], for_user_id):
            raise Forbidden("Poți alimenta doar portofelul copiilor legați de contul tău.")
        target = for_user_id
    with _lock, store.engine.begin() as conn:
        if balance(target, conn) + amount > MAX_BALANCE:
            raise Invalid(f"Portofelul poate ține cel mult {MAX_BALANCE} de lei.")
        label = "Alimentare (simulată)" if target == user["id"] else f"Alimentare de la {user['first_name']} (simulată)"
        _add(conn, target, "topup", amount, label)
    if target != user["id"]:
        notifications.notify(target, "wallet", f"{user['first_name']} ți-a alimentat portofelul",
                             f"Ai primit {_lei(amount)}.", link="/portofel")
    return wallet(user)


def pay(user: dict, sku: str, qty: int = 1) -> dict:
    item = _BY_SKU.get(sku)
    if not item:
        raise NotFound("Produsul nu există în meniu.")
    if not 1 <= qty <= 10:
        raise Invalid("Poți cumpăra între 1 și 10 bucăți o dată.")
    if item["adults_only"] and user["is_minor"]:
        raise Forbidden("Produsul e doar pentru adulți, iar contul tău e de minor.")
    total = round(item["price"] * qty, 2)
    with _lock, store.engine.begin() as conn:
        have = balance(user["id"], conn)
        if have < total:
            raise Conflict(f"Nu ai destui bani în portofel. Îți mai trebuie {_lei(total - have)}.")
        _add(conn, user["id"], "purchase", -total, f"{qty} × {item['name']}", item["vendor"])
    return wallet(user)


def refund(user: dict) -> dict:
    """Ce a rămas necheltuit se întoarce „pe card” (SIMULAT) și soldul ajunge la zero."""
    with _lock, store.engine.begin() as conn:
        have = balance(user["id"], conn)
        if have > 0:
            _add(conn, user["id"], "refund", -have, "Sold returnat pe card (simulat)")
    if have > 0:
        notifications.notify(user["id"], "wallet", "Banii rămași s-au întors pe card",
                             f"{_lei(have)} (simulat).", link="/portofel")
    return wallet(user)


def credit(user_id: int, amount: float, description: str) -> None:
    """Pentru alte module din core (de exemplu banii din revânzare ajung în portofelul vânzătorului)."""
    with _lock, store.engine.begin() as conn:
        _add(conn, user_id, "topup", round(float(amount), 2), description)
