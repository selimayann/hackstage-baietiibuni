"""Owner: Ayan. Portofelul de festival: biletul și banii pentru băuturi în același loc.

Banii sunt SIMULAȚI: alimentarea nu contactează niciun procesator și nu cere date de card.
Soldul e suma tranzacțiilor (alimentări cu plus, plăți și returnări cu minus).
Un cont de minor nu poate cumpăra produse `adults_only` (alcool).
"""
from __future__ import annotations

import json
import os
import re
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


class LimitReached(Conflict):
    """Plata ar depăși limita de cheltuit pe zi pusă de părinte."""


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


def pay(user: dict, sku: str, qty: int = 1, vendor: str | None = None) -> dict:
    item = _BY_SKU.get(sku)
    if not item:
        raise NotFound("Produsul nu există în meniu.")
    if not 1 <= qty <= 10:
        raise Invalid("Poți cumpăra între 1 și 10 bucăți o dată.")
    from app.core import crowdflow, family, perks

    stand = vendor or item["vendor"]
    full = round(item["price"] * qty, 2)
    if item["adults_only"] and user["is_minor"]:   # părintele află, oriunde ar fi încercat copilul să plătească
        family.payment_refused(user, "adult", item["name"], full, vendor)
        raise Forbidden("Produsul e doar pentru adulți, iar contul tău e de minor.")
    where = stand if stand in crowdflow.ZONE_OF_STAND else item["vendor"]   # numele de pe cititor sau vendorul produsului
    # Un singur avantaj pe plată, cel mai bun pentru om: oferta anti-aglomerație (#210) sau voucherul din puncte
    offer_total, offer = crowdflow.apply_at_stand(user["id"], where, full, sku)
    voucher, saved = perks.best_for(user["id"], where, sku, item["price"], qty)
    if voucher and full - saved < offer_total:
        total, offer, note = round(full - saved, 2), None, f" (voucher: {voucher['title']})"
    else:
        total, voucher = offer_total, None
        note = f" (−{offer['percent']}%, ofertă anti-aglomerație)" if offer else ""
    charge_user(user, total, f"{qty} × {item['name']}{note}", stand, what=item["name"])
    if offer:
        crowdflow.record_sale(offer, where, total)
    if voucher:
        perks.use(voucher, full - total)
    earned, quiet = perks.stand_points(user["id"], where, total)
    return {**wallet(user), "discount_percent": offer["percent"] if offer else 0, "charged": total,
            "voucher": voucher["title"] if voucher else None, "saved": round(full - total, 2), "points_earned": earned,
            "points_quiet": quiet}


def charge_user(user: dict, total: float, description: str, vendor: str | None = None, what: str | None = None) -> None:
    """Scade `total` din portofel (plată SIMULATĂ), cu aceleași reguli ca la standuri: soldul trebuie să ajungă,
    iar la un copil legat se ține limita de cheltuit pe zi pusă de părinte. Folosit și de merch. (`charge`, mai jos, e varianta simplă după id, fără limita părintelui.)
    O sumă de 0 (voucher care acoperă tot) nu scrie nimic în istoric."""
    from app.core import family

    total = round(float(total), 2)
    if total < 0:
        raise Invalid("Suma de plată nu poate fi negativă.")
    if total == 0:
        return
    limit = family.daily_limit(user["id"])   # pusă de părinte; fără ea, None
    over: float | None = None
    with _lock, store.engine.begin() as conn:
        have = balance(user["id"], conn)
        if have < total:
            raise Conflict(f"Nu ai destui bani în portofel. Îți mai trebuie {_lei(total - have)}.")
        if limit is not None:
            spent = family.spent_today(user["id"], conn)
            if spent + total > limit:
                over = max(0.0, limit - spent)
        if over is None:
            _add(conn, user["id"], "purchase", -total, description, vendor)
    if over is not None:
        family.payment_refused(user, "limit", what or description, total, vendor)
        left = f"Azi mai poți cheltui {_lei(over)}." if over > 0 else "Azi nu mai poți cheltui."
        raise LimitReached(f"Ai atins limita de {_lei(limit)} pe zi pusă de părinte. {left}")


