"""Owner: Ayan. Task: docs/team/ayan.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”:
„Familie, brățară, poartă și notificări”.

`router` stă sub /api. `gate_router` NU: e ruta pe care o apelează poarta lui Petru (ESP32), cu formatul fix
din firmware (hardware/README.md, secțiunea 7.1).
"""
import hmac
import os

from fastapi import APIRouter, Depends, Header, Response
from fastapi.responses import StreamingResponse

from app.core import auth, family, notifications
from app.core.errors import NotFound, Unauthorized
from app.core.models import GateEventBody, JoinFamilyBody, ReadNotificationsBody, WristbandBody

router = APIRouter(tags=["family"])
gate_router = APIRouter(tags=["gate"])


# ------------------------------------------------ familie


@router.get("/family")
def list_family(user: dict = Depends(auth.require_user)) -> list[dict]:
    return family.members(user["id"])


@router.post("/family/invite")
def create_invite(user: dict = Depends(auth.require_user)) -> dict:
    return family.create_invite(user)


@router.post("/family/join")
def join_family(body: JoinFamilyBody, user: dict = Depends(auth.require_user)) -> list[dict]:
    return family.join(user, body.code)


@router.delete("/family/{user_id}")
def remove_member(user_id: int, user: dict = Depends(auth.require_user)) -> list[dict]:
    return family.remove(user["id"], user_id)


@router.get("/family/{child_id}/events")
def child_events(child_id: int, user: dict = Depends(auth.require_user)) -> list[dict]:
    return family.child_events(user["id"], child_id)


# ------------------------------------------------ brățara


@router.get("/me/gate_events")
def my_gate_events(user: dict = Depends(auth.require_user)) -> list[dict]:
    """Trecerile prin poartă ale contului logat (fiecare fan își vede propriul istoric)."""
    return family.events_of(user["id"])


@router.get("/me/wristband")
def get_wristband(user: dict = Depends(auth.require_user)) -> dict | None:
    return family.get_wristband(user["id"])


@router.post("/me/wristband")
def set_wristband(body: WristbandBody, user: dict = Depends(auth.require_user)) -> dict:
    return family.set_wristband(user["id"], body.display_name, rfid_uid=body.rfid_uid)


# ------------------------------------------------ notificări


@router.get("/me/notifications")
def list_notifications(user: dict = Depends(auth.require_user)) -> list[dict]:
    return notifications.list_for(user["id"])


@router.get("/me/notifications/stream")
async def notifications_stream(user: dict = Depends(auth.require_user)):
    """Notificările noi, pe loc (SSE). Lista completă rămâne la GET /me/notifications."""
    notifications.check_stream_capacity(user["id"])
    return StreamingResponse(
        notifications.stream(user["id"]), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/me/notifications/read")
def read_notifications(body: ReadNotificationsBody | None = None, user: dict = Depends(auth.require_user)) -> dict:
    notifications.mark_read(user["id"], body.ids if body else None)
    return {"ok": True}


# ------------------------------------------------ poarta


@router.get("/organizer/gate")
def gate_overview(_: dict = Depends(auth.require_role("organizer"))) -> dict:
    return family.overview()


@gate_router.post("/rest/v1/gate_events", status_code=201, include_in_schema=False)
def gate_event(body: GateEventBody, apikey: str | None = Header(default=None)) -> Response:
    """Ruta apelată de ESP32. Poate doar să adauge un eveniment; nu întoarce nimic."""
    expected = os.environ.get("GATE_API_KEY", "").strip()
    if not expected:  # fără cheie configurată, poarta e oprită
        raise NotFound("Ruta nu există.")
    if not apikey or not hmac.compare_digest(apikey.strip().encode(), expected.encode()):
        raise Unauthorized("Cheia porții lipsește sau nu e bună.")
    family.record_event(body.fan_name, body.event, body.gate)
    return Response(status_code=201)
