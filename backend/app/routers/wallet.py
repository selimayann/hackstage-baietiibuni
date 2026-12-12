"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Portofelul de festival”.

Bani SIMULAȚI: fără procesatori reali, fără date de card.
"""
import hmac
import os

from fastapi import APIRouter, Depends, Header

from app.core import auth, wallet
from app.core.errors import NotFound, Unauthorized
from app.core.models import BandPayBody, TopUpBody, WalletPayBody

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


@router.post("/wallet/band-pay")
def band_pay(body: BandPayBody, apikey: str | None = Header(default=None)) -> dict:
    """Plata cu brățara, pornită de cititorul de la stand. Aceeași cheie ca la poartă (antetul `apikey`).

    Un refuz (brățară necunoscută, sold insuficient, doar 18+) vine cu 200 și `ok: false`, ca standul să-l poată afișa."""
    expected = os.environ.get("GATE_API_KEY", "").strip()
    if not expected:  # fără cheie configurată, ruta e oprită
        raise NotFound("Ruta nu există.")
    if not apikey or not hmac.compare_digest(apikey.strip().encode(), expected.encode()):
        raise Unauthorized("Cheia standului lipsește sau nu e bună.")
    return wallet.band_pay(body.sku, body.qty, body.rfid_uid, body.fan_name, body.stand)


@router.post("/wallet/refund")
def refund(user: dict = Depends(auth.require_user)) -> dict:
    return wallet.refund(user)
