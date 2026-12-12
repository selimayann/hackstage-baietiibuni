"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Checkout mock și bilete”."""
from fastapi import APIRouter

from app.core import services
from app.core.models import PersonalizeBody, Ticket

router = APIRouter(tags=["tickets"])


@router.get("/tickets/{code}", response_model=Ticket)
def get_ticket(code: str):
    return services.get_ticket(code)


@router.post("/tickets/{code}/personalize", response_model=Ticket)
def personalize(code: str, body: PersonalizeBody):
    return services.personalize_ticket(code, body.holder_name)


@router.post("/tickets/{code}/checkin", response_model=Ticket)
def checkin(code: str):
    return services.checkin_ticket(code)
