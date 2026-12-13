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


# ------------------------------------------------ merch făcut de fani (app/core/merch.py). Plată SIMULATĂ.

from fastapi import Response  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

from app.core import merch  # noqa: E402


class MerchAnalyzeBody(BaseModel):
    """Poza fanului, micșorată în browser, ca data URL. Nu se păstrează."""

    image: str = Field(min_length=32, max_length=3_400_000)
    width: int
    height: int
    artist_slug: str | None = Field(None, max_length=60)
    # cadru dintr-un live video: doar cu artistul clar în cadru (nu lumini, ecrane sau public)
    live: bool = False
    # cum arată artistul la concertul ăsta (haine, păr), ca AI-ul să nu aleagă alt om de pe scenă
    look: str | None = Field(None, max_length=160)


class MerchCheckBody(BaseModel):
    """Cadrele de rezervă dintr-un moment din live, micșorate în browser. Nu se păstrează."""

    images: list[str] = Field(min_length=1, max_length=8)
    artist_slug: str | None = Field(None, max_length=60)
    look: str | None = Field(None, max_length=160)


class MerchStylizeBody(BaseModel):
    """Decupajul (nu toată poza), ca data URL, plus stilul și culorile alese."""

    image: str = Field(min_length=32, max_length=3_400_000)
    style: str | None = Field(None, max_length=20)
    palette: list[str] | None = Field(None, max_length=3)


class MerchDesignBody(BaseModel):
    """Designul final (imaginea care se printează), ca data URL."""

    image: str = Field(min_length=32, max_length=1_250_000)
    artist_slug: str = Field(max_length=60)
    title: str | None = Field(None, max_length=80)
    text: str | None = Field(None, max_length=120)
    style: str | None = Field(None, max_length=20)
    product: str | None = Field(None, max_length=20)
    color: str | None = Field(None, max_length=20)
    publish: bool = False


class MerchReviewBody(BaseModel):
    approve: bool
    reason: str | None = Field(None, max_length=200)


class MerchPricesBody(BaseModel):
    tricou: float
    hanorac: float


class MerchStockItem(BaseModel):
    product: str = Field(max_length=20)
    color: str = Field(max_length=20)
    size: str = Field(max_length=5)
    qty: int


class MerchStockBody(BaseModel):
    items: list[MerchStockItem] = Field(max_length=200)


class MerchRejectBody(BaseModel):
    reason: str | None = Field(None, max_length=200)


class MerchOrderBody(BaseModel):
    design_id: str = Field(max_length=40)
    product: str = Field(max_length=20)
    color: str = Field(max_length=20)
    size: str = Field(max_length=5)
    qty: int = 1


@router.get("/merch")
def merch_options():
    return merch.options()


@router.post("/merch/analyze")
def merch_analyze(body: MerchAnalyzeBody, user: dict = Depends(auth.require_user)):
    return merch.analyze(user, body.image, body.width, body.height, body.artist_slug, live=body.live, look=body.look)


@router.post("/merch/check-frames")
def merch_check_frames(body: MerchCheckBody, user: dict = Depends(auth.require_user)):
    return merch.check_frames(user, body.images, body.artist_slug, body.look)


@router.post("/merch/stylize")
def merch_stylize(body: MerchStylizeBody, user: dict = Depends(auth.require_user)):
    return merch.stylize(user, body.image, body.style, body.palette)


@router.get("/merch/designs")
def merch_gallery(artist: str | None = None, sort: str = "new", user: dict | None = Depends(auth.optional_user)):
    return merch.gallery(user, artist, sort)


@router.post("/merch/designs")
def merch_create(body: MerchDesignBody, user: dict = Depends(auth.require_user)):
    return merch.create(user, body.model_dump())


@router.get("/merch/designs/{design_id}/image")
def merch_image(design_id: str, user: dict | None = Depends(auth.optional_user)):
    mime, raw = merch.image(user, design_id)
    return Response(raw, media_type=mime, headers={"Cache-Control": "private, max-age=86400"})


@router.post("/merch/designs/{design_id}/publish")
def merch_publish(design_id: str, user: dict = Depends(auth.require_user)):
    return merch.publish(user, design_id)


@router.post("/merch/designs/{design_id}/review")
def merch_review(design_id: str, body: MerchReviewBody, user: dict = Depends(auth.require_user)):
    return merch.review(user, design_id, body.approve, body.reason)


@router.delete("/merch/designs/{design_id}")
def merch_delete(design_id: str, user: dict = Depends(auth.require_user)):
    merch.remove(user, design_id)
    return {"ok": True}


@router.get("/me/merch/designs")
def my_merch_designs(user: dict = Depends(auth.require_user)):
    return merch.mine(user)


@router.get("/artist/merch/pending")
def merch_pending(user: dict = Depends(auth.require_user)):
    return merch.pending_for_artist(user)


@router.post("/merch/orders")
def merch_order(body: MerchOrderBody, user: dict = Depends(auth.require_user)):
    return merch.order(user, body.design_id, body.product, body.color, body.size, body.qty)


@router.get("/me/merch/orders")
def my_merch_orders(user: dict = Depends(auth.require_user)):
    return merch.my_orders(user)


@router.get("/organizer/merch")
def merch_organizer(user: dict = Depends(auth.require_user)):
    return merch.organizer_overview(user)


@router.put("/organizer/merch/prices/{artist_slug}")
def merch_prices(artist_slug: str, body: MerchPricesBody, user: dict = Depends(auth.require_user)):
    return merch.set_artist_prices(user, artist_slug, body.model_dump())


@router.put("/organizer/merch/stock")
def merch_stock(body: MerchStockBody, user: dict = Depends(auth.require_user)):
    return merch.set_stock(user, [i.model_dump() for i in body.items])


@router.post("/organizer/merch/designs/{design_id}/send")
def merch_send(design_id: str, user: dict = Depends(auth.require_user)):
    return merch.send_to_artist(user, design_id)


@router.post("/organizer/merch/designs/{design_id}/reject")
def merch_org_reject(design_id: str, body: MerchRejectBody, user: dict = Depends(auth.require_user)):
    return merch.organizer_reject(user, design_id, body.reason)
