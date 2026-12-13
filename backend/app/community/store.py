"""Owner: Robert. Logica comunității WAVEZ: hub-ul artistului, urmăriri, feed, like-uri, calendarul unic, „Vreau concert aici”,
plus (P2) comentarii și clipuri moderate și postările scrise de artist.

Contract: docs/API_CONTRACT.md, partea „WAVEZ”: „Comunitate”. Datele de pornire: app/data/community.json.

Depinde de modulele lui Ayan din app/core (docstore, subscriptions, points). Până apar, mergem pe un fallback:
urmăririle, like-urile și voturile stau în memorie (se pierd la repornire), nimeni nu e abonat, iar punctele nu se acordă.
Când apar, sunt folosite automat, fără alte schimbări aici.

Funcțiile publice folosite de studioul lui Petru: followers(), demand(), posts(). Plus tiers(), pentru abonările lui Ayan.
"""
from __future__ import annotations

import hashlib
import json
import logging
import threading
import uuid
from urllib.parse import parse_qs, urlparse
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.community import moderation
from app.core.errors import Conflict, CoreError, Forbidden, Invalid, NotFound
from app.core.store import store as core

log = logging.getLogger(__name__)


class Blocked(CoreError):
    """Mesaj oprit de moderare: 422, cu explicația în `detail` (contract)."""

    status = 422


POST_KINDS = ("news", "sneak_peek", "listening_party", "behind_scenes", "merch_drop")

# punctele pentru prima urmărire a unui artist (points.FOLLOW); vezi follow()
FOLLOW_POINTS = True  # testul lui Ayan verifică și soldul cu ele (#145)
_DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "community.json"
_RESORT = {"city": "Costinești", "country": "România"}  # unde e festivalul NIBIRU (#214)

# ------------------------------------------------------------------ date de pornire

_START = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
_BOOT = datetime.now(timezone.utc)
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
            # listening party: piesele albumului (titlu, durata); camera le cântă sincron, din ora de start
            "tracks": _p.get("tracks"),
            # demo: albumul se reia în buclă, ca o cameră să fie „live” oricând (vezi _starts_at)
            "loop": bool(_p.get("loop")),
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
        "starts_at": _iso(_starts_at(p)),
        # listening party: piesele albumului; sneak peek: fragmentul (sub lacăt, ascuns ca și textul)
        "tracks": None if locked else p.get("tracks"),
        "likes": p["base_likes"] + len(likes),
        "liked": bool(user) and any(lk["user_id"] == user["id"] for lk in likes),
        "comments_count": len(_find("comments", post_id=p["id"])),
    }


def _from_doc(d: dict) -> dict:
    """Postare scrisă de artist (salvată în docstore cu date ISO) în forma internă."""
    dt = lambda v: datetime.fromisoformat(v) if v else None  # noqa: E731
    return {**d, "published_at": dt(d["published_at"]), "early_access_until": dt(d.get("early_access_until")),
            "starts_at": dt(d.get("starts_at")), "base_likes": 0}


def _all_posts() -> list[dict]:
    return list(_posts.values()) + [_from_doc(d) for d in _find("posts")]


def _find_post(post_id: str) -> dict:
    p = _posts.get(post_id) or (lambda d: d and _from_doc(d))(_get("posts", post_id))
    if not p:
        raise NotFound("Postarea nu există.")
    return p


def _starts_at(p: dict) -> datetime | None:
    """Ora de start. La un listening party în buclă (demo), ultima reluare a albumului."""
    if not (p.get("loop") and p.get("tracks")):
        return p["starts_at"]
    total = sum(t["duration_s"] for t in p["tracks"])
    since = (datetime.now(timezone.utc) - _BOOT).total_seconds()
    return _BOOT + timedelta(seconds=since - since % total) - timedelta(minutes=2)


def _artist_posts(slug: str) -> list[dict]:
    return sorted((p for p in _all_posts() if p["artist_slug"] == slug), key=lambda p: p["published_at"], reverse=True)


# ------------------------------------------------------------------ interfața publică

def _subscribers(artist_slug: str) -> list[int]:
    try:
        from app.core import subscriptions  # type: ignore[attr-defined]

        return list(subscriptions.subscribers(artist_slug))
    except (ImportError, AttributeError):
        return []


