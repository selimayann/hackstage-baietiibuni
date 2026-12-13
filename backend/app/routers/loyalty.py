"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Puncte, recompense și abonamente”.

Plată SIMULATĂ la abonamente.
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core import auth, clip_reach, perks, points, subscriptions, viral
from app.core.models import ReferralBody, SubscribeBody, RedeemBody, ViralClipBody, ViralDecisionBody, ViralDemoBody, ViralRefreshBody

router = APIRouter(tags=["loyalty"])


# ------------------------------------------------ puncte și recompense


@router.get("/me/points")
def my_points(user: dict = Depends(auth.require_user)) -> dict:
    return points.summary(user["id"])


@router.get("/rewards")
def list_rewards(user: dict | None = Depends(auth.optional_user)) -> list[dict]:
    return points.rewards(user)


@router.post("/rewards/{reward_id}/redeem")
def redeem(reward_id: str, body: RedeemBody | None = None, user: dict = Depends(auth.require_user)) -> dict:
    """Vouchere și experiențe: doar puncte. Merch cu `price_lei`: puncte plus restul din portofel (`body.points`)."""
    return points.redeem(user, reward_id, body.points if body else None)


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
def subscribe(slug: str, body: SubscribeBody | None = None, user: dict = Depends(auth.require_user)) -> dict:
    """Abonare gratuită: fără plată și fără nivel de ales."""
    return subscriptions.subscribe(user, slug)


@router.delete("/artists/{slug}/subscribe")
def unsubscribe(slug: str, user: dict = Depends(auth.require_user)) -> dict:
    subscriptions.unsubscribe(user["id"], slug)
    return {"ok": True}


@router.get("/me/subscriptions")
def my_subscriptions(user: dict = Depends(auth.require_user)) -> list[dict]:
    return subscriptions.mine(user["id"])


# ------------------------------------------------ puncte la standuri și vouchere (core/perks.py)


@router.get("/me/vouchers")
def my_vouchers(user: dict = Depends(auth.require_user)) -> list[dict]:
    """Voucherele luate pe puncte: se aplică singure la plata la standul lor, până expiră."""
    return perks.mine(user["id"])


@router.get("/organizer/points")
def points_economy(user: dict = Depends(auth.require_role("organizer"))) -> dict:
    """Cât costă programul de puncte: puncte date și cheltuite, vouchere, cât s-a dat înapoi din încasările standurilor."""
    return perks.economy()


# ------------------------------------------------ clipuri virale pe TikTok (core/viral.py)


@router.get("/viral/me")
def my_viral(user: dict = Depends(auth.require_user)) -> dict:
    """Codul personal, regulile și clipurile mele (cu punctele în așteptare și curba views-urilor)."""
    return viral.mine(user["id"], demo_ok=viral.can_demo(user))


@router.post("/viral/clips")
def submit_viral(body: ViralClipBody, user: dict = Depends(auth.require_user)) -> dict:
    """Linkul clipului de pe TikTok și captura postării. Claude citește descrierea, codul și views-urile."""
    return viral.submit(user, body.url, body.screenshot)


@router.post("/viral/clips/{clip_id}/refresh")
def refresh_viral(clip_id: str, body: ViralRefreshBody, user: dict = Depends(auth.require_user)) -> dict:
    """Recitește views-urile de pe TikTok: punctele noi intră în așteptare (72 de ore)."""
    return viral.refresh(user, clip_id, body.screenshot)


@router.post("/viral/demo")
def start_viral_demo(body: ViralDemoBody, user: dict = Depends(auth.require_user)) -> dict:
    """Doar conturile @wavez.demo: un clip care crește singur, fără TikTok (`organic` sau `bought`)."""
    return viral.start_demo(user, body.kind)


@router.get("/organizer/viral")
def viral_queue(user: dict = Depends(auth.require_role("organizer"))) -> dict:
    return viral.queue()


@router.post("/organizer/viral/{clip_id}")
def viral_decide(clip_id: str, body: ViralDecisionBody, user: dict = Depends(auth.require_role("organizer"))) -> dict:
    return viral.decide(clip_id, body.approve, body.views)
