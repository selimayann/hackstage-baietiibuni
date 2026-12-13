"""Puncte la standuri și vouchere care se aplică singure (ca la cardurile de fidelitate din magazine).
Owner: Ayan (scris de Denis, cu acordul echipei).

Cum câștigi: 1 punct la STAND_LEI_PER_POINT lei plătiți la un stand, cu portofelul sau brățara, de 1,5 ori mai
multe la standurile din zonele libere: fidelitatea ajută și la împrăștierea mulțimii (#210).

Cum cheltuiești: o recompensă cu `vendor` din rewards.json devine un voucher personal, care se aplică
singur la următoarea plată la standul lui: un produs gratuit (`free_sku`) sau un procent cu plafon în lei.
Recompensele se iau doar cu puncte, niciodată cu bani (points.redeem). `vendor` trebuie să fie exact numele
standului din wallet_menu.json (la standurile cu nume de branduri, numele din places.json), altfel nu se aplică.

Ca festivalul să nu piardă:
- 3000 de lei cheltuiți (3000 de puncte) aduc cam 240 de lei în recompense (8%; POINTS_PER_LEU_OF_REWARD);
- recompensele sunt pe produse cu adaos mare (apă, limonadă, cartofi, merch), niciodată pe alcool;
- procentele au plafon în lei, iar voucherele expiră (VOUCHER_DAYS); cele neluate nu costă nimic;
- un singur avantaj pe plată: oferta anti-aglomerație sau voucherul, cel care îți dă mai mult, nu amândouă;
- organizatorul vede cât dă înapoi din încasările standurilor (`economy`), în lei și în procente.

Voucherele stau în docstore, colecția `core.vouchers` (cheia = codul).
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app.core import db, docstore
from app.core.store import store

STAND_LEI_PER_POINT = 1    # 1 punct la 1 leu, ca la comenzile online
QUIET_MULTIPLIER = 1.5     # la standurile din zonele libere
# Cât valorează un punct când îl dai pe o recompensă: 12,5 puncte la 1 leu din prețul recompensei (cartofii de 16 lei
# costă 200 de puncte), deci 3000 de lei cheltuiți aduc cam 240 de lei în recompense. rewards.json e pus după asta.
POINTS_PER_LEU_OF_REWARD = 12.5
VOUCHER_DAYS = 7
COLLECTION = "core.vouchers"
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- puncte la standuri


def quiet_stand(stand: str) -> bool:
    """Standul e într-o zonă liberă acum (după aglomerația simulată)."""
    from app.core import crowdflow
    from app.festival import store as festival

    zone = crowdflow.ZONE_OF_STAND.get(stand)
    if not zone:
        return False
    try:
        level = next((z["level"] for z in festival.live_status()["zones"] if z["slug"] == zone), None)
    except Exception:  # noqa: BLE001 — fără date de mulțime, puncte simple
        return False
    return level == "ok"


def rules() -> dict:
    """Regulile publice ale punctelor (pe pagina fanului și la organizator)."""
    return {"lei_per_point": STAND_LEI_PER_POINT, "quiet_multiplier": QUIET_MULTIPLIER, "voucher_days": VOUCHER_DAYS,
            "points_per_leu_of_reward": POINTS_PER_LEU_OF_REWARD}


def stand_points(user_id: int, stand: str, paid: float) -> tuple[int, bool]:
    """Dă punctele pentru o plată la stand. Întoarce (câte a dat, dacă au fost înmulțite pentru zona liberă)."""
    from app.core import points

    quiet = quiet_stand(stand)
    n = int(paid / STAND_LEI_PER_POINT * (QUIET_MULTIPLIER if quiet else 1) + 1e-9)
    if n <= 0:
        return 0, False
    points.award(user_id, "purchase", n, f"La {stand}" + (" (×1,5: zonă liberă)" if quiet else ""))
    return n, quiet


# ---------------------------------------------------------------- vouchere


def _code() -> str:
    return "PCT-" + "".join(secrets.choice(_ALPHABET) for _ in range(6))


def issue(user_id: int, reward: dict) -> dict:
    """Recompensa cu `vendor` devine un voucher personal (apelat din points.redeem, după ce punctele s-au scăzut)."""
    v = {"code": _code(), "user_id": user_id, "reward_id": reward["id"], "title": reward["title"],
         "vendor": reward["vendor"], "free_sku": reward.get("free_sku"), "percent": reward.get("percent"),
         "max_lei": reward.get("max_lei"), "created_at": _now().isoformat(timespec="seconds"),
         "expires_at": (_now() + timedelta(days=int(reward.get("valid_days", VOUCHER_DAYS)))).isoformat(timespec="seconds"),
         "used_at": None, "saved": 0.0}
    docstore.put(COLLECTION, v["code"], v)
    return v


def _usable(v: dict) -> bool:
    return v["used_at"] is None and datetime.fromisoformat(v["expires_at"]) > _now()


def mine(user_id: int) -> list[dict]:
    rows = sorted(docstore.find(COLLECTION, user_id=user_id), key=lambda v: v["created_at"], reverse=True)
    return [{**v, "usable": _usable(v), "expired": v["used_at"] is None and not _usable(v)} for v in rows]


def saving(v: dict, sku: str, unit_price: float, qty: int) -> float:
    """Cât scade voucherul din plata asta (0 dacă nu se potrivește)."""
    full = unit_price * qty
    if v.get("free_sku"):
        return round(unit_price, 2) if v["free_sku"] == sku else 0.0   # o bucată gratuită
    if v.get("percent"):
        return round(min(full * v["percent"] / 100, v.get("max_lei") or full), 2)
    return 0.0


def best_for(user_id: int, stand: str, sku: str, unit_price: float, qty: int) -> tuple[dict | None, float]:
    best, amount = None, 0.0
    for v in docstore.find(COLLECTION, user_id=user_id, vendor=stand):
        if not _usable(v):
            continue
        s = saving(v, sku, unit_price, qty)
        if s > amount:
            best, amount = v, s
    return best, amount


def use(v: dict, saved: float) -> None:
    v = {**v, "used_at": _now().isoformat(timespec="seconds"), "saved": round(saved, 2)}
    docstore.put(COLLECTION, v["code"], v)


# ---------------------------------------------------------------- pentru organizator


def economy() -> dict:
    """Cât costă programul: puncte date, cheltuite, rămase; vouchere; cât s-a dat înapoi din încasările standurilor."""
    p, w = db.points_ledger, db.wallet_tx
    with store.engine.connect() as conn:
        issued = conn.execute(select(func.coalesce(func.sum(p.c.amount), 0)).where(p.c.amount > 0)).scalar() or 0
        spent = -(conn.execute(select(func.coalesce(func.sum(p.c.amount), 0)).where(p.c.reason == "reward")).scalar() or 0)
        at_stands = conn.execute(select(func.coalesce(func.sum(p.c.amount), 0))
                                 .where(p.c.reason == "purchase", p.c.description.like("La %"))).scalar() or 0
        revenue = -(conn.execute(select(func.coalesce(func.sum(w.c.amount), 0)).where(w.c.type == "purchase")).scalar() or 0)
    vs = docstore.find(COLLECTION)
    used = [v for v in vs if v["used_at"]]
    given_back = round(sum(v["saved"] for v in used), 2)
    return {
        "points_issued": int(issued), "points_spent": int(spent), "points_outstanding": int(issued - spent),
        "points_from_stands": int(at_stands),
        "vouchers_issued": len(vs), "vouchers_used": len(used),
        "vouchers_expired": sum(1 for v in vs if v["used_at"] is None and not _usable(v)),
        "stand_revenue": round(revenue, 2), "given_back": given_back,
        "given_back_percent": round(given_back / revenue * 100, 2) if revenue else 0.0,
        "rules": rules(),
    }