def _band_owner(rfid_uid: str | None, fan_name: str | None) -> dict | None:
    """Contul brățării, după cipul RFID.

    Numele de pe brățară e acceptat doar în modul demo (`DEMO_SEED=1`) și doar când cererea nu are cip: altfel,
    cine are cheia standului ar putea încasa din portofelul cuiva știindu-i doar numele (#178)."""
    from app.core import auth

    w = db.wristbands
    uid = None
    with store.engine.connect() as conn:
        chip = re.sub(r"[^0-9A-Za-z]", "", rfid_uid or "").upper()
        if chip:
            uid = conn.execute(select(w.c.user_id).where(func.upper(w.c.rfid_uid) == chip)).scalar()
        name = " ".join(str(fan_name or "").split()).lower()
        if not chip and name and os.environ.get("DEMO_SEED", "0") == "1":
            uid = conn.execute(select(w.c.user_id).where(w.c.name_key == name)).scalar()
    return auth.get_user(uid) if uid is not None else None


def band_pay(sku: str, qty: int = 1, rfid_uid: str | None = None, fan_name: str | None = None,
             stand: str | None = None) -> dict:
    """Plata pornită de cititorul de la stand: fanul apropie brățara, standul alege produsul.

    Aceleași reguli ca la `pay`. Răspunsul e scurt, pentru ecranul standului, și vine mereu ca dict:
    {ok, name, balance, reason}. Un refuz nu e o eroare."""
    user = _band_owner(rfid_uid, fan_name)
    if not user:
        return {"ok": False, "name": None, "balance": None, "total": None, "reason": "Brățară necunoscută"}
    stand = " ".join(str(stand or "").split())[:80] or None
    item = _BY_SKU.get(sku)
    name = user["first_name"]

    def refused(reason: str) -> dict:   # la refuz, standul nu află nici numele, nici soldul omului
        return {"ok": False, "name": None, "balance": None, "total": None, "reason": reason}

    try:
        result = pay(user, sku, qty, vendor=stand)
    except Forbidden:   # produs doar pentru adulți, brățară de minor: părintele a aflat din `pay`
        return refused("Doar 18+")
    except LimitReached:
        return refused("Limita zilei atinsă")
    except Conflict:
        return refused("Sold insuficient")
    except (NotFound, Invalid) as exc:
        return refused(exc.message)
    total = result["charged"]
    off = (f", cu −{result['discount_percent']}% (ofertă anti-aglomerație)" if result["discount_percent"]
           else f", cu voucherul „{result['voucher']}”" if result["voucher"] else "")
    off += f". +{result['points_earned']} puncte" if result["points_earned"] else ""
    notifications.notify(user["id"], "wallet", f"Ai plătit {_lei(total)} la {stand or item['vendor']}",
                         f"{qty} × {item['name']}, cu brățara{off}. Ți-au rămas {_lei(result['balance'])}.", link="/portofel")
    return {"ok": True, "name": name, "balance": result["balance"], "total": total, "reason": None}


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


def charge(user_id: int, amount: float, description: str, vendor: str | None = None) -> None:
    """Pentru alte module din core: scade bani din portofel (de exemplu restul de plată la o recompensă pe puncte).
    Ridică Conflict dacă soldul nu ajunge."""
    amount = round(float(amount), 2)
    if amount <= 0:
        return
    with _lock, store.engine.begin() as conn:
        have = balance(user_id, conn)
        if have < amount:
            raise Conflict(f"Îți mai trebuie {_lei(amount - have)} în portofel.")
        _add(conn, user_id, "purchase", -amount, description, vendor)


def credit(user_id: int, amount: float, description: str) -> None:
    """Pentru alte module din core (de exemplu banii din revânzare ajung în portofelul vânzătorului)."""
    with _lock, store.engine.begin() as conn:
        _add(conn, user_id, "topup", round(float(amount), 2), description)
