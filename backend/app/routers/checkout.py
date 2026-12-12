"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Checkout mock și bilete”.

Plată SIMULATĂ: fără procesatori reali, fără date de card.
"""
from fastapi import APIRouter, Depends, Header

from app.core import auth, points, services
from app.core.models import CheckoutRequest, Order

router = APIRouter(tags=["checkout"])


@router.post("/checkout/{cart_id}", response_model=Order)
def checkout(cart_id: str, body: CheckoutRequest, user: dict | None = Depends(auth.optional_user)):
    services.cart_access(cart_id, user["id"] if user else None)  # coșul unui cont îl plătește doar acel cont
    order = services.checkout(
        cart_id,
        contact=body.contact.model_dump(),
        accept_terms=body.accept_terms,
        payment_method=body.payment_method,
        installments_count=body.installments_count,
        user_id=user["id"] if user else None,  # comanda ca vizitator rămâne posibilă
    )
    if user:  # WAVEZ: o comandă plătită dă puncte contului care a făcut-o
        earned = int(order["totals"]["grand_total"] // points.LEI_PER_POINT)
        if earned > 0:
            points.award(user["id"], "purchase", earned, f"Comanda {order['number']}")
    return order


@router.get("/orders/{number}", response_model=Order)
def get_order(number: str, user: dict | None = Depends(auth.optional_user), x_order_token: str | None = Header(default=None)):
    # Numerele sunt la rând: fără tokenul primit la checkout (sau contul care deține comanda) nu se vede nimic.
    return services.order_for(number, x_order_token, user["id"] if user else None)
