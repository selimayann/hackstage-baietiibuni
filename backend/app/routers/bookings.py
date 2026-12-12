"""Owner: Onete. Task: docs/team/onete.md. Contract: docs/API_CONTRACT.md, secțiunea „Locuri, hartă, FAQ și rezervări”."""
from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.content import store
from app.core.models import Product

router = APIRouter(tags=["bookings"])


class NightAvailability(BaseModel):
    date: str
    qty_left: int
    price: float


class CampingOption(BaseModel):
    product: Product
    capacity: int
    availability: list[NightAvailability]


class BookableSlot(BaseModel):
    sku: str
    date: str
    time: str
    qty_left: int
    price: float
    product: Product


@router.get("/camping/availability", response_model=list[CampingOption])
def camping(
    date_from: str = Query(alias="from", description="AAAA-LL-ZZ"),
    date_to: str = Query(alias="to", description="AAAA-LL-ZZ"),
    guests: int = 2,
):
    return store.camping_availability(date_from, date_to, guests)


@router.get("/tables/availability", response_model=list[BookableSlot])
def tables(date: str):
    return store.slot_availability("table", date)


@router.get("/padel/availability", response_model=list[BookableSlot])
def padel(date: str):
    return store.slot_availability("padel", date)
