"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Coș”."""
from fastapi import APIRouter, Depends

from app.core import auth, services
from app.core.errors import NotFound
from app.core.models import AddItemBody, Cart, CouponBody, InsuranceBody, UpdateQtyBody

router = APIRouter(tags=["cart"])


def _uid(user: dict | None) -> int | None:
    return user["id"] if user else None


def owner(cart_id: str, user: dict | None = Depends(auth.optional_user)) -> int | None:
    """Pe toate rutele cu `cart_id`: coșul unui cont răspunde doar acelui cont (404 pentru oricine altcineva)."""
    services.cart_access(cart_id, _uid(user))
    return _uid(user)


@router.post("/cart", response_model=Cart)
def create_cart(user: dict | None = Depends(auth.optional_user)):
    return services.create_cart(_uid(user))


@router.get("/cart/{cart_id}", response_model=Cart)
def get_cart(cart_id: str, uid: int | None = Depends(owner)):
    c = services.get_cart(cart_id)
    if not c:
        raise NotFound("Coșul nu există sau a expirat. Adaugă din nou produsele.")
    return c


@router.post("/cart/{cart_id}/items", response_model=Cart)
def add_item(cart_id: str, body: AddItemBody, uid: int | None = Depends(owner)):
    # contul contează și la evenimentele în presale (app/core/presale.py)
    return services.add_item(cart_id, body.sku, body.qty, body.selection, user_id=uid, for_user_id=body.for_user_id)


@router.patch("/cart/{cart_id}/items/{uid}", response_model=Cart)
def update_item(cart_id: str, uid: str, body: UpdateQtyBody, user_id: int | None = Depends(owner)):
    return services.update_item(cart_id, uid, body.qty, user_id=user_id)


@router.delete("/cart/{cart_id}/items/{uid}", response_model=Cart)
def remove_item(cart_id: str, uid: str, user_id: int | None = Depends(owner)):
    return services.remove_item(cart_id, uid)


@router.post("/cart/{cart_id}/coupon", response_model=Cart)
def apply_coupon(cart_id: str, body: CouponBody, uid: int | None = Depends(owner)):
    # contul contează și la reducerile personale de la Helios (app/core/discounts.py)
    return services.apply_coupon(cart_id, body.code, user_id=uid)


@router.delete("/cart/{cart_id}/coupon", response_model=Cart)
def remove_coupon(cart_id: str, uid: int | None = Depends(owner)):
    return services.remove_coupon(cart_id)


@router.put("/cart/{cart_id}/insurance", response_model=Cart)
def set_insurance(cart_id: str, body: InsuranceBody, uid: int | None = Depends(owner)):
    return services.set_insurance(cart_id, body.selected)


@router.post("/cart/{cart_id}/extend", response_model=Cart)
def extend_hold(cart_id: str, uid: int | None = Depends(owner)):
    return services.extend_hold(cart_id)