def _subscribed_slugs(user_id: int) -> set[str]:
    try:
        from app.core import subscriptions  # type: ignore[attr-defined]

        return {s["artist_slug"] for s in subscriptions.mine(user_id) if s["active"]}
    except (ImportError, AttributeError):
        return set()


def followers(artist_slug: str) -> list[int]:
    """Fanii artistului (pentru studioul lui Petru și pentru notificări): abonații, plus cei care îl urmăreau dinainte.

    Abonarea e gratuită și ține locul urmăririi (Ayan, 13 dec): butonul „Urmărește” nu mai există în aplicație.
    """
    ids = [f["user_id"] for f in _find("follows", artist_slug=artist_slug)]
    return ids + [u for u in _subscribers(artist_slug) if u not in ids]


def follower_count(artist_slug: str) -> int:
    return _seed.get(artist_slug, {}).get("base_followers", 0) + len(followers(artist_slug))


def is_following(user: dict | None, artist_slug: str) -> bool:
    if not user:
        return False
    return _get("follows", f"{user['id']}:{artist_slug}") is not None or _is_subscribed(user, artist_slug)


def follow(user: dict, artist_slug: str, on: bool) -> dict:
    _artist(artist_slug)
    key = f"{user['id']}:{artist_slug}"
    awarded = 0
    if on:
        _put("follows", key, {"user_id": user["id"], "artist_slug": artist_slug, "since": _iso(datetime.now(timezone.utc))})
        # punctele pentru urmărire, o singură dată pe artist (altfel s-ar strânge urmărind și anulând la rând).
        # Pornite doar după ce testul din tests/test_wavez.py știe de ele (issue la Ayan), ca main să rămână verde.
        # verificarea și marcarea sub același lacăt: două cereri simultane nu dau punctele de două ori
        with _lock:
            first = FOLLOW_POINTS and not _get("follow_points", key)
            if first:
                _put("follow_points", key, {"user_id": user["id"], "artist_slug": artist_slug})
        if first:
            awarded = _points_const("FOLLOW", 5)
            if awarded:
                _award(user["id"], "follow", awarded, f"Urmărești pe {core.artists[artist_slug]['name']}")
    else:
        _delete("follows", key)
    return {"following": on, "followers": follower_count(artist_slug), "points_awarded": awarded}


def _points_const(name: str, default: int) -> int:
    try:
        from app.core import points  # type: ignore[attr-defined]
    except ImportError:
        return 0
    return int(getattr(points, name, default))


def tiers(artist_slug: str) -> list[dict]:
    """Nivelurile de abonament ale artistului (din community.json). Ayan le poate folosi la `/artists/{slug}/tiers`."""
    found = [{**t, "artist_slug": artist_slug} for t in _seed.get(artist_slug, {}).get("tiers", [])]
    try:  # abonarea e gratuită, cu un singur nivel (Ayan, 13 dec): nivelurile cu preț din date se strâng într-unul
        from app.core import subscriptions  # type: ignore[attr-defined]

        return subscriptions.free(found, artist_slug)
    except (ImportError, AttributeError):
        return found


def posts(artist_slug: str) -> list[dict]:
    """Postările artistului, cu likes și comments_count, fără lacăt (pentru studioul lui Petru)."""
    return [_post_out(p, None, unlocked=True) for p in _artist_posts(artist_slug)]


def get_post(post_id: str, user: dict | None) -> dict:
    return _post_out(_find_post(post_id), user)


def like(post_id: str, user: dict) -> dict:
    _find_post(post_id)
    key = f"{user['id']}:{post_id}"
    if _get("likes", key):
        _delete("likes", key)
    else:
        _put("likes", key, {"user_id": user["id"], "post_id": post_id})
    return get_post(post_id, user)


def feed(user: dict) -> list[dict]:
    """Postările artiștilor la care omul e abonat (sau pe care îi urmărea dinainte), cele mai noi primele."""
    slugs = {f["artist_slug"] for f in _find("follows", user_id=user["id"])} | _subscribed_slugs(user["id"])
    mine = [p for p in _all_posts() if p["artist_slug"] in slugs]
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
            lat, lng = coords.get(e["location_slug"], (43.9645, 28.6435))  # Costinești (#214)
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


