"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Puncte, recompense și abonamente”.

Plată SIMULATĂ la abonamente.
"""
import logging
from urllib.parse import quote

from fastapi import APIRouter, Depends
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from app.core import auth, clip_reach, perks, points, subscriptions, tiktok, viral
from app.core.errors import CoreError
from app.core.models import ReferralBody, SubscribeBody, RedeemBody, ViralClipBody, ViralDecisionBody, ViralDemoBody, ViralRefreshBody

router = APIRouter(tags=["loyalty"])
log = logging.getLogger(__name__)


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
    """Linkul clipului de pe TikTok (captura e opțională). Descrierea și views-urile vin de pe TikTok, iar AI-ul se uită
    la coperta clipului."""
    return viral.submit(user, body.url, body.screenshot)


@router.post("/viral/clips/{clip_id}/refresh")
def refresh_viral(clip_id: str, body: ViralRefreshBody, user: dict = Depends(auth.require_user)) -> dict:
    """Recitește views-urile de pe TikTok: punctele noi intră în așteptare (72 de ore)."""
    return viral.refresh(user, clip_id, body.screenshot)


# ------------------------------------------------ contul de TikTok conectat (core/tiktok.py)


@router.get("/social/tiktok/connect")
def tiktok_connect(user: dict = Depends(auth.require_user)) -> dict:
    """Adresa de pe TikTok unde fanul își dă acordul; pagina merge acolo (`window.location`)."""
    return {"url": tiktok.authorize_url(user["id"])}


@router.get("/social/tiktok/callback", include_in_schema=False)
def tiktok_callback(code: str = "", state: str = "", error: str = "", error_description: str = "") -> RedirectResponse:
    """Aici trimite TikTok fanul după acord (TIKTOK_REDIRECT_URI). Contul se află din `state`, nu din cookie."""
    back = "/clipuri-virale?tiktok="
    if error:
        log.info("tiktok: acordul nu a fost dat: %s %s", error, error_description)
        return RedirectResponse(back + "refuzat", status_code=302)
    try:
        user_id = tiktok.finish(code, state)
    except CoreError as e:
        return RedirectResponse(back + "eroare&motiv=" + quote(e.message[:200]), status_code=302)
    except tiktok.TikTokError as e:
        log.warning("tiktok: conectarea a eșuat: %s", e)
        return RedirectResponse(back + "eroare", status_code=302)
    try:  # prima căutare de clipuri, ca fanul să le vadă imediat
        viral.sync_user(user_id, viral._first_name(user_id))
    except Exception:  # noqa: BLE001 — se reia singură la citirea periodică
        log.info("tiktok: prima căutare de clipuri a eșuat pentru %s", user_id)
    return RedirectResponse(back + "conectat", status_code=302)


@router.post("/social/tiktok/sync")
def tiktok_sync(user: dict = Depends(auth.require_user)) -> dict:
    """Caută acum clipurile noi cu #wavez din contul conectat (serverul o face oricum singur, la 2 minute)."""
    return viral.sync_user(user["id"], user.get("first_name") or "Fan")


@router.delete("/social/tiktok")
def tiktok_disconnect(user: dict = Depends(auth.require_user)) -> dict:
    """Deconectează contul: tokenurile se șterg. Clipurile deja trimise rămân și se citesc mai departe din pagina publică."""
    tiktok.disconnect(user["id"])
    return {"ok": True}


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
