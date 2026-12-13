"""Owner: Robert. Task: docs/team/robert.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „Comunitate”.

Rutele subțiri; logica stă în app/community/store.py. Router înregistrat deja în main.py (prefix /api).
P1: hub, urmărire, feed, postare, like, calendarul unic, „Vreau concert aici”.
P2: comentarii și clipuri trecute prin moderare (422 cu explicația dacă sunt oprite), postarea din contul artistului.
"""
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.community import store
from app.core import auth

router = APIRouter(tags=["community"])
# Drum: autobuzele (Robert). Incluse aici până când Ayan le înregistrează în main.py (#276).
from app.buses.routes import router as _buses  # noqa: E402

router.include_router(_buses)


class VoteRequest(BaseModel):
    city: str = Field(min_length=1, max_length=80)


class CommentRequest(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


class ClipRequest(BaseModel):
    artist_slug: str = Field(min_length=1, max_length=80)
    event_slug: str | None = Field(None, max_length=120)
    title: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=8, max_length=300)


class PostRequest(BaseModel):
    kind: Literal["news", "sneak_peek", "listening_party", "behind_scenes", "merch_drop", "question", "poll", "giveaway",
                  "quiz", "slider", "countdown", "event", "meetup", "reactions", "challenge"]
    title: str = Field(min_length=1, max_length=120)
    # la întrebare și sondaj textul e opțional (titlul e întrebarea)
    body: str = Field("", max_length=2000)
    media_url: str | None = Field(None, max_length=300)
    early_access_hours: float | None = Field(None, ge=0, le=168)
    starts_at: str | None = Field(None, max_length=40)
    options: list[str] | None = Field(None, max_length=4)   # sondajul: 2–4 variante
    winners: int | None = Field(None, ge=1, le=10)           # concursul: câți câștigă
    answer: int | None = Field(None, ge=0, le=3)             # quiz-ul: varianta corectă
    emoji: str | None = Field(None, max_length=8)             # sliderul
    event_slug: str | None = Field(None, max_length=80)       # biletele
    place_slug: str | None = Field(None, max_length=80)       # întâlnirea pe hartă
    hashtag: str | None = Field(None, max_length=31)          # provocarea


class SlideRequest(BaseModel):
    value: int = Field(ge=0, le=100)


class ReactRequest(BaseModel):
    emoji: str = Field(min_length=1, max_length=8)


class ChallengeRequest(BaseModel):
    url: str = Field(min_length=8, max_length=300)


class AnswerRequest(BaseModel):
    body: str = Field(min_length=1, max_length=200)


class ShareRequest(BaseModel):
    shared: bool = True
    reply: str | None = Field(None, max_length=200)


class PollVoteRequest(BaseModel):
    option: int = Field(ge=0, le=3)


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


@router.get("/posts/{post_id}/comments")
def get_comments(post_id: str, user: dict | None = Depends(auth.optional_user)):
    return store.comments(post_id, user)


@router.post("/posts/{post_id}/comments")
def add_comment(post_id: str, body: CommentRequest, user: dict = Depends(auth.require_user)):
    """Trece prin moderare. 422 cu explicația în `detail` dacă e oprit."""
    return store.add_comment(post_id, body.body, user)


@router.post("/artists/{slug}/posts")
def create_post(slug: str, body: PostRequest, user: dict = Depends(auth.require_role("artist"))):
    return store.create_post(slug, user, **body.model_dump())


@router.get("/clips")
def get_clips(artist: str | None = None):
    """public. Doar clipurile aprobate."""
    return store.clips(artist)


@router.post("/clips")
def add_clip(body: ClipRequest, user: dict = Depends(auth.require_user)):
    """Doar un link. Trece prin moderare; aprobat dă puncte."""
    return store.add_clip(body.artist_slug, body.title, body.url, user, body.event_slug)


# ------------------------------------------------ interacțiunile artist–fani: întrebare anonimă, sondaj, concurs

@router.post("/posts/{post_id}/answers")
def answer(post_id: str, body: AnswerRequest, user: dict = Depends(auth.require_user)):
    """Răspuns anonim la întrebarea artistului (trece prin moderare). Întoarce postarea."""
    return store.answer(post_id, body.body, user)


@router.get("/posts/{post_id}/answers")
def answers(post_id: str, user: dict = Depends(auth.require_role("artist"))):
    """Doar artistul: toate răspunsurile, fără nume, plus cele mai cerute."""
    return store.answers_for_artist(post_id, user)


@router.post("/posts/{post_id}/answers/{answer_id}/share")
def share_answer(post_id: str, answer_id: str, body: ShareRequest, user: dict = Depends(auth.require_role("artist"))):
    """Artistul arată răspunsul pe postare (anonim), cu un răspuns al lui, sau îl ascunde."""
    return store.share_answer(post_id, answer_id, user, shared=body.shared, reply=body.reply)


@router.post("/posts/{post_id}/vote")
def vote_poll(post_id: str, body: PollVoteRequest, user: dict = Depends(auth.require_user)):
    """Un vot de om. 409 dacă ai votat deja. Întoarce postarea, cu rezultatul."""
    return store.vote_poll(post_id, body.option, user)


@router.post("/posts/{post_id}/enter")
def enter_giveaway(post_id: str, user: dict = Depends(auth.require_user)):
    """Participarea la concurs: doar abonații (403 altfel)."""
    return store.enter_giveaway(post_id, user)


@router.post("/posts/{post_id}/draw")
def draw_giveaway(post_id: str, user: dict = Depends(auth.require_role("artist"))):
    """Artistul trage la sorți câștigătorii. O singură dată (409 apoi)."""
    return store.draw_giveaway(post_id, user)


@router.post("/posts/{post_id}/slide")
def slide(post_id: str, body: SlideRequest, user: dict = Depends(auth.require_user)):
    """Sliderul cu emoji: o valoare 0–100 de om (409 la a doua). Media vine după răspuns."""
    return store.slide(post_id, body.value, user)


@router.post("/posts/{post_id}/rsvp")
def rsvp(post_id: str, user: dict = Depends(auth.require_user)):
    """„Amintește-mi” la numărătoarea inversă și „Vin” la întâlnire; a doua apăsare anulează."""
    return store.rsvp(post_id, user)


@router.post("/posts/{post_id}/react")
def react(post_id: str, body: ReactRequest, user: dict = Depends(auth.require_user)):
    """O reacție de om (🔥 ❤️ 😂 😮 😭 🤘); aceeași a doua oară o scoate."""
    return store.react(post_id, body.emoji, user)


@router.post("/posts/{post_id}/challenge")
def enter_challenge(post_id: str, body: ChallengeRequest, user: dict = Depends(auth.require_user)):
    """Provocarea: linkul clipului fanului, prin moderarea clipurilor. 409 la al doilea."""
    return store.enter_challenge(post_id, body.url, user)
