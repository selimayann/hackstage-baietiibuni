"""Owner: Robert. Logica comunității WAVEZ: hub-ul artistului, urmăriri, feed, like-uri, calendarul unic, „Vreau concert aici”.

Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „Comunitate”. Datele de pornire: app/data/community.json.

Depinde de modulele lui Ayan din app/core (docstore, subscriptions, points). Până apar, mergem pe un fallback:
urmăririle, like-urile și voturile stau în memorie (se pierd la repornire), nimeni nu e abonat, iar punctele nu se acordă.
Când apar, sunt folosite automat, fără alte schimbări aici.

Funcțiile publice folosite de studioul lui Petru: followers(), demand(), posts(). Plus tiers(), pentru abonările lui Ayan.
"""
from __future__ import annotations

import json
import logging
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.core.errors import Conflict, Invalid, NotFound
from app.core.store import store as core

log = logging.getLogger(__name__)
_DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "community.json"
_RESORT = {"city": "Stațiunea VALURI", "country": "România"}

# ------------------------------------------------------------------ date de pornire

_START = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
_seed: dict[str, dict] = json.loads(_DATA_FILE.read_text(encoding="utf-8"))["artists"]
for _slug in _seed:
    if _slug not in core.artists:
        raise ValueError(f"community.json: artistul '{_slug}' nu există în events.json")


def _hours(h: float | None) -> datetime | None:
    return None if h is None else _START + timedelta(hours=h)


_posts: dict[str, dict] = {}
for _slug, _a in _seed.items():
    for _p in _a["posts"]:
        published = _START + timedelta(hours=_p["offset_h"])
        _posts[_p["id"]] = {
            "id": _p["id"],
            "artist_slug": _slug,
            "kind": _p["kind"],
            "title": _p["title"],
            "body": _p["body"],
            "media_url": _p.get("media_url"),
            "published_at": published,
            "early_access_until": published + timedelta(hours=_p["early_access_h"]) if _p.get("early_access_h") else None,
            "starts_at": _hours(_p.get("starts_in_h")),
            # like-uri „de dinainte” ca hub-ul să nu pară gol; deterministe după id
            "base_likes": 40 + sum(map(ord, _p["id"])) % 400,
        }

# toate orașele cunoscute (cerere + turneu), ca un vot nou să aibă coordonate
_cities: dict[str, dict] = {}
for _a in _seed.values():
    for _c in _a["demand"] + _a["tour"]:
        _cities.setdefault(_c["city"].casefold(), {k: _c[k] for k in ("city", "country", "lat", "lng")})

# ------------------------------------------------------------------ persistență (docstore al lui Ayan sau memorie)

_lock = threading.RLock()
_mem: dict[str, dict[str, dict]] = {}


def _docstore():
    try:
        from app.core import docstore  # type: ignore[attr-defined]

        return docstore
    except ImportError:
        return None


def _put(coll: str, key: str, value: dict) -> None:
    ds = _docstore()
    if ds:
        ds.put(f"community.{coll}", key, value)
    else:
        with _lock:
            _mem.setdefault(coll, {})[key] = value


def _get(coll: str, key: str) -> dict | None:
    ds = _docstore()
    if ds:
        return ds.get(f"community.{coll}", key)
    return _mem.get(coll, {}).get(key)


def _find(coll: str, **eq) -> list[dict]:
    ds = _docstore()
    if ds:
        return ds.find(f"community.{coll}", **eq)
    with _lock:
        return [v for v in _mem.get(coll, {}).values() if all(v.get(k) == x for k, x in eq.items())]


def _delete(coll: str, key: str) -> None:
    ds = _docstore()
    if ds:
        ds.delete(f"community.{coll}", key)
    else:
        with _lock:
            _mem.get(coll, {}).pop(key, None)


def _is_subscribed(user: dict | None, artist_slug: str) -> bool:
    if not user:
        return False
    if user.get("artist_slug") == artist_slug:  # artistul își vede propriile postări
        return True
    try:
        from app.core import subscriptions  # type: ignore[attr-defined]
    except ImportError:
        return False
    return bool(subscriptions.is_subscribed(user["id"], artist_slug))


def _award(user_id: int, reason: str, amount: int, description: str) -> None:
    try:
        from app.core import points  # type: ignore[attr-defined]
    except ImportError:
        log.info("puncte neacordate (app.core.points lipsește): %s %s %s", user_id, reason, amount)
        return
    points.award(user_id, reason, amount, description)


