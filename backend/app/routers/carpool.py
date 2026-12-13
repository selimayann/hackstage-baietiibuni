"""Owner: Ayan. Drumul cu mașina: carpooling între fani și curse „NIBIRU Certified” (app/core/carpool.py).

Plățile sunt SIMULATE, din portofelul de festival. Documentele șoferului nu se păstrează.
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core import auth, carpool

router = APIRouter(tags=["carpool"])


class VehicleBody(BaseModel):
    plate: str = Field(max_length=12)
    make: str = Field(max_length=40)
    color: str = Field(max_length=20)
    seats: int
    rca_until: str = Field(max_length=10)
    itp_until: str = Field(max_length=10)


class VerifyBody(BaseModel):
    """Poza permisului (imagine) și istoricul din HUB MAI (PDF), ca data URL. Nu se păstrează."""

    licence: str | None = Field(None, max_length=3_400_000)
    history: str | None = Field(None, max_length=4_100_000)
    vehicle: VehicleBody
    declared: bool = False
    demo_case: str | None = Field(None, max_length=20)   # doar cu DEMO_SEED=1: documente de test


class RideBody(BaseModel):
    kind: str = Field(max_length=12)
    direction: str = Field(max_length=4)
    place: str = Field(max_length=40)
    departs_at: str = Field(max_length=40)
    seats: int
    price: float | None = None
    instant: bool = True
    pickup: str | None = Field(None, max_length=80)
    notes: str | None = Field(None, max_length=200)
    prefs: list[str] = Field(default_factory=list, max_length=10)


class BookBody(BaseModel):
    seats: int = 1


class LegBody(BaseModel):
    ride_id: str = Field(max_length=40)
    seats: int


class GroupBody(BaseModel):
    """Locurile unui grup, în una sau mai multe mașini (ride sharing)."""

    legs: list[LegBody] = Field(max_length=8)


class WaitBody(BaseModel):
    direction: str = Field(max_length=4)
    place: str = Field(max_length=40)
    passengers: int
    after: str | None = Field(None, max_length=40)


class BoardBody(BaseModel):
    pin: str = Field(max_length=8)


class DecideBody(BaseModel):
    accept: bool


class RateBody(BaseModel):
    stars: int
    comment: str | None = Field(None, max_length=200)


class ReportBody(BaseModel):
    reason: str = Field(max_length=400)


class CertifyBody(BaseModel):
    approve: bool
    identity: bool = False
    car: bool = False
    contract: bool = False


class ProBody(BaseModel):
    """Dosarul de șofer certificat: patru documente (imagine sau PDF, ca data URL). Nu se păstrează."""

    atestat: str | None = Field(None, max_length=4_100_000)
    cazier: str | None = Field(None, max_length=4_100_000)
    aviz: str | None = Field(None, max_length=4_100_000)
    copie: str | None = Field(None, max_length=4_100_000)
    car_year: int
    itp_on: str = Field(max_length=10)
    demo_case: str | None = Field(None, max_length=20)


class PeakBody(BaseModel):
    kind: str = Field(max_length=10)
    minutes: int = 120


@router.get("/carpool")
def carpool_options(user: dict | None = Depends(auth.optional_user)):
    return carpool.options(user)


@router.post("/carpool/driver/verify")
def carpool_verify(body: VerifyBody, user: dict = Depends(auth.require_user)):
    return carpool.verify(user, body.licence, body.history, body.vehicle.model_dump(), body.declared, body.demo_case)


@router.post("/carpool/driver/certified")
def carpool_apply_certified(body: ProBody, user: dict = Depends(auth.require_user)):
    files = {k: getattr(body, k) for k in carpool.PRO_DOCS}
    return carpool.apply_certified(user, files, body.car_year, body.itp_on, body.demo_case)


@router.get("/carpool/rides")
def carpool_search(kind: str | None = None, direction: str | None = None, place: str | None = None,
                   day: str | None = None, seats: int | None = None, user: dict | None = Depends(auth.optional_user)):
    return carpool.search(user, kind, direction, place, day, seats)


@router.get("/carpool/match")
def carpool_match(direction: str, place: str, passengers: int = 1, after: str | None = None,
                  user: dict | None = Depends(auth.optional_user)):
    return carpool.match(user, direction, place, passengers, after)


@router.post("/carpool/book-group")
def carpool_book_group(body: GroupBody, user: dict = Depends(auth.require_user)):
    return carpool.book_group(user, [leg.model_dump() for leg in body.legs])


@router.post("/carpool/waits")
def carpool_wait(body: WaitBody, user: dict = Depends(auth.require_user)):
    return carpool.request_wait(user, body.direction, body.place, body.passengers, body.after)


@router.delete("/carpool/waits/{wait_id}")
def carpool_cancel_wait(wait_id: str, user: dict = Depends(auth.require_user)):
    return carpool.cancel_wait(user, wait_id)


@router.post("/carpool/rides")
def carpool_publish(body: RideBody, user: dict = Depends(auth.require_user)):
    return carpool.publish(user, body.model_dump())


@router.delete("/carpool/rides/{ride_id}")
def carpool_cancel_ride(ride_id: str, user: dict = Depends(auth.require_user)):
    return carpool.cancel_ride(user, ride_id)


@router.post("/carpool/rides/{ride_id}/book")
def carpool_book(ride_id: str, body: BookBody, user: dict = Depends(auth.require_user)):
    return carpool.book(user, ride_id, body.seats)


@router.post("/carpool/rides/{ride_id}/board")
def carpool_board(ride_id: str, body: BoardBody, user: dict = Depends(auth.require_user)):
    return carpool.board(user, ride_id, body.pin)


@router.post("/carpool/bookings/{booking_id}/board")
def carpool_passenger_board(booking_id: str, user: dict = Depends(auth.require_user)):
    """#311: pasagerul confirmă singur că a urcat; banii ajung la șofer."""
    return carpool.passenger_board(user, booking_id)


@router.post("/carpool/bookings/{booking_id}/decide")
def carpool_decide(booking_id: str, body: DecideBody, user: dict = Depends(auth.require_user)):
    return carpool.decide(user, booking_id, body.accept)


@router.delete("/carpool/bookings/{booking_id}")
def carpool_cancel_booking(booking_id: str, user: dict = Depends(auth.require_user)):
    return carpool.cancel_booking(user, booking_id)


@router.post("/carpool/bookings/{booking_id}/rate")
def carpool_rate(booking_id: str, body: RateBody, user: dict = Depends(auth.require_user)):
    return carpool.rate(user, booking_id, body.stars, body.comment)


@router.post("/carpool/bookings/{booking_id}/report")
def carpool_report(booking_id: str, body: ReportBody, user: dict = Depends(auth.require_user)):
    carpool.report(user, booking_id, body.reason)
    return {"ok": True}


@router.get("/me/carpool")
def carpool_mine(user: dict = Depends(auth.require_user)):
    return carpool.mine(user)


@router.get("/carpool/admin")
def carpool_admin(user: dict = Depends(auth.require_user)):
    return carpool.admin(user)


@router.post("/carpool/admin/drivers/{user_id}/certify")
def carpool_certify(user_id: int, body: CertifyBody, user: dict = Depends(auth.require_user)):
    return carpool.certify(user, user_id, body.approve, body.identity, body.car, body.contract)


@router.post("/carpool/admin/peaks")
def carpool_peak(body: PeakBody, user: dict = Depends(auth.require_user)):
    return carpool.simulate_peak(user, body.kind, body.minutes)
