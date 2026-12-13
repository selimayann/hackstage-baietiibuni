"""Owner: Ayan. WAVEZ 2, „găsește-ți oamenii”. Contract: docs/API_CONTRACT.md, partea „WAVEZ 2”.

Regulile sunt în app/core/location.py. `router` stă sub /api. `gate_router` NU: e ruta apelată de plăcile
lui Petru puse în zone, cu aceeași cheie ca poarta (antetul `apikey`).
"""
import hmac
import os

from fastapi import APIRouter, Depends, Header, Response

from app.core import auth, demo, location
from app.core.errors import NotFound, Unauthorized
from app.core.models import (GroupBody, JoinGroupBody, LocationBody, MeetingPointBody, SharingBody,
                             SightingsBody, ZoneSightingBody)

router = APIRouter(tags=["location"])
gate_router = APIRouter(tags=["gate"])


@router.get("/me/location")
def my_location(user: dict = Depends(auth.require_user)) -> dict:
    return location.status(user["id"])


@router.put("/me/location/sharing")
def set_sharing(body: SharingBody, user: dict = Depends(auth.require_user)) -> dict:
    return location.set_sharing(user, body.on)


@router.post("/me/location")
def report_location(body: LocationBody, user: dict = Depends(auth.require_user)) -> dict:
    return location.report(user["id"], body.lat, body.lng, body.accuracy, body.zone, body.at)


@router.get("/people")
def people(user: dict = Depends(auth.require_user)) -> list[dict]:
    demo.refresh_places()  # fără DEMO_SEED nu face nimic
    return location.people_for(user["id"])


@router.post("/location/sightings", status_code=204)
def sightings(body: SightingsBody, user: dict = Depends(auth.require_user)) -> Response:
    """Răspunsul e mereu gol: nu spunem al cui e un cod și nici dacă există."""
    location.sightings(user["id"], body.codes, body.lat, body.lng, body.accuracy, body.zone, body.rssi)
    return Response(status_code=204)


@router.get("/groups")
def groups(user: dict = Depends(auth.require_user)) -> list[dict]:
    return location.groups_of(user["id"])


@router.post("/groups")
def create_group(body: GroupBody, user: dict = Depends(auth.require_user)) -> list[dict]:
    return location.create_group(user, body.name)


@router.post("/groups/join")
def join_group(body: JoinGroupBody, user: dict = Depends(auth.require_user)) -> list[dict]:
    return location.join_group(user, body.code)


@router.delete("/groups/{group_id}/members/me")
def leave_group(group_id: str, user: dict = Depends(auth.require_user)) -> list[dict]:
    return location.leave_group(user["id"], group_id)


@router.put("/groups/{group_id}/meeting-point")
def set_meeting_point(group_id: str, body: MeetingPointBody, user: dict = Depends(auth.require_user)) -> list[dict]:
    return location.set_meeting_point(user, group_id, body.zone, body.lat, body.lng, body.note)


@router.delete("/groups/{group_id}/meeting-point")
def clear_meeting_point(group_id: str, user: dict = Depends(auth.require_user)) -> list[dict]:
    return location.clear_meeting_point(user["id"], group_id)


@gate_router.post("/rest/v1/zone_sightings", status_code=201, include_in_schema=False)
def zone_sighting(body: ZoneSightingBody, apikey: str | None = Header(default=None)) -> Response:
    """O placă pusă într-o zonă a văzut o brățară. Poate doar să adauge; nu întoarce nimic."""
    expected = os.environ.get("GATE_API_KEY", "").strip()
    if not expected:  # fără cheie configurată, ruta e oprită
        raise NotFound("Ruta nu există.")
    if not apikey or not hmac.compare_digest(apikey.strip().encode(), expected.encode()):
        raise Unauthorized("Cheia lipsește sau nu e bună.")
    location.zone_sighting(body.fan_name, body.zone)
    return Response(status_code=201)
