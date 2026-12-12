"""Owner: Robert. Task: docs/team/robert.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „Comunitate”.

Rutele subțiri; logica stă în app/community/store.py. Router înregistrat deja în main.py (prefix /api).
P1: hub, urmărire, feed, postare, like, calendarul unic, „Vreau concert aici”. Comentariile, clipurile și postarea artistului vin în P2.
"""
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.community import store
from app.core import auth

router = APIRouter(tags=["community"])


class VoteRequest(BaseModel):
    city: str = Field(min_length=1, max_length=80)


@router.get("/artists/{slug}/hub")
def artist_hub(slug: str, user: dict | None = Depends(auth.optional_user)):
    """public. Artistul, urmăritori, postări (cu lacăt pentru cine nu e abonat), turneu, cererea pe orașe, abonamente."""
    return store.hub(slug, user)


@router.post("/artists/{slug}/follow")
def follow(slug: str, user: dict = Depends(auth.require_user)):
    return store.follow(user, slug, True)


@router.delete("/artists/{slug}/follow")
def unfollow(slug: str, user: dict = Depends(auth.require_user)):
    return store.follow(user, slug, False)


@router.get("/feed")
def feed(user: dict = Depends(auth.require_user)):
    return store.feed(user)


@router.get("/posts/{post_id}")
def get_post(post_id: str, user: dict | None = Depends(auth.optional_user)):
    return store.get_post(post_id, user)


@router.post("/posts/{post_id}/like")
def like(post_id: str, user: dict = Depends(auth.require_user)):
    return store.like(post_id, user)


@router.get("/tour")
def tour(
    artist: str | None = None,
    date_from: str | None = Query(None, alias="from", description="AAAA-LL-ZZ"),
    date_to: str | None = Query(None, alias="to", description="AAAA-LL-ZZ"),
):
    return store.tour(artist=artist, date_from=date_from, date_to=date_to)


@router.get("/artists/{slug}/demand")
def get_demand(slug: str, user: dict | None = Depends(auth.optional_user)):
    return store.demand(slug, user)


@router.post("/artists/{slug}/demand")
def vote(slug: str, body: VoteRequest, user: dict = Depends(auth.require_user)):
    return store.vote(slug, body.city, user)
