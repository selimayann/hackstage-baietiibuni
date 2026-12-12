"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Catalog”."""
from fastapi import APIRouter, Query

from app.core import planets, services
from app.core.errors import NotFound
from app.core.models import ArtistWithEvents, EventDetail, EventSummary, SearchResult

router = APIRouter(tags=["catalog"])


@router.get("/events", response_model=list[EventSummary])
def list_events(
    q: str | None = None,
    date_from: str | None = Query(None, alias="from", description="AAAA-LL-ZZ"),
    date_to: str | None = Query(None, alias="to", description="AAAA-LL-ZZ"),
    location: str | None = None,
    tag: str | None = None,
    planet: str | None = None,
):
    return services.list_events(q=q, date_from=date_from, date_to=date_to, location=location, tag=tag, planet=planet)


@router.get("/planets")
def list_planets() -> dict:
    """WAVEZ 2: galaxia Talaz și planetele ei (festivaluri și concerte mari)."""
    return planets.galaxy()


@router.get("/planets/{slug}")
def get_planet(slug: str) -> dict:
    return planets.get(slug)


@router.get("/events/{slug}", response_model=EventDetail)
def get_event(slug: str):
    e = services.get_event(slug)
    if not e:
        raise NotFound("Evenimentul nu există.")
    return e


@router.get("/artists/{slug}", response_model=ArtistWithEvents)
def get_artist(slug: str):
    a = services.get_artist(slug)
    if not a:
        raise NotFound("Artistul nu există.")
    return a


@router.get("/search", response_model=SearchResult)
def search(q: str = ""):
    return services.search(q)
