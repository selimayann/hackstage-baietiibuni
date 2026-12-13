"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Checkout mock și bilete”.

Biletul se VEDE cu codul lui (codul e secretul din linkul de partajare). Ca să-l SCHIMBI (personalizare,
check-in online) trebuie să fii cumpărătorul: tokenul comenzii în antetul X-Order-Token, sau contul care
deține comanda. Check-in-ul la poartă îl face personalul, cu QR-ul scanat și cheia STAFF_KEY.
"""
from fastapi import APIRouter, Depends, Header

from app.core import auth, family, services, ticketkeys
from app.core.models import AssignTicketBody, CheckinBody, DeviceKeyBody, PersonalizeBody, Ticket, UpgradeBody

router = APIRouter(tags=["tickets"])


def _uid(user: dict | None) -> int | None:
    return user["id"] if user else None


@router.get("/tickets/{code}", response_model=Ticket)
def get_ticket(code: str, user: dict | None = Depends(auth.optional_user), x_order_token: str | None = Header(default=None)):
    return services.get_ticket(code, manage=services.owns_ticket(code, x_order_token, _uid(user)))


@router.get("/me/tickets", response_model=list[Ticket])
def my_received_tickets(user: dict = Depends(auth.require_user)):
    """WAVEZ: biletele primite de la un părinte. Cele cumpărate de cont sunt în /me/orders."""
    return services.tickets_assigned_to(user["id"])


@router.post("/tickets/{code}/assign", response_model=Ticket)
def assign(code: str, body: AssignTicketBody, user: dict = Depends(auth.require_user), x_order_token: str | None = Header(default=None)):
    """WAVEZ: cumpărătorul dă biletul unui copil legat de contul lui; cu `user_id` null îl ia înapoi."""
    return family.give_ticket(user, code, body.user_id, x_order_token)


@router.post("/tickets/{code}/personalize", response_model=Ticket)
def personalize(
    code: str, body: PersonalizeBody,
    user: dict | None = Depends(auth.optional_user), x_order_token: str | None = Header(default=None),
):
    services.require_ticket_owner(code, x_order_token, _uid(user))
    return services.personalize_ticket(code, body.holder_name)


@router.post("/tickets/{code}/upgrade", response_model=Ticket)
def upgrade(
    code: str, body: UpgradeBody,
    user: dict | None = Depends(auth.optional_user), x_order_token: str | None = Header(default=None),
):
    """#219: trece biletul la categoria superioară, cu diferența plătită simulat."""
    services.require_ticket_owner(code, x_order_token, _uid(user))
    return services.upgrade_ticket(code, body.to_sku)


@router.post("/tickets/{code}/refund", response_model=Ticket)
def refund(code: str, user: dict | None = Depends(auth.optional_user), x_order_token: str | None = Header(default=None)):
    """#219: banii înapoi pe asigurare, în portofel; biletul se anulează."""
    services.require_ticket_owner(code, x_order_token, _uid(user))
    return services.refund_insured(code)


@router.post("/tickets/{code}/device-key", response_model=Ticket)
def bind_device_key(
    code: str, body: DeviceKeyBody,
    user: dict | None = Depends(auth.optional_user), x_order_token: str | None = Header(default=None),
):
    """Activează biletul pe telefonul ăsta: leagă cheia publică a telefonului de bilet (vezi core/ticketkeys).
    De acum la poartă intră doar QR-ul viu, semnat de telefon. A doua oară mută biletul pe alt telefon.

    Biletul dat unui copil (`assigned_to`) îl activează doar copilul, pe telefonul lui: cu el urcă în autobuz și
    intră pe poartă, iar telefonul părintelui nu i-l mai poate lua."""
    from app.core.errors import Conflict, Forbidden

    ticket = services.get_ticket(code)
    if ticket.get("assigned_to") is not None:
        if _uid(user) != ticket["assigned_to"]:
            raise Forbidden("Biletul e dat unui copil din familie: îl activează doar el, pe telefonul lui.")
    else:
        services.require_ticket_owner(code, x_order_token, _uid(user))
    if ticket["status"] != "valid":
        raise Conflict("Doar un bilet valabil poate fi activat pe telefon.")
    ticketkeys.bind(code, body.public_key, ticket.get("assigned_to") or _uid(user))
    return services.get_ticket(code)


@router.post("/tickets/{code}/checkin", response_model=Ticket)
def checkin(
    code: str, body: CheckinBody | None = None,
    user: dict | None = Depends(auth.optional_user),
    x_order_token: str | None = Header(default=None), x_staff_key: str | None = Header(default=None),
    x_gate: str | None = Header(default=None),
):
    if x_staff_key:  # personalul de la poartă
        payload = (body.qr_payload if body else None) or ""
        if payload.split(".")[1:2] != [code.upper()]:
            from app.core.errors import Invalid

            raise Invalid("Codul QR nu e al acestui bilet.")
        return services.staff_checkin(payload, x_staff_key, x_gate)
    services.require_ticket_owner(code, x_order_token, _uid(user))  # check-in online, făcut de cumpărător
    return services.checkin_ticket(code)
