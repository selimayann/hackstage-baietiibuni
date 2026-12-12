"""Owner: Onete. Task: docs/team/onete.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, „Ziua festivalului”."""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core import auth
from app.festival import store

router = APIRouter(tags=["festival"])

# Rolurile vin de la Ayan. Cât timp `require_role` lipsește, rutele organizatorului sunt deschise; se închid singure când apare.
organizer_only = [Depends(auth.require_role("organizer"))] if hasattr(auth, "require_role") else []

Level = Literal["ok", "busy", "crowded", "danger"]


class CrowdZone(BaseModel):
    slug: str
    name: str
    lat: float
    lng: float
    capacity: int
    people: int
    density: float
    level: Level
    trend: Literal["up", "down", "steady"]
    forecast_density: float | None = None
    forecast_level: Level | None = None


class SafetyAlert(BaseModel):
    id: str
    kind: Literal["crowd", "heat", "medical"]
    severity: Literal["info", "warning", "critical"]
    zone_slug: str | None = None
    title: str
    body: str
    predicted_for: str
    created_at: str


class LiveStatus(BaseModel):
    updated_at: str
    temperature_c: float
    zones: list[CrowdZone]
    alerts: list[SafetyAlert]


class Simulation(BaseModel):
    scenario: Literal["normal", "surge", "heat"]


@router.get("/live", response_model=LiveStatus, response_model_exclude_none=True)
def live():
    return store.live_status()


@router.get("/organizer/live", response_model=LiveStatus, dependencies=organizer_only)
def organizer_live():
    return store.organizer_status()


@router.post("/organizer/simulate", response_model=LiveStatus, dependencies=organizer_only)
def simulate(body: Simulation):
    return store.simulate(body.scenario)