# ------------------------------------------------------------------ P2: comentarii, clipuri, postarea artistului

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _moderate(text: str) -> None:
    r = moderation.check(text)
    if not r["allowed"]:
        raise Blocked(r.get("reason") or "Mesajul nu respectă regulile comunității.")


def comments(post_id: str, user: dict | None) -> list[dict]:
    """Comentariile, cele mai vechi primele. Pe o postare încă sub lacăt, cine nu e abonat nu le vede."""
    if _post_out(_find_post(post_id), user)["locked"]:
        return []
    rows = sorted(_find("comments", post_id=post_id), key=lambda c: c["created_at"])
    return [{k: c[k] for k in ("id", "post_id", "author_first_name", "body", "created_at")} for c in rows]


def add_comment(post_id: str, body: str, user: dict) -> dict:
    if _post_out(_find_post(post_id), user)["locked"]:
        raise Forbidden("Postarea e încă doar pentru abonați. Abonează-te ca să comentezi.")
    text = body.strip()
    if not text:
        raise Invalid("Scrie un comentariu.")
    _moderate(text)
    c = {"id": uuid.uuid4().hex[:12], "post_id": post_id, "user_id": user["id"],
         "author_first_name": user.get("first_name") or "Fan", "body": text, "created_at": _iso(_now())}
    _put("comments", c["id"], c)
    awarded = 0
    try:
        from app.core import points  # type: ignore[attr-defined]
        amount = int(getattr(points, "COMMENT", 2))
        with _lock:  # două comentarii simultane nu dau punctele de două ori (în același proces; în bază: #issue Ayan)
            if points.award_once_per_day(user["id"], "comment", amount, "Ai comentat la o postare"):
                awarded = amount
    except (ImportError, ValueError):
        pass
    return {**{k: c[k] for k in ("id", "post_id", "author_first_name", "body", "created_at")}, "points_awarded": awarded}


def _clip_out(c: dict) -> dict:
    return {k: c.get(k) for k in ("id", "artist_slug", "event_slug", "author_first_name", "title", "url", "status", "created_at")}


def _seed_clips(artist_slug: str | None) -> list[dict]:
    """Clipurile de demo din community.json, deja aprobate, ca hub-ul să nu fie gol la prezentare."""
    out = []
    for slug, a in _seed.items():
        if artist_slug and slug != artist_slug:
            continue
        for c in a.get("clips", []):
            out.append({**c, "artist_slug": slug, "status": "approved", "created_at": _iso(_START + timedelta(hours=c["offset_h"]))})
    return out


def clips(artist_slug: str | None = None) -> list[dict]:
    """Doar clipurile aprobate, cele mai noi primele."""
    eq = {"status": "approved"} | ({"artist_slug": artist_slug} if artist_slug else {})
    rows = _find("clips", **eq) + _seed_clips(artist_slug)
    return [_clip_out(c) for c in sorted(rows, key=lambda c: c["created_at"], reverse=True)]


def _clean_url(url: str) -> str:
    u = url.strip()
    p = urlparse(u)
    if p.scheme not in ("http", "https") or not p.netloc or len(u) > 300 or any(ch in u for ch in " <>\"\'"):
        raise Invalid("Lipește un link complet, care începe cu https://.")
    return u


def _clip_identity(link: str) -> str:
    """Același clip, oricum ar arăta linkul: fără schemă, www, parametri de urmărire și fragment.
    La YouTube păstrăm doar id-ul clipului (`v=` sau youtu.be/ID)."""
    p = urlparse(link)
    host = p.netloc.casefold().removeprefix("www.").removeprefix("m.")
    path = p.path.rstrip("/")
    if host in ("youtube.com", "music.youtube.com"):
        q = parse_qs(p.query).get("v")
        if q:
            return f"youtube:{q[0]}"
        if path.startswith("/shorts/"):
            return f"youtube:{path.split('/')[2]}"
    if host == "youtu.be":
        return f"youtube:{path.lstrip('/')}"
    return f"{host}{path.casefold()}"


