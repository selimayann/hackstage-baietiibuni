"""Owner: Ayan. WAVEZ 2: reducerile date de Helios. Contract: docs/API_CONTRACT.md, partea „WAVEZ 2”.

Regulile sunt în app/core/discounts.py. Codul primit se pune în coș ca orice cupon (POST /cart/{id}/coupon).
"""
from fastapi import APIRouter, Depends

from app.core import auth, crowdflow, discounts
from app.core.models import AskDiscountBody, CrowdCampaignBody, DiscountSettingsBody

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


# ------------------------------------------------ #210: ofertele anti-aglomerație trimise de organizator


@router.get("/organizer/crowd")
def crowd_overview(user: dict = Depends(auth.require_role("organizer"))) -> dict:
    """Zonele (cu câți oameni ar primi o ofertă), sugestiile din prognoză, campaniile și încasările la standuri."""
    return crowdflow.overview()


@router.get("/organizer/crowd/preview")
def crowd_preview(audience: str, from_zone: str | None = None,
                  user: dict = Depends(auth.require_role("organizer"))) -> dict:
    """Câți oameni ar primi oferta, înainte s-o trimiți."""
    return crowdflow.preview(audience, from_zone)


@router.post("/organizer/crowd/campaigns")
def crowd_campaign(body: CrowdCampaignBody, user: dict = Depends(auth.require_role("organizer"))) -> dict:
    """Trimite acum (fără `send_at`) sau programează oferta."""
    return crowdflow.create_campaign(user["id"], body.audience, body.to_zone, body.percent, body.minutes,
                                     body.from_zone, body.send_at, body.message, body.sku)


@router.delete("/organizer/crowd/campaigns/{cid}")
def crowd_cancel(cid: str, user: dict = Depends(auth.require_role("organizer"))) -> dict:
    return crowdflow.cancel_campaign(cid)
