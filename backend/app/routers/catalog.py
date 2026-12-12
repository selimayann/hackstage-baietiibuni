"""Owner: Ayan. Task: docs/team/ayan.md. Contract: docs/API_CONTRACT.md, secțiunea „Catalog”."""
from fastapi import APIRouter, Depends, Query, Response

from app.core import auth, planets, services
from app.core.errors import NotFound
from app.core.models import ArtistWithEvents, EventDetail, EventSummary, PlanetBody, PlanetPatchBody, SearchResult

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
    """Galaxia și planetele ei (festivaluri și concerte mari), cu tot cu cele făcute de organizatori în editor."""
    return planets.galaxy()


@router.get("/planets/{slug}")
def get_planet(slug: str) -> dict:
    return planets.get(slug)


# Editorul de planete: organizatorii fac planete noi; cine primește una (organizator sau artist) o poate schimba.
_planet_editors = auth.require_role("organizer", "artist")


@router.get("/organizer/planets")
def my_planets(user: dict = Depends(_planet_editors)) -> dict:
    return planets.mine(user)


@router.post("/organizer/planets", status_code=201)
def create_planet(body: PlanetBody, user: dict = Depends(auth.require_role("organizer"))) -> dict:
    return planets.create(user, body.model_dump())


@router.patch("/organizer/planets/{slug}")
def update_planet(slug: str, body: PlanetPatchBody, user: dict = Depends(_planet_editors)) -> dict:
    return planets.update(user, slug, body.model_dump(exclude_unset=True))


@router.delete("/organizer/planets/{slug}", status_code=204)
def delete_planet(slug: str, user: dict = Depends(auth.require_role("organizer"))) -> Response:
    planets.delete(user, slug)
    return Response(status_code=204)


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
