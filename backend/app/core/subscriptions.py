"""Owner: Ayan. Abonarea fanilor la artiști. E GRATUITĂ (decizia lui Ayan, 13 dec): un singur nivel, fără preț și fără
niciun pas de plată. Ce contează e dacă omul e abonat sau nu: beneficiile (postările în premieră, presale, recompensele
pentru abonați) sunt doar ale abonaților.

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


FREE_NAME = "Abonat"


def free(found: list[dict], artist_slug: str) -> list[dict]:
    """Nivelurile din date (care aveau prețuri: Fan, Superfan) strânse într-unul singur, gratuit, cu toate beneficiile.

    Id-ul rămâne al primului nivel, ca abonările făcute înainte să rămână valabile. Lista goală rămâne goală:
    un artist fără hub nu are abonare.
    """
    if not found:
        return []
    perks: list[str] = []
    for t in found:
        for perk in t.get("perks", []):
            if perk not in perks and not perk.lower().startswith("tot ce are"):
                perks.append(perk)
    return [{"id": found[0]["id"], "artist_slug": artist_slug, "name": FREE_NAME, "price_month": 0, "perks": perks}]


def tiers(artist_slug: str) -> list[dict]:
    """Abonarea artistului: o listă cu un singur nivel, gratuit (`price_month` 0), sau goală dacă artistul nu are hub.

    Rămâne o listă (și ruta `/artists/{slug}/tiers`) ca paginile care o citesc să meargă neschimbate. Beneficiile vin
    din hub-ul artistului (app/community, Robert); tiers.json e doar rezerva, dacă modulul lipsește.
    """
    _artist(artist_slug)
    try:
        from app.community import store as community

        found = community.tiers(artist_slug)
    except (ImportError, AttributeError):
        found = _TIERS
    return free(found, artist_slug)


def _out(r) -> dict:
    tier_id = r["tier_id"]
    try:  # abonările vechi (Fan, Superfan) apar ca abonarea de acum, cea gratuită
        tier_id = tiers(r["artist_slug"])[0]["id"]
    except (NotFound, IndexError):
        pass
    return {"artist_slug": r["artist_slug"], "tier_id": tier_id, "active": bool(r["active"]),
            "since": db.utc(r["since"]).isoformat(timespec="seconds")}


def subscribe(user: dict, artist_slug: str, tier_id: str | None = None) -> dict:
    """Abonare gratuită, fără niciun pas de plată. Prima abonare la un artist dă puncte.

    `tier_id` nu mai alege nimic (există un singur nivel): e primit doar ca o aplicație deschisă dinainte să nu dea eroare.
    """
    artist = _artist(artist_slug)
    available = tiers(artist_slug)
    if not available:
        raise NotFound("Artistul nu are încă abonare.")
    tier = available[0]
    tier_id = tier["id"]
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
                             "Abonarea e gratuită: ai acces la conținutul în premieră și la beneficiile abonaților.",
                             link=f"/artist/{artist_slug}")
    return out


def unsubscribe(user_id: int, artist_slug: str) -> None:
    s = db.subscriptions
    with store.engine.begin() as conn:
        conn.execute(update(s).where((s.c.user_id == user_id) & (s.c.artist_slug == artist_slug)).values(active=False))
    # abonarea ține locul urmăririi: cine renunță nu mai rămâne nici „urmăritor” de dinainte (n-ar avea de unde să oprească)
    try:
        from app.community import store as community

        community.follow({"id": user_id}, artist_slug, False)
    except Exception:  # hub-ul lipsește sau artistul nu mai există: abonarea e oricum oprită
        pass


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
