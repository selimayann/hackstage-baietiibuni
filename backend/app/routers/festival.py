"""Owner: Onete. Task: docs/team/onete.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, „Ziua festivalului”."""
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core import auth
from app.core.models import Product
from app.festival import store

router = APIRouter(tags=["festival"])

organizer_only = [Depends(auth.require_role("organizer"))]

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


class Zone(BaseModel):
    slug: str
    planet: str
    name: str
    lat: float
    lng: float
    radius_m: int
    # locul pe desen, în procente din lățime (x, size) și din înălțime (y); `size` e raza petei
    x: float
    y: float
    size: float
    level: Level


@router.get("/zones", response_model=list[Zone])
def zones(planet: str = store.PLANET):
    return store.list_zones(planet)


class TransportTrip(BaseModel):
    id: str
    from_: str = Field(alias="from")
    to: str
    departs_at: str
    arrives_at: str
    seats_left: int
    product: Product
    selection: dict[str, str]


class Lodging(BaseModel):
    slug: str
    name: str
    kind: str
    distance_km: float
    price_from: float
    verified: bool
    verified_checks: list[str]
    description: str | None = None


@router.get("/transport/trips", response_model=list[TransportTrip])
def trips(date: str | None = None, from_: str | None = Query(None, alias="from")):
    return store.list_trips(date, from_)


@router.get("/lodging", response_model=list[Lodging])
def lodging():
    return store.list_lodging()
