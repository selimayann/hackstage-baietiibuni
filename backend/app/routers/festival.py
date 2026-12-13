"""Owner: Onete. Task: docs/team/onete.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, „Ziua festivalului”."""
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.content import store as content
from app.core import auth
from app.core.models import Product
from app.festival import stands, store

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


class GateBuses(BaseModel):
    minutes: int
    count: int
    people: int


class GateQueue(BaseModel):
    slug: str  # și locul de pe hartă (Place.slug)
    name: str
    aliases: list[str]  # alte nume ale porții, de exemplu cel trimis de placă: „Poarta 1”
    wait_minutes: int
    forecast_minutes: int  # așteptarea de peste 15 minute
    level: Literal["ok", "busy", "crowded"]
    better: str | None = None  # slug-ul porții libere, când aici e coadă
    # doar pentru organizator
    queue: int | None = None
    lanes: int | None = None
    extra_lanes: int | None = None
    per_minute: int | None = None
    buses: list[GateBuses] | None = None


class CurvePoint(BaseModel):
    density: float
    density_without: float


class CrowdOffer(BaseModel):
    id: str
    from_zone: str
    from_name: str
    to_zone: str
    to_name: str
    percent: int
    active: bool
    minutes_left: int
    density: float  # zona plină, acum
    density_without: float  # cât ar fi fost fără ofertă, în simulare
    curve: list[CurvePoint] | None = None  # doar la cea mai nouă: un punct pe minut, de la începutul scenariului


class LiveStatus(BaseModel):
    updated_at: str
    temperature_c: float
    zones: list[CrowdZone]
    alerts: list[SafetyAlert]
    gates: list[GateQueue]
    to_enter: int | None = None  # doar pentru organizator
    offers: list[CrowdOffer] | None = None  # doar pentru organizator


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


class StandProduct(BaseModel):
    slug: str
    name: str
    adults_only: bool = False


class Stand(BaseModel):
    slug: str  # și locul de pe hartă (Place.slug)
    name: str
    map_xy: tuple[float, float]
    products: list[str]
    source: Literal["orders", "payments", "none"]  # de unde știm coada
    level: Literal["ok", "busy", "crowded", "unknown"]
    wait_minutes: int | None  # doar din comenzi; plățile nu spun minutele
    pending: int | None  # comenzi în așteptare
    growth: float  # cu câte minute crește coada pe minut
    expected: int  # minutele cu care o comparăm cu celelalte, cu tot cu nesiguranța
    area: Level  # cât de plin e în jur, indiferent de coadă


class StandsNow(BaseModel):
    """Ce se vinde și cât se stă la coadă acum (simulat). Harta adună drumul și alege standul."""
    products: list[StandProduct]
    stands: list[Stand]


@router.get("/stands", response_model=StandsNow)
def stands_now():
    return {"products": content.list_products(), "stands": stands.list_stands()}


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
