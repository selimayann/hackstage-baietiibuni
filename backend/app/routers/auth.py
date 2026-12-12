"""Owner: Ayan. Conturi și sesiuni. Contract: docs/API_CONTRACT.md, secțiunea „Conturi”.

Codul de confirmare e SIMULAT (nu trimitem emailuri): vine în răspuns ca `demo_code`.
"""
import os

from fastapi import APIRouter, Depends, Request, Response

from app.core import auth, demo, services
from app.core.models import AuthResult, ClaimOrderBody, DemoAccounts, EmailBody, LoginBody, Me, Order, PasswordBody, ProfileBody, RegisterBody, User, VerifyBody

router = APIRouter(tags=["auth"])


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        auth.SESSION_COOKIE, token, max_age=auth.SESSION_DAYS * 86400, path="/",
        httponly=True, samesite="lax", secure=os.environ.get("COOKIE_SECURE", "0") == "1",
    )


@router.post("/auth/register", response_model=AuthResult)
def register(body: RegisterBody):
    return auth.register(
        body.email, body.password, body.first_name, body.last_name, body.phone,
        birth_date=body.birth_date, language=body.language, country=body.country,
    )


@router.post("/auth/verify", response_model=AuthResult)
def verify(body: VerifyBody, response: Response):
    result, token = auth.verify(body.email, body.code)
    _set_cookie(response, token)
    return result


@router.post("/auth/resend", response_model=AuthResult)
def resend(body: EmailBody):
    return auth.resend_code(body.email)


@router.get("/demo/accounts", response_model=DemoAccounts)
def demo_accounts():
    """Conturile de demo de pe pagina de intrare (doar cu DEMO_SEED=1). Fără parolă: ea rămâne pe server."""
    return {"enabled": demo.enabled(), "accounts": demo.accounts()}


@router.post("/demo/login", response_model=AuthResult)
def demo_login(body: EmailBody, response: Response):
    """Intră dintr-un click într-un cont de demo (404 cu demo-ul oprit sau pentru alt email)."""
    result, token = demo.login(body.email)
    if token:
        _set_cookie(response, token)
    return result


@router.post("/auth/login", response_model=AuthResult)
def login(body: LoginBody, response: Response):
    result, token = auth.login(body.email, body.password)
    if token:
        _set_cookie(response, token)
    return result


@router.post("/auth/logout")
def logout(request: Request, response: Response) -> dict:
    auth.logout(request.cookies.get(auth.SESSION_COOKIE))
    response.delete_cookie(auth.SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/auth/me", response_model=Me)
def me(user: dict | None = Depends(auth.optional_user)):
    return {"user": user}


@router.patch("/auth/me", response_model=User)
def update_me(body: ProfileBody, user: dict = Depends(auth.require_user)):
    return auth.update_profile(
        user["id"], body.first_name, body.last_name, body.phone,
        birth_date=body.birth_date, language=body.language, country=body.country,
    )


@router.post("/auth/password")
def change_password(body: PasswordBody, user: dict = Depends(auth.require_user)) -> dict:
    auth.change_password(user["id"], body.current_password, body.new_password)
    return {"ok": True}


@router.get("/me/orders", response_model=list[Order])
def my_orders(user: dict = Depends(auth.require_user)):
    return services.list_user_orders(user["id"])


@router.post("/me/orders/claim", response_model=Order)
def claim_order(body: ClaimOrderBody, user: dict = Depends(auth.require_user)):
    """Leagă de cont o comandă făcută ca vizitator. Dovada că e a ta e tokenul primit la checkout."""
    return services.claim_order(user["id"], body.number, body.token)
