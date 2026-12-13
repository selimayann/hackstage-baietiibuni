"""Owner: Ayan. Puncte, niveluri, recompense și coduri de recomandare.

Pentru celelalte module:

    from app.core import points
    points.award(user_id, "vote", points.VOTE, "Ai votat pentru Cluj")

Cum se câștigă: intrare la festival, prieten adus, clip aprobat, abonare, vot „Vreau concert aici”, comandă plătită,
design de merch cumpărat de altcineva, plată la un stand (core/perks.py: 1 punct la 10 lei, ×1,5 în zonele libere;
3000 de lei ≈ 50 de lei în recompense). Recompensele cu `vendor` sunt vouchere care se aplică singure la stand.
Nivelul ține de punctele strânse în total (`lifetime`), nu de sold: nu cobori când iei o recompensă.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import func, insert, or_, select
from sqlalchemy.exc import IntegrityError

from app.core import db, docstore, notifications
from app.core.errors import Conflict, Forbidden, Invalid, NotFound
from app.core.store import store

REASONS = ("attendance", "referral", "clip", "purchase", "subscription", "vote", "reward", "follow", "comment", "merch")
_ALIASES = {"demand_vote": "vote", "city_vote": "vote", "order": "purchase"}  # nume folosite de celelalte module
ATTENDANCE = 100
REFERRAL = 150
CLIP = 50
SUBSCRIPTION = 200
VOTE = 10
FOLLOW = 5    # prima urmărire a unui artist (Robert cheamă `award` o singură dată pe artist)
COMMENT = 2   # cu `award_once_per_day`, ca să nu se strângă puncte din spam
LEI_PER_POINT = 10  # o comandă plătită dă 1 punct la 10 lei
LEVELS = (("Val", 0), ("Maree", 500), ("Furtună", 1500))

_REWARDS: list[dict] = json.loads(
    (Path(__file__).resolve().parent.parent / "data" / "rewards.json").read_text(encoding="utf-8"))["rewards"]
_lock = threading.Lock()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def level_for(lifetime: int) -> tuple[str, int | None]:
    """(numele nivelului, punctele de la care începe următorul sau None la ultimul)."""
    name, nxt = LEVELS[0][0], None
    for i, (n, start) in enumerate(LEVELS):
        if lifetime >= start:
            name = n
            nxt = LEVELS[i + 1][1] if i + 1 < len(LEVELS) else None
    return name, nxt


def _totals(user_id: int, conn) -> tuple[int, int]:
    p = db.points_ledger
    bal = conn.execute(select(func.coalesce(func.sum(p.c.amount), 0)).where(p.c.user_id == user_id)).scalar() or 0
    life = conn.execute(select(func.coalesce(func.sum(p.c.amount), 0)).where(
        # punctele luate înapoi la un bilet rambursat (#219) scad și din total, nu doar din sold
        p.c.user_id == user_id, or_(p.c.amount > 0, p.c.reason == "purchase"))).scalar() or 0
    return int(bal), int(life)


def balance(user_id: int) -> int:
    with store.engine.connect() as conn:
        return _totals(user_id, conn)[0]


def lifetime(user_id: int) -> int:
    with store.engine.connect() as conn:
        return _totals(user_id, conn)[1]


def award(user_id: int, reason: str, amount: int, description: str, once_key: str | None = None) -> None:
    """Adaugă (sau, cu minus, scade) puncte. La trecerea într-un nivel nou, omul primește o notificare.

    `once_key` e pentru `award_once_per_day`: o a doua scriere cu aceeași cheie ridică IntegrityError."""
    reason = _ALIASES.get(reason, reason)
    if reason not in REASONS:
        raise ValueError(f"points: motiv necunoscut „{reason}”. Valori: {', '.join(REASONS)}")
    amount = int(amount)
    if amount == 0:
        return
    with store.engine.begin() as conn:
        if conn.execute(select(db.users.c.id).where(db.users.c.id == user_id)).first() is None:
            return
        before = level_for(_totals(user_id, conn)[1])[0]
        conn.execute(insert(db.points_ledger).values(
            user_id=user_id, reason=reason, amount=amount, description=str(description)[:200], created_at=_now(),
            once_key=once_key))
        after = level_for(_totals(user_id, conn)[1])[0]
    if after != before:
        # aplicația nu mai arată numele nivelurilor (#201): anunțul spune pragul de puncte trecut
        notifications.notify(user_id, "points", f"Ai trecut de {dict(LEVELS)[after]} de puncte",
                             "Punctele tale deschid recompense noi.", link="/puncte")


def take_back_order(user_id: int, number: str, kept: float) -> None:
    """#219: la un bilet rambursat, comanda rămâne doar cu partea `kept` (0–1) din punctele primite pe ea.
    Punctele deja cheltuite lasă soldul pe minus: altfel cumpărarea și rambursarea ar da puncte pe gratis."""
    p = db.points_ledger
    with store.engine.connect() as conn:
        rows = conn.execute(select(p.c.amount).where(
            p.c.user_id == user_id, p.c.reason == "purchase",
            or_(p.c.description == f"Comanda {number}", p.c.description == f"Comanda {number}: bilet rambursat"))).scalars().all()
    earned, now = sum(a for a in rows if a > 0), sum(rows)
    award(user_id, "purchase", min(0, int(earned * kept + 1e-9) - now), f"Comanda {number}: bilet rambursat")


def award_once_per_day(user_id: int, reason: str, amount: int, description: str) -> bool:
    """Ca `award`, dar cel mult o dată la 20 de ore pentru același motiv (de exemplu intrarea în festival).

    Două cereri sosite deodată trec amândouă de verificarea de mai jos, așa că a doua e oprită de baza de date:
    cheia `cont:motiv:zi` e unică (merge și cu mai multe procese)."""
    reason = _ALIASES.get(reason, reason)
    if _awarded_recently(user_id, reason):
        return False
    try:
        award(user_id, reason, amount, description, once_key=f"{user_id}:{reason}:{_now().date().isoformat()}")
    except IntegrityError:
        return False
    return True


def _awarded_recently(user_id: int, reason: str) -> bool:
    p = db.points_ledger
    with store.engine.connect() as conn:
        return conn.execute(select(p.c.id).where(
            p.c.user_id == user_id, p.c.reason == reason, p.c.created_at > _now() - timedelta(hours=20))).first() is not None


def referral_code(user_id: int) -> str:
    """Codul pe care omul îl dă prietenilor. Același de fiecare dată; se ține minte ca să poată fi găsit."""
    secret = os.environ.get("TICKET_SECRET", "dev-secret-schimba-ma").encode()
    digest = hmac.new(secret, f"recomandare:{user_id}".encode(), hashlib.sha256).digest()
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    code = "W" + "".join(alphabet[b % 32] for b in digest[:6])
    if docstore.get("core.referral_codes", code) is None:
        docstore.put("core.referral_codes", code, {"user_id": user_id})
    return code


def summary(user_id: int) -> dict:
    p = db.points_ledger
    with store.engine.connect() as conn:
        bal, life = _totals(user_id, conn)
        rows = conn.execute(select(p).where(p.c.user_id == user_id).order_by(p.c.id.desc()).limit(50)).mappings().all()
    level, nxt = level_for(life)
    return {
        "balance": bal, "lifetime": life, "level": level, "next_level_at": nxt,
        "referral_code": referral_code(user_id),
        "rules": _perks_rules(),
        "history": [{
            "id": str(r["id"]), "reason": r["reason"], "amount": r["amount"], "description": r["description"],
            "at": db.utc(r["created_at"]).isoformat(timespec="seconds"),
        } for r in rows],
    }


def _perks_rules() -> dict:
    from app.core import perks

    return perks.rules()


def claim_referral(user: dict, code: str) -> dict:
    """Codul unui prieten: amândoi primesc puncte. O singură dată pe cont."""
    code = "".join(str(code).split()).upper()
    owner = docstore.get("core.referral_codes", code)
    if not owner:
        raise Invalid("Codul nu e bun. Verifică-l cu prietenul tău.")
    if owner["user_id"] == user["id"]:
        raise Invalid("Nu poți folosi propriul cod.")
    with _lock:
        if docstore.get("core.referral_claims", str(user["id"])) is not None:
            raise Conflict("Ai folosit deja un cod de recomandare.")
        docstore.put("core.referral_claims", str(user["id"]), {"user_id": user["id"], "from": owner["user_id"]})
    award(user["id"], "referral", REFERRAL, "Cod de la un prieten")
    award(owner["user_id"], "referral", REFERRAL, f"Ai adus un prieten: {user['first_name']}")
    notifications.notify(owner["user_id"], "points", f"{user['first_name']} a folosit codul tău",
                         f"Ai primit {REFERRAL} de puncte.", link="/puncte")
    return summary(user["id"])


# ------------------------------------------------ recompense


def _stock_left(reward: dict) -> int | None:
    if reward.get("stock") is None:
        return None
    taken = docstore.get("core.reward_stock", reward["id"]) or {}
    return max(0, int(reward["stock"]) - int(taken.get("taken", 0)))


def _eligible(reward: dict, user: dict | None) -> bool:
    """Recompensele doar pentru abonați cer un abonament activ (la artistul recompensei, dacă are unul)."""
    if not reward.get("subscribers_only"):
        return True
    if not user:
        return False
    from app.core import subscriptions

    mine = [s["artist_slug"] for s in subscriptions.mine(user["id"]) if s["active"]]
    return reward["artist_slug"] in mine if reward.get("artist_slug") else bool(mine)


def rewards(user: dict | None = None) -> list[dict]:
    bal = balance(user["id"]) if user else 0
    out = []
    for r in _REWARDS:
        left = _stock_left(r)
        out.append({
            "id": r["id"], "title": r["title"], "description": _describe(r), "cost": r["cost"], "kind": r["kind"],
            "artist_slug": r.get("artist_slug"), "stock_left": left, "subscribers_only": bool(r.get("subscribers_only")),
            # merch cu preț în lei: se poate lua oricând, cu puncte cât ai și restul din portofel
            "available": bool(user) and left != 0 and _eligible(r, user) and (bool(r.get("price_lei")) or bal >= r["cost"]),
            "vendor": r.get("vendor"),
            **_split_info(r),
        })
    return out


# Merch cu preț în lei: puncte plus bani din portofel. Punctele acoperă cel mult marja (prețul minus costul nostru),
# deci banii acoperă mereu costul și festivalul nu iese în pierdere. 6 puncte = 1 leu, ca la vouchere (core/perks.py).
def _per_leu() -> int:
    from app.core.perks import POINTS_PER_LEU_OF_REWARD

    return POINTS_PER_LEU_OF_REWARD


def _split_info(r: dict) -> dict:
    if not r.get("price_lei"):
        return {"price_lei": None, "max_points": None, "min_cash_lei": None}
    max_points = int((r["price_lei"] - r["cost_lei"]) * _per_leu())
    return {"price_lei": r["price_lei"], "max_points": max_points, "min_cash_lei": float(r["cost_lei"])}


def _describe(r: dict) -> str:
    """La merch-ul cu preț în lei, descrierea spune și cum se plătește (pagina arată doar `cost`, adică maximul de puncte)."""
    if not r.get("price_lei"):
        return r["description"]
    pts = f"{int(_split_info(r)['max_points']):,}".replace(",", ".")
    return (f"{r['description']} {r['price_lei']:g} lei la stand: dai până la {pts} de puncte "
            f"și restul din portofel, cel puțin {r['cost_lei']:g} lei.")


def split(reward: dict, have: int, wanted: int | None) -> tuple[int, float]:
    """(puncte folosite, lei de plătit). Implicit cât mai multe puncte; niciodată peste marjă sau peste sold."""
    info = _split_info(reward)
    pts = info["max_points"] if wanted is None else max(0, int(wanted))
    pts = min(pts, info["max_points"], max(0, have))
    pts -= pts % _per_leu()  # puncte întregi de lei, ca restul să fie o sumă rotundă
    return pts, round(reward["price_lei"] - pts / _per_leu(), 2)


def redeem(user: dict, reward_id: str, use_points: int | None = None) -> dict:
    reward = next((r for r in _REWARDS if r["id"] == reward_id), None)
    if not reward:
        raise NotFound("Recompensa nu există.")
    if not _eligible(reward, user):
        raise Forbidden("Recompensa e doar pentru abonați.")
    with _lock:
        if _stock_left(reward) == 0:
            raise Conflict("Recompensa s-a epuizat.")
        have = balance(user["id"])
        paid_points, paid_lei = reward["cost"], 0.0
        if reward.get("price_lei"):  # puncte plus bani din portofel
            from app.core import wallet

            paid_points, paid_lei = split(reward, have, use_points)
            wallet.charge(user["id"], paid_lei, f"{reward['title']} (restul, lângă {paid_points} puncte)", "Standul de merch")
        elif have < reward["cost"]:
            raise Conflict(f"Îți mai trebuie {reward['cost'] - have} puncte pentru recompensa asta.")
        if paid_points:
            award(user["id"], "reward", -paid_points, f"Recompensă: {reward['title']}")
        if reward.get("stock") is not None:
            taken = docstore.get("core.reward_stock", reward["id"]) or {"taken": 0}
            docstore.put("core.reward_stock", reward["id"], {"taken": int(taken["taken"]) + 1})
    if reward.get("vendor"):  # voucher: se aplică singur la plata la standul lui (core/perks.py)
        from app.core import perks

        v = perks.issue(user["id"], reward)
        notifications.notify(user["id"], "points", f"Voucherul tău: {reward['title']}",
                             f"Se aplică singur când plătești cu portofelul sau brățara la {reward['vendor']}, "
                             f"până pe {v['expires_at'][:10]}.", link="/puncte")
    else:
        notifications.notify(user["id"], "points", f"Recompensa ta: {reward['title']}",
                             ("Arată notificarea la Standul de merch ca să o ridici."
                              + (f" Ai plătit {paid_points} puncte și {paid_lei:g} lei." if paid_lei else "")), link="/puncte")
    return summary(user["id"]) | {"paid": {"points": paid_points, "lei": paid_lei}}
