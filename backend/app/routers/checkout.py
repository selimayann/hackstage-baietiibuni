"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Checkout mock și bilete”.

Plată SIMULATĂ: fără procesatori reali, fără date de card.
"""
from fastapi import APIRouter

from app.core import services
from app.core.models import CheckoutRequest, Order

router = APIRouter(tags=["checkout"])


@router.post("/checkout/{cart_id}", response_model=Order)
def checkout(cart_id: str, body: CheckoutRequest):
    return services.checkout(
        cart_id,
        contact=body.contact.model_dump(),
        accept_terms=body.accept_terms,
        payment_method=body.payment_method,
        installments_count=body.installments_count,
    )


@router.get("/orders/{number}", response_model=Order)
def get_order(number: str):
    return services.get_order(number)
