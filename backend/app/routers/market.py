"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „Presale și revânzare”.

Regulile sunt în app/core/presale.py și app/core/resale.py. Plată SIMULATĂ la revânzare."""
from fastapi import APIRouter, Depends, Header

from app.core import auth, presale, resale
from app.core.models import Order, Presale, ResaleBody, ResaleListing

router = APIRouter(tags=["market"])


def _uid(user: dict | None) -> int | None:
    return user["id"] if user else None


@router.get("/presales", response_model=list[Presale])
def presales(user: dict | None = Depends(auth.optional_user)):
    return presale.all_for(_uid(user))


@router.get("/events/{slug}/presale", response_model=Presale)
def event_presale(slug: str, user: dict | None = Depends(auth.optional_user)):
    return presale.for_event(slug, _uid(user))


@router.get("/resale", response_model=list[ResaleListing])
def resale_listings(event: str | None = None, user: dict | None = Depends(auth.optional_user)):
    return resale.listings(_uid(user), event)


@router.get("/me/resale", response_model=list[ResaleListing])
def my_resale(user: dict = Depends(auth.require_user)):
    return resale.mine(user["id"])


@router.post("/resale", response_model=ResaleListing)
def list_for_resale(body: ResaleBody, user: dict = Depends(auth.require_user), x_order_token: str | None = Header(default=None)):
    return resale.create(user, body.ticket_code, body.price, x_order_token)


@router.delete("/resale/{listing_id}")
def cancel_resale(listing_id: str, user: dict = Depends(auth.require_user)):
    resale.cancel(user, listing_id)
    return {"ok": True}


@router.post("/resale/{listing_id}/buy", response_model=Order)
def buy_resale(listing_id: str, user: dict = Depends(auth.require_user)):
    return resale.buy(user, listing_id)
