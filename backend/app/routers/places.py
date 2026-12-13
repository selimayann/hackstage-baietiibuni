"""Owner: Onete. Task: docs/team/onete.md. Contract: docs/API_CONTRACT.md, secțiunea „Locuri, hartă, FAQ și rezervări”."""
from fastapi import APIRouter

from app.content import store
from app.core import services
from app.core.errors import NotFound

router = APIRouter(tags=["places"])


@router.get("/places")
def list_places(category: str | None = None) -> list[dict]:
    return [{k: v for k, v in p.items() if k != "now"} for p in store.list_places(category)]


@router.get("/locations")
def list_locations() -> list[dict]:
    return store.list_locations()


@router.get("/locations/{slug}")
def get_location(slug: str) -> dict:
    location = next((loc for loc in store.list_locations() if loc["slug"] == slug), None)
    if not location:
        raise NotFound("Locația nu există.")
    return {**location, "events": services.list_events(location=slug)}
