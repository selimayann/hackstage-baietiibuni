"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Portofelul de festival”.

Bani SIMULAȚI: fără procesatori reali, fără date de card.
"""
from fastapi import APIRouter, Depends

from app.core import auth, wallet
from app.core.models import TopUpBody, WalletPayBody

router = APIRouter(tags=["wallet"])


@router.get("/wallet")
def get_wallet(user: dict = Depends(auth.require_user)) -> dict:
    return wallet.wallet(user)


@router.get("/wallet/menu")
def get_menu() -> list[dict]:
    return wallet.menu()


@router.post("/wallet/topup")
def topup(body: TopUpBody, user: dict = Depends(auth.require_user)) -> dict:
    """Întoarce portofelul TĂU. Când alimentezi copilul, soldul lui se vede în GET /family."""
    return wallet.topup(user, body.amount, body.for_user_id)


@router.post("/wallet/pay")
def pay(body: WalletPayBody, user: dict = Depends(auth.require_user)) -> dict:
    return wallet.pay(user, body.sku, body.qty)


@router.post("/wallet/refund")
def refund(user: dict = Depends(auth.require_user)) -> dict:
    return wallet.refund(user)
