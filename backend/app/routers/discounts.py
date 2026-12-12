"""Owner: Ayan. WAVEZ 2: reducerile date de Helios. Contract: docs/API_CONTRACT.md, partea „WAVEZ 2”.

Regulile sunt în app/core/discounts.py. Codul primit se pune în coș ca orice cupon (POST /cart/{id}/coupon).
"""
from fastapi import APIRouter, Depends

from app.core import auth, discounts
from app.core.models import AskDiscountBody, DiscountSettingsBody

router = APIRouter(tags=["discounts"])


@router.get("/me/discounts")
def my_discounts(user: dict = Depends(auth.require_user)) -> list[dict]:
    return discounts.mine(user["id"])


@router.post("/me/discounts/ask")
def ask(body: AskDiscountBody, user: dict = Depends(auth.require_user)) -> dict:
    """Același lucru pe care îl face Helios când o rogi. Un refuz vine tot cu 200, cu `granted: false`."""
    return discounts.grant(user, body.reason)


@router.get("/organizer/discounts")
def get_settings(user: dict = Depends(auth.require_role("organizer"))) -> dict:
    return discounts.settings()


@router.put("/organizer/discounts")
def put_settings(body: DiscountSettingsBody, user: dict = Depends(auth.require_role("organizer"))) -> dict:
    return discounts.set_settings(body.enabled, body.max_percent, body.total, body.valid_hours, body.new_round,
                                  body.crowd_enabled)
