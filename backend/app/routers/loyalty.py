"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Puncte, recompense și abonamente”.

Plată SIMULATĂ la abonamente.
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core import auth, clip_reach, points, subscriptions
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


# ------------------------------------------------ puncte după reach (Studioul de clipuri)


class ClipReachBody(BaseModel):
    """Linkul de TikTok al editului și vizualizările DECLARATE de fan (nu le verificăm la TikTok)."""

    url: str = Field(min_length=1, max_length=300)
    views: int
    # ce moment e în clip, de exemplu „INNA · Scena Plajei”; îl vede doar fanul, în lista lui
    label: str | None = Field(None, max_length=80)


@router.post("/clips/reach")
def submit_clip_reach(body: ClipReachBody, user: dict = Depends(auth.require_user)) -> dict:
    """Link nou sau vizualizări actualizate. Dă doar diferența de puncte față de ce s-a dat deja pe link."""
    return clip_reach.submit(user, body.url, body.views, body.label)


@router.get("/me/clips/reach")
def my_clip_reach(user: dict = Depends(auth.require_user)) -> dict:
    return clip_reach.mine(user["id"])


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