# ------------------------------------------------------------------ ajutoare

def _iso(d: datetime | None) -> str | None:
    return d.isoformat(timespec="seconds") if d else None


def _artist(slug: str) -> dict:
    a = core.artists.get(slug)
    if not a:
        raise NotFound("Artistul nu există.")
    return a


def _post_out(p: dict, user: dict | None, *, unlocked: bool = False) -> dict:
    now = datetime.now(timezone.utc)
    in_premiere = p["early_access_until"] is not None and p["early_access_until"] > now
    locked = in_premiere and not unlocked and not _is_subscribed(user, p["artist_slug"])
    likes = _find("likes", post_id=p["id"])
    return {
        "id": p["id"],
        "artist_slug": p["artist_slug"],
        "artist_name": core.artists[p["artist_slug"]]["name"],
        "kind": p["kind"],
        "title": p["title"],
        # lacătul se aplică aici, în backend: cine nu e abonat nu primește conținutul
        "body": "" if locked else p["body"],
        "media_url": None if locked else p["media_url"],
        "published_at": _iso(p["published_at"]),
        "early_access_until": _iso(p["early_access_until"]),
        "locked": locked,
        "starts_at": _iso(p["starts_at"]),
        "likes": p["base_likes"] + len(likes),
        "liked": bool(user) and any(lk["user_id"] == user["id"] for lk in likes),
        "comments_count": len(_find("comments", post_id=p["id"])),
    }


def _artist_posts(slug: str) -> list[dict]:
    return sorted((p for p in _posts.values() if p["artist_slug"] == slug), key=lambda p: p["published_at"], reverse=True)


# ------------------------------------------------------------------ interfața publică

def followers(artist_slug: str) -> list[int]:
    """Id-urile conturilor care urmăresc artistul (pentru studioul lui Petru)."""
    return [f["user_id"] for f in _find("follows", artist_slug=artist_slug)]


def follower_count(artist_slug: str) -> int:
    return _seed.get(artist_slug, {}).get("base_followers", 0) + len(followers(artist_slug))


def is_following(user: dict | None, artist_slug: str) -> bool:
    return bool(user) and _get("follows", f"{user['id']}:{artist_slug}") is not None


def follow(user: dict, artist_slug: str, on: bool) -> dict:
    _artist(artist_slug)
    key = f"{user['id']}:{artist_slug}"
    if on:
        _put("follows", key, {"user_id": user["id"], "artist_slug": artist_slug, "since": _iso(datetime.now(timezone.utc))})
    else:
        _delete("follows", key)
    return {"following": on, "followers": follower_count(artist_slug)}


def tiers(artist_slug: str) -> list[dict]:
    """Nivelurile de abonament ale artistului (din community.json). Ayan le poate folosi la `/artists/{slug}/tiers`."""
    return [{**t, "artist_slug": artist_slug} for t in _seed.get(artist_slug, {}).get("tiers", [])]


def posts(artist_slug: str) -> list[dict]:
    """Postările artistului, cu likes și comments_count, fără lacăt (pentru studioul lui Petru)."""
    return [_post_out(p, None, unlocked=True) for p in _artist_posts(artist_slug)]


def get_post(post_id: str, user: dict | None) -> dict:
    p = _posts.get(post_id)
    if not p:
        raise NotFound("Postarea nu există.")
    return _post_out(p, user)


def like(post_id: str, user: dict) -> dict:
    if post_id not in _posts:
        raise NotFound("Postarea nu există.")
    key = f"{user['id']}:{post_id}"
    if _get("likes", key):
        _delete("likes", key)
    else:
        _put("likes", key, {"user_id": user["id"], "post_id": post_id})
    return get_post(post_id, user)


def feed(user: dict) -> list[dict]:
    """Postările artiștilor urmăriți, cele mai noi primele. Listă goală dacă omul nu urmărește pe nimeni."""
    slugs = {f["artist_slug"] for f in _find("follows", user_id=user["id"])}
    mine = [p for p in _posts.values() if p["artist_slug"] in slugs]
    return [_post_out(p, user) for p in sorted(mine, key=lambda p: p["published_at"], reverse=True)]


def recommended_artists() -> list[str]:
    """Artiștii cu hub, cei mai urmăriți primii (pentru feed-ul gol)."""
    return sorted(_seed, key=follower_count, reverse=True)


