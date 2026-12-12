"""Owner: Petru. Task: docs/team/petru.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „AI și studioul artistului”.

Router deja înregistrat în main.py. Logica stă în backend/app/studio/ și backend/app/ai/."""
import os

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core import auth, services
from app.ai import moderation
from app.studio import store

router = APIRouter(tags=["studio"])


def _studio_demo() -> bool:
    """STUDIO_DEMO=1 deschide doar citirea studioului artistului demo, pentru orice cont logat (#67)."""
    return os.environ.get("STUDIO_DEMO", "0") == "1"


def require_artist(user: dict = Depends(auth.require_user)) -> dict:
    """Doar un cont cu rolul `artist` și cu `artist_slug`. Folosit la tot ce scrie (broadcast)."""
    if user.get("role") != "artist" or not user.get("artist_slug"):
        raise HTTPException(403, "Studioul e doar pentru conturile de artist.")
    return user


def artist_or_demo(user: dict = Depends(auth.require_user)) -> str:
    """Pentru rutele care doar citesc: slug-ul artistului; cu STUDIO_DEMO=1, al artistului demo pentru oricine."""
    if user.get("role") == "artist" and user.get("artist_slug"):
        return user["artist_slug"]
    if _studio_demo():
        return store.DEFAULT_ARTIST
    raise HTTPException(403, "Studioul e doar pentru conturile de artist.")


class BroadcastRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


@router.get("/studio/overview")
def overview(slug: str = Depends(artist_or_demo)) -> dict:
    return store.overview(slug)


@router.get("/studio/insights")
def insights(slug: str = Depends(artist_or_demo)) -> list[dict]:
    return store.insights(slug)


@router.post("/studio/broadcast")
def broadcast(req: BroadcastRequest, user: dict = Depends(require_artist)) -> dict:
    slug = user["artist_slug"]
    artist = services.get_artist(slug) or {}
    try:
        return store.broadcast(slug, artist.get("name") or slug, req.text)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.get("/studio/broadcasts")
def broadcasts(slug: str = Depends(artist_or_demo)) -> list[dict]:
    return store.broadcasts(slug)


@router.get("/studio/summary")
def summary(user: dict = Depends(auth.require_user), artist_slug: str = Depends(artist_or_demo)) -> dict:
    """Rezumatul zilei (P3): generat o dată pe zi; artistul îl primește și ca notificare."""
    name = (services.get_artist(artist_slug) or {}).get("name") or artist_slug
    is_artist = user.get("role") == "artist" and user.get("artist_slug") == artist_slug
    return store.daily_summary(artist_slug, name, user["id"] if is_artist else None)


@router.get("/me/gate_events")
def my_gate_events(user: dict = Depends(auth.require_user)) -> list[dict]:
    """Istoricul propriu al fanului la poartă (GDPR: fiecare își vede trecerile). Fallback până îl mută Ayan în family.py."""
    from app.core import family  # Ayan

    return family.events_of(user["id"])


class ModerationRequest(BaseModel):
    text: str = Field(..., max_length=moderation.MAX_CHARS)


@router.post("/moderation/check")
def moderation_check(body: ModerationRequest, user: dict = Depends(auth.require_user)) -> dict:
    """`ModerationResult`, pentru previzualizare în formulare. Doar cu cont (apel la AI), limită 30/min în ratelimit."""
    return moderation.check(body.text)
