"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Coș”."""
from fastapi import APIRouter, Depends

from app.core import auth, services
from app.core.errors import NotFound
from app.core.models import AddItemBody, Cart, CouponBody, UpdateQtyBody

router = APIRouter(tags=["cart"])


@router.post("/cart", response_model=Cart)
def create_cart():
    return services.create_cart()


@router.get("/cart/{cart_id}", response_model=Cart)
def get_cart(cart_id: str):
    c = services.get_cart(cart_id)
    if not c:
        raise NotFound("Coșul nu există sau a expirat. Adaugă din nou produsele.")
    return c


@router.post("/cart/{cart_id}/items", response_model=Cart)
def add_item(cart_id: str, body: AddItemBody, user: dict | None = Depends(auth.optional_user)):
    # contul contează doar la evenimentele în presale (app/core/presale.py)
    return services.add_item(cart_id, body.sku, body.qty, body.selection, user_id=user["id"] if user else None)


@router.patch("/cart/{cart_id}/items/{uid}", response_model=Cart)
def update_item(cart_id: str, uid: str, body: UpdateQtyBody, user: dict | None = Depends(auth.optional_user)):
    return services.update_item(cart_id, uid, body.qty, user_id=user["id"] if user else None)


@router.delete("/cart/{cart_id}/items/{uid}", response_model=Cart)
def remove_item(cart_id: str, uid: str):
    return services.remove_item(cart_id, uid)


@router.post("/cart/{cart_id}/coupon", response_model=Cart)
def apply_coupon(cart_id: str, body: CouponBody, user: dict | None = Depends(auth.optional_user)):
    # contul contează doar la reducerile personale de la Zirka (app/core/discounts.py)
    return services.apply_coupon(cart_id, body.code, user_id=user["id"] if user else None)


@router.delete("/cart/{cart_id}/coupon", response_model=Cart)
def remove_coupon(cart_id: str):
    return services.remove_coupon(cart_id)


@router.post("/cart/{cart_id}/extend", response_model=Cart)
def extend_hold(cart_id: str):
    return services.extend_hold(cart_id)