def tour(artist: str | None = None, date_from: str | None = None, date_to: str | None = None) -> list[dict]:
    """Calendarul unic: concertele de pe WAVEZ și cele din alte orașe, sortate după dată."""
    if artist:
        _artist(artist)
    coords = _location_coords()
    out: list[dict] = []
    for e in core.events.values():
        for slug in e["artists"]:
            if artist and slug != artist:
                continue
            lat, lng = coords.get(e["location_slug"], (44.37, 28.71))
            out.append({
                "id": f"wavez-{e['slug']}-{slug}", "artist_slug": slug, "artist_name": core.artists[slug]["name"],
                **_RESORT, "venue": e["location_name"], "date": e["starts_at"], "lat": lat, "lng": lng,
                "event_slug": e["slug"], "ticket_url": None,
            })
    for slug, a in _seed.items():
        if artist and slug != artist:
            continue
        for i, t in enumerate(a["tour"]):
            out.append({
                "id": f"tur-{slug}-{i}", "artist_slug": slug, "artist_name": core.artists[slug]["name"],
                "city": t["city"], "country": t["country"], "venue": t["venue"], "date": t["date"], "lat": t["lat"], "lng": t["lng"],
                # link fictiv: domeniul example.com e rezervat pentru exemple
                "event_slug": None, "ticket_url": f"https://example.com/bilete/{slug}/{i + 1}",
            })
    day = lambda d: datetime.fromisoformat(d).date().isoformat()  # noqa: E731
    out = [t for t in out if (not date_from or day(t["date"]) >= date_from) and (not date_to or day(t["date"]) <= date_to)]
    return sorted(out, key=lambda t: datetime.fromisoformat(t["date"]))


def _location_coords() -> dict[str, tuple[float, float]]:
    try:  # locațiile sunt ale lui Onete
        from app.content import store as content

        return {loc["slug"]: (loc["lat"], loc["lng"]) for loc in content.list_locations()}
    except Exception:  # noqa: BLE001 - fără coordonate, folosim centrul stațiunii
        return {}


def demand(artist_slug: str, user: dict | None = None) -> list[dict]:
    """„Vreau concert aici”: voturile pe orașe, cele mai cerute primele. `voted` doar cu `user`."""
    _artist(artist_slug)
    rows: dict[str, dict] = {}
    for d in _seed.get(artist_slug, {}).get("demand", []):
        rows[d["city"].casefold()] = {**{k: d[k] for k in ("city", "country", "lat", "lng")}, "votes": d["votes"]}
    for v in _find("votes", artist_slug=artist_slug):
        c = rows.setdefault(v["city"].casefold(), {**_cities[v["city"].casefold()], "votes": 0})
        c["votes"] += 1
    mine = {v["city"].casefold() for v in _find("votes", artist_slug=artist_slug, user_id=user["id"])} if user else set()
    out = [{**c, "voted": key in mine} if user else c for key, c in rows.items()]
    return sorted(out, key=lambda c: -c["votes"])


def vote(artist_slug: str, city: str, user: dict) -> list[dict]:
    _artist(artist_slug)
    c = _cities.get(city.strip().casefold())
    if not c:
        raise Invalid("Nu cunoaștem orașul ăsta. Alege unul din listă.")
    key = f"{user['id']}:{artist_slug}:{c['city'].casefold()}"
    if _get("votes", key):
        raise Conflict(f"Ai votat deja pentru {c['city']}.")
    _put("votes", key, {"user_id": user["id"], "artist_slug": artist_slug, "city": c["city"]})
    _award(user["id"], "demand_vote", 10, f"Vot „Vreau concert aici”: {core.artists[artist_slug]['name']}, {c['city']}")
    return demand(artist_slug, user)


def cities() -> list[dict]:
    """Orașele în care se poate vota."""
    return sorted(_cities.values(), key=lambda c: c["city"])


def hub(artist_slug: str, user: dict | None) -> dict:
    a = _artist(artist_slug)
    return {
        "artist": {k: a.get(k) for k in ("slug", "name", "image_url", "bio", "genres")},
        "followers": follower_count(artist_slug),
        "following": is_following(user, artist_slug),
        "subscribed": _is_subscribed(user, artist_slug),
        "tiers": tiers(artist_slug),
        "posts": [_post_out(p, user) for p in _artist_posts(artist_slug)],
        "tour": tour(artist=artist_slug),
        "demand": demand(artist_slug, user),
    }
