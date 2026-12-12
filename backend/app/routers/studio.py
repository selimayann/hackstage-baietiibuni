"""Owner: Petru. Task: docs/team/petru.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „AI și studioul artistului”.

Router deja înregistrat în main.py. Logica stă în backend/app/studio/ și backend/app/ai/."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core import auth, services
from app.studio import store

router = APIRouter(tags=["studio"])


def require_artist(user: dict = Depends(auth.require_user)) -> dict:
    """Rol `artist`. Cât timp conturile nu au încă `role` (vine de la Ayan, `require_role`), orice cont logat
    vede studioul artistului demo, ca pagina să poată fi arătată. Când `role` există, doar artiștii intră."""
    role = user.get("role")
    if role is not None and role != "artist":
        raise HTTPException(403, "Studioul e doar pentru conturile de artist.")
    return user


def _artist_slug(user: dict) -> str:
    return user.get("artist_slug") or store.DEFAULT_ARTIST


class BroadcastRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


@router.get("/studio/overview")
def overview(user: dict = Depends(require_artist)) -> dict:
    return store.overview(_artist_slug(user))


@router.get("/studio/insights")
def insights(user: dict = Depends(require_artist)) -> list[dict]:
    return store.insights(_artist_slug(user))


@router.post("/studio/broadcast")
def broadcast(req: BroadcastRequest, user: dict = Depends(require_artist)) -> dict:
    slug = _artist_slug(user)
    artist = services.get_artist(slug) or {}
    try:
        return store.broadcast(slug, artist.get("name") or slug, req.text)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.get("/studio/broadcasts")
def broadcasts(user: dict = Depends(require_artist)) -> list[dict]:
    return store.broadcasts(_artist_slug(user))
