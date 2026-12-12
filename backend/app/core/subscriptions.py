"""Owner: Ayan. Abonamentele fanilor la artiști. Plata e SIMULATĂ: nu se contactează niciun procesator.

Pentru celelalte module:

    from app.core import subscriptions
    subscriptions.is_subscribed(user_id, "luna-valcu")   # are acces la conținutul în premieră?
    subscriptions.subscribers("luna-valcu")              # id-urile abonaților activi
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import insert, select, update

from app.core import db, notifications
from app.core.errors import NotFound
from app.core.store import store

_TIERS: list[dict] = json.loads(
    (Path(__file__).resolve().parent.parent / "data" / "tiers.json").read_text(encoding="utf-8"))["tiers"]


def _artist(slug: str) -> dict:
    artist = store.artists.get(slug)
    if not artist:
        raise NotFound("Artistul nu există.")
    return artist


def tiers(artist_slug: str) -> list[dict]:
    """Nivelurile de abonament ale artistului.

    Sursa e hub-ul artistului (app/community, Robert), ca pagina și abonarea să arate aceleași niveluri.
    Un artist fără hub nu are niveluri, deci nu are abonamente. tiers.json e doar rezerva, dacă modulul lipsește.
    """
    _artist(artist_slug)
    try:
        from app.community import store as community

        found = community.tiers(artist_slug)
    except (ImportError, AttributeError):
        found = _TIERS
    return [{"id": t["id"], "artist_slug": artist_slug, "name": t["name"], "price_month": t["price_month"],
             "perks": list(t.get("perks", []))} for t in found]


def _out(r) -> dict:
    return {"artist_slug": r["artist_slug"], "tier_id": r["tier_id"], "active": bool(r["active"]),
            "since": db.utc(r["since"]).isoformat(timespec="seconds")}


def subscribe(user: dict, artist_slug: str, tier_id: str) -> dict:
    """Abonare cu plată SIMULATĂ. Prima abonare la un artist dă puncte."""
    artist = _artist(artist_slug)
    available = tiers(artist_slug)
    if not available:
        raise NotFound("Artistul nu are încă abonamente.")
    tier = next((t for t in available if t["id"] == tier_id), None)
    if not tier:
        raise NotFound("Nivelul de abonament nu există.")
    s = db.subscriptions
    where = (s.c.user_id == user["id"]) & (s.c.artist_slug == artist_slug)
    with store.engine.begin() as conn:
        row = conn.execute(select(s).where(where)).mappings().first()
        if row:
            values = {"tier_id": tier_id, "active": True}
            if not row["active"]:
                values["since"] = datetime.now(timezone.utc)
            conn.execute(update(s).where(where).values(**values))
        else:
            conn.execute(insert(s).values(user_id=user["id"], artist_slug=artist_slug, tier_id=tier_id,
                                          since=datetime.now(timezone.utc), active=True))
        out = _out(conn.execute(select(s).where(where)).mappings().one())
    if not row:  # doar prima dată: renunțarea urmată de reabonare nu mai dă puncte
        from app.core import points

        points.award(user["id"], "subscription", points.SUBSCRIPTION, f"Te-ai abonat la {artist['name']}")
        notifications.notify(user["id"], "community", f"Ești abonat la {artist['name']}",
                             f"Nivelul {tier['name']}: ai acces la conținutul în premieră.", link=f"/artist/{artist_slug}")
    return out


def unsubscribe(user_id: int, artist_slug: str) -> None:
    s = db.subscriptions
    with store.engine.begin() as conn:
        conn.execute(update(s).where((s.c.user_id == user_id) & (s.c.artist_slug == artist_slug)).values(active=False))


def mine(user_id: int) -> list[dict]:
    s = db.subscriptions
    with store.engine.connect() as conn:
        rows = conn.execute(select(s).where(s.c.user_id == user_id).order_by(s.c.since)).mappings().all()
    return [_out(r) for r in rows]


def is_subscribed(user_id: int | None, artist_slug: str) -> bool:
    if user_id is None:
        return False
    s = db.subscriptions
    with store.engine.connect() as conn:
        return conn.execute(select(s.c.user_id).where(
            s.c.user_id == user_id, s.c.artist_slug == artist_slug, s.c.active)).first() is not None


def subscribers(artist_slug: str) -> list[int]:
    s = db.subscriptions
    with store.engine.connect() as conn:
        return list(conn.execute(select(s.c.user_id).where(s.c.artist_slug == artist_slug, s.c.active)).scalars())