def add_clip(artist_slug: str, title: str, url: str, user: dict, event_slug: str | None = None) -> dict:
    """Doar un link (nu urcăm fișiere). Trece prin moderare; aprobat dă puncte, o singură dată pe link."""
    _artist(artist_slug)
    if event_slug and (event_slug not in core.events or artist_slug not in core.events[event_slug].get("artists", [])):
        raise Invalid("Evenimentul ales nu e al acestui artist.")
    link = _clean_url(url)
    t = title.strip()
    if not t:
        raise Invalid("Dă-i clipului un titlu.")
    key = f"{user['id']}:{hashlib.sha1(_clip_identity(link).encode()).hexdigest()[:20]}"
    if _get("clips", key):
        raise Conflict("Ai trimis deja clipul ăsta.")
    r = moderation.check(f"{t}\n{link}")
    c = {"id": uuid.uuid4().hex[:12], "artist_slug": artist_slug, "event_slug": event_slug, "user_id": user["id"],
         "author_first_name": user.get("first_name") or "Fan", "title": t, "url": link,
         "status": "approved" if r["allowed"] else "rejected", "created_at": _iso(_now())}
    # cel refuzat se păstrează (pentru moderatori), dar nu blochează linkul: omul îl poate retrimite cu alt titlu
    _put("clips", key if r["allowed"] else f"refuzat:{c['id']}", c)
    if not r["allowed"]:
        raise Blocked(r.get("reason") or "Clipul nu respectă regulile comunității.")
    _award_clip(user["id"], t)
    return _clip_out(c)


def _award_clip(user_id: int, title: str) -> bool:
    """Punctele pentru clip se dau cel mult o dată pe zi, ca să nu poată fi strânse cu linkuri la rând."""
    try:
        from app.core import points  # type: ignore[attr-defined]
    except ImportError:
        log.info("puncte neacordate (app.core.points lipsește): %s clip", user_id)
        return False
    return points.award_once_per_day(user_id, "clip", points.CLIP, f"Clip aprobat: {title[:60]}")


def create_post(artist_slug: str, user: dict, *, kind: str, title: str, body: str, media_url: str | None = None,
                early_access_hours: float | None = None, starts_at: str | None = None) -> dict:
    """Postare nouă, doar din contul artistului. Urmăritorii primesc o notificare."""
    if user.get("role") != "artist" or user.get("artist_slug") != artist_slug:
        raise Forbidden("Doar contul artistului poate posta aici.")
    _artist(artist_slug)
    if kind not in POST_KINDS:
        raise Invalid("Tip de postare necunoscut.")
    if not title.strip() or not body.strip():
        raise Invalid("Postarea are nevoie de titlu și text.")
    start = None
    if kind == "listening_party":
        try:
            start = datetime.fromisoformat(starts_at) if starts_at else None
        except ValueError:
            start = None
        if not start:
            raise Invalid("Listening party-ul are nevoie de ora de început.")
        if start.tzinfo is None:
            start = start.replace(tzinfo=timezone.utc)
    now = _now()
    d = {"id": f"p-{uuid.uuid4().hex[:10]}", "artist_slug": artist_slug, "kind": kind, "title": title.strip(),
         "body": body.strip(), "media_url": _clean_url(media_url) if media_url else None, "published_at": _iso(now),
         "early_access_until": _iso(now + timedelta(hours=early_access_hours)) if early_access_hours else None,
         "starts_at": _iso(start)}
    _put("posts", d["id"], d)
    name = core.artists[artist_slug]["name"]
    try:
        from app.core import notifications  # type: ignore[attr-defined]
        what = "un sneak peek în premieră pentru abonați" if early_access_hours else d["title"]
        # linkul duce direct la postare (camera, pentru listening party)
        link = f"/artist/{artist_slug}?{'party' if kind == 'listening_party' else 'post'}={d['id']}"
        notifications.notify_many(followers(artist_slug), "community", f"{name} a postat", what[:140], link=link)
    except Exception:  # o notificare pierdută nu strică postarea
        log.exception("notificarea pentru postarea nouă n-a mers")
    return _post_out(_from_doc(d), user)
