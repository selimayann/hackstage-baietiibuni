"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Puncte, recompense și abonamente”.

Plată SIMULATĂ la abonamente.
"""
from fastapi import APIRouter, Depends

from app.core import auth, points, subscriptions
from app.core.models import ReferralBody, SubscribeBody

router = APIRouter(tags=["loyalty"])


# ------------------------------------------------ puncte și recompense


@router.get("/me/points")
def my_points(user: dict = Depends(auth.require_user)) -> dict:
    return points.summary(user["id"])


@router.get("/rewards")
def list_rewards(user: dict | None = Depends(auth.optional_user)) -> list[dict]:
    return points.rewards(user)


@router.post("/rewards/{reward_id}/redeem")
def redeem(reward_id: str, user: dict = Depends(auth.require_user)) -> dict:
    return points.redeem(user, reward_id)


@router.post("/referral/claim")
def claim_referral(body: ReferralBody, user: dict = Depends(auth.require_user)) -> dict:
    return points.claim_referral(user, body.code)


# ------------------------------------------------ abonamente


@router.get("/artists/{slug}/tiers")
def list_tiers(slug: str) -> list[dict]:
    return subscriptions.tiers(slug)


@router.post("/artists/{slug}/subscribe")
def subscribe(slug: str, body: SubscribeBody, user: dict = Depends(auth.require_user)) -> dict:
    return subscriptions.subscribe(user, slug, body.tier_id)


@router.delete("/artists/{slug}/subscribe")
def unsubscribe(slug: str, user: dict = Depends(auth.require_user)) -> dict:
    subscriptions.unsubscribe(user["id"], slug)
    return {"ok": True}


@router.get("/me/subscriptions")
def my_subscriptions(user: dict = Depends(auth.require_user)) -> list[dict]:
    return subscriptions.mine(user["id"])
