"""Clipurile virale de pe TikTok: fanul postează un clip de la festival cu #wavez și codul lui, pune în aplicație
linkul și o captură de ecran a postării, iar după views primește puncte: 30 la fiecare 100.000, cel mult 300 pe clip.

TikTok nu dă descrierea, imaginea sau views-urile prin link (oEmbed întoarce doar playerul, iar views-urile cer
TikTok Display API, cu acordul fanului). De aceea fanul trimite și o captură a postării, iar Claude citește din ea
descrierea, codul și views-urile și se uită dacă e de la festival. Captura nu se păstrează: păstrăm doar ce am citit.

Cum oprim punctele date aiurea:
1. **Codul personal:** descrierea trebuie să aibă `#wavez` **și** codul fanului (`#wvz…`): un clip viral al
   altcuiva nu se poate revendica doar cu hashtagul.
2. **Un clip, un singur cont:** același clip TikTok (după id) nu se revendică de două ori, de nimeni.
3. **Verificarea AI:** sigur de la festival → aprobat; sigur nu → refuzat; nesigur, captură care pare editată
   sau fără AI → organizatorul decide (`review`).
4. **Views doar în sus și plafon:** la recitire (captură nouă) se plătește doar diferența, cel mult 300 pe clip.
"""
from __future__ import annotations

import base64
import binascii
import json
import logging
import re
import secrets
import threading
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from app.core import docstore, notifications, points
from app.core.errors import Conflict, Forbidden, Invalid, NotFound

log = logging.getLogger(__name__)

POINTS_PER_STEP = 30
VIEWS_PER_STEP = 100_000
MAX_POINTS_PER_CLIP = 300
APPROVE_AT = 0.7      # încrederea AI de la care aprobăm singuri
REJECT_AT = 0.7       # „nu e de la festival” cu cel puțin atâta încredere → refuzat
MAX_SCREENSHOT = 5_000_000
HASHTAG = "#wavez"

TAGS = "core.viral_tags"
CLIPS = "core.viral_clips"
_lock = threading.Lock()
_TIKTOK_HOSTS = ("tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime) -> str:
    return d.isoformat(timespec="seconds")


def _fmt(n: int) -> str:
    return f"{n:,}".replace(",", ".")


# --- codul personal ---------------------------------------------------------------------------------------------

def tag_for(user_id: int) -> str:
    """Codul pe care fanul îl scrie în descriere, de exemplu `#wvzk7q2m`. Același pentru totdeauna."""
    doc = docstore.get(TAGS, str(user_id))
    if doc:
        return doc["tag"]
    with _lock:
        doc = docstore.get(TAGS, str(user_id))
        if doc:
            return doc["tag"]
        tag = "#wvz" + "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(5))
        docstore.put(TAGS, str(user_id), {"user_id": user_id, "tag": tag})
        return tag


# --- TikTok și captura ------------------------------------------------------------------------------------------

def clean_link(url: str) -> str:
    u = (url or "").strip()
    p = urllib.parse.urlparse(u)
    if p.scheme not in ("http", "https") or p.netloc.casefold() not in _TIKTOK_HOSTS or len(u) > 300:
        raise Invalid("Lipește linkul clipului de pe TikTok (începe cu https://www.tiktok.com/ sau https://vm.tiktok.com/).")
    return u


def video_id(link: str) -> str:
    """Id-ul clipului: din link (`/video/123…`) sau, pentru linkurile scurte, din oEmbed-ul public TikTok."""
    m = re.search(r"/video/(\d{6,25})", link)
    if m:
        return m.group(1)
    try:
        req = urllib.request.Request("https://www.tiktok.com/oembed?url=" + urllib.parse.quote(link, safe=""),
                                     headers={"User-Agent": "WAVEZ-demo/1.0"})
        with urllib.request.urlopen(req, timeout=8) as r:  # noqa: S310 (doar tiktok.com)
            vid = str(json.loads(r.read(200_000)).get("embed_product_id") or "")
    except Exception as e:  # rețea, 404, JSON stricat
        log.info("viral: oEmbed a eșuat pentru %s: %s", link, e)
        vid = ""
    if not re.fullmatch(r"\d{6,25}", vid):
        raise Invalid("Nu am găsit clipul pe TikTok. Verifică linkul și dacă e public.")
    return vid


def decode_screenshot(data: str) -> tuple[bytes, str]:
    """Captura vine ca base64 (cu sau fără `data:image/...;base64,`). Întoarce (octeți, tip)."""
    raw = (data or "").split(",", 1)[-1].strip()
    try:
        img = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError) as e:
        raise Invalid("Captura de ecran nu s-a putut citi. Încearcă din nou.") from e
    if not img or len(img) > MAX_SCREENSHOT:
        raise Invalid("Captura de ecran e prea mare (cel mult 5 MB).")
    if img[:8] == b"\x89PNG\r\n\x1a\n":
        return img, "image/png"
    if img[:3] == b"\xff\xd8\xff":
        return img, "image/jpeg"
    if img[:4] == b"RIFF" and img[8:12] == b"WEBP":
        return img, "image/webp"
    raise Invalid("Captura trebuie să fie o imagine PNG, JPEG sau WebP.")


# --- citirea capturii cu Claude ---------------------------------------------------------------------------------

_SYSTEM = (
    "Verifici capturi de ecran ale unor postări de pe TikTok pentru programul de puncte al festivalului NIBIRU (aplicația WAVEZ). "
    "Din captură citești: descrierea postării, dacă are hashtagul #wavez, dacă are exact codul personal dat, și numărul de vizualizări "
    "(views; de exemplu „1,2M” = 1200000, „245,3K” = 245300). Apoi spui dacă clipul pare filmat la un festival sau concert "
    "(scenă, lumini, mulțime, artist pe scenă, plajă cu public, brățări, standuri). Un clip oarecare (acasă, mâncare, un meme, "
    "o captură a altei capturi) nu e de la festival, chiar dacă are hashtagul. Spune și dacă imaginea pare editată "
    "(cifre sau text lipite peste, fonturi diferite, margini nefirești). Dacă nu vezi numărul de views, pune null. "
    "Nu ghici cine sunt oamenii din imagine. Motivul îl scrii în română, o propoziție scurtă, pentru fan."
)
_SCHEMA = {
    "type": "object",
    "properties": {
        "caption": {"type": "string"},
        "has_hashtag": {"type": "boolean"},
        "has_code": {"type": "boolean"},
        "views": {"anyOf": [{"type": "integer"}, {"type": "null"}]},
        "festival": {"type": "boolean"},
        "confidence": {"type": "number"},
        "looks_edited": {"type": "boolean"},
        "reason": {"type": "string"},
    },
    "required": ["caption", "has_hashtag", "has_code", "views", "festival", "confidence", "looks_edited", "reason"],
    "additionalProperties": False,
}


def read_screenshot(image: bytes, media_type: str, tag: str) -> dict | None:
    """Ce a citit Claude din captură (după _SCHEMA), sau None fără AI / la eroare."""
    from app.ai.client import MODEL, get_client  # clientul comun (Petru); fără cheie întoarce None

    client = get_client()
    if client is None:
        return None
    content = [
        {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": base64.standard_b64encode(image).decode()}},
        {"type": "text", "text": f"Codul personal al fanului: {tag}\nHashtagul cerut: {HASHTAG}"},
    ]
    try:
        import anthropic

        r = client.beta.messages.create(
            model=MODEL, max_tokens=2000, system=_SYSTEM,
            messages=[{"role": "user", "content": content}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": _SCHEMA}},
            betas=["server-side-fallback-2026-07-01"], fallbacks="default",
        )
        if r.stop_reason in ("refusal", "max_tokens"):
            return None
        out = json.loads("".join(b.text for b in r.content if b.type == "text"))
        out["confidence"] = max(0.0, min(1.0, float(out.get("confidence", 0))))
        v = out.get("views")
        out["views"] = int(v) if isinstance(v, (int, float)) and 0 <= v < 10**11 else None
        return out
    except (anthropic.APIError, json.JSONDecodeError, ValueError, TypeError) as e:
        log.warning("viral: citirea capturii a eșuat: %s", e)
        return None


# --- puncte -----------------------------------------------------------------------------------------------------

def points_for(views: int) -> int:
    return min(MAX_POINTS_PER_CLIP, max(0, views) // VIEWS_PER_STEP * POINTS_PER_STEP)


def _pay(clip: dict) -> int:
    """Dă diferența de puncte față de ce s-a plătit deja. Întoarce câte a dat acum."""
    owed = points_for(clip.get("views") or 0) - clip.get("points_paid", 0)
    if clip["status"] != "approved" or owed <= 0:
        return 0
    points.award(clip["user_id"], "clip", owed, f"Clip pe TikTok: {_fmt(clip['views'])} de views")
    clip["points_paid"] = clip.get("points_paid", 0) + owed
    notifications.notify(clip["user_id"], "points", f"+{owed} puncte pentru clipul tău",
                         f"Clipul are {_fmt(clip['views'])} de views.", link="/clipuri-virale")
    return owed


def _next_step(c: dict) -> int | None:
    if c.get("points_paid", 0) >= MAX_POINTS_PER_CLIP:
        return None
    return ((c.get("views") or 0) // VIEWS_PER_STEP + 1) * VIEWS_PER_STEP


def _out(c: dict) -> dict:
    keys = ("id", "url", "caption", "status", "ai_reason", "ai_confidence", "views", "points_paid", "created_at", "views_checked_at")
    return {k: c.get(k) for k in keys} | {"next_points_at": _next_step(c)}


def _check_tags(r: dict, tag: str) -> None:
    if not r["has_hashtag"]:
        raise Invalid(f"În captură nu se vede {HASHTAG} în descriere. Adaug-o pe TikTok și fă o captură nouă.")
    if not r["has_code"]:
        raise Invalid(f"În captură nu se vede codul tău, {tag}. Așa știm că e clipul tău.")


def submit(user: dict, url: str, screenshot: str) -> dict:
    link = clean_link(url)
    image, media = decode_screenshot(screenshot)
    vid = video_id(link)
    if docstore.get(CLIPS, vid):
        raise Conflict("Clipul ăsta a fost deja trimis.")
    tag = tag_for(user["id"])
    r = read_screenshot(image, media, tag)
    c = {"id": vid, "user_id": user["id"], "first_name": user.get("first_name") or "Fan", "url": link,
         "points_paid": 0, "created_at": _iso(_now()), "views_checked_at": _iso(_now())}
    if r is None:
        c.update(status="review", caption="", views=None, ai_confidence=None,
                 ai_reason="Verificarea automată nu a mers. Un organizator se uită la clip.")
    else:
        _check_tags(r, tag)
        conf = r["confidence"]
        c.update(caption=r["caption"][:500], views=r["views"], ai_reason=r["reason"][:300], ai_confidence=round(conf, 2))
        if r["looks_edited"] or r["views"] is None:
            c["status"] = "review"
            c["ai_reason"] = ("Captura pare editată. " if r["looks_edited"] else "Nu se văd views-urile. ") + "Un organizator se uită la clip."
        elif r["festival"] and conf >= APPROVE_AT:
            c["status"] = "approved"
        elif not r["festival"] and conf >= REJECT_AT:
            c["status"] = "rejected"
        else:
            c["status"] = "review"
    with _lock:
        if docstore.get(CLIPS, vid):  # trimis între timp de altcineva
            raise Conflict("Clipul ăsta a fost deja trimis.")
        got = _pay(c)
        docstore.put(CLIPS, vid, c)
    if c["status"] == "review":
        notifications.notify_role("organizer", "points", "Un clip de pe TikTok așteaptă verificarea",
                                  f"{c['first_name']}: {(c['caption'] or c['url'])[:80]}", link="/organizator/clipuri")
    return _out(c) | {"points_awarded": got}


def mine(user_id: int) -> dict:
    rows = sorted(docstore.find(CLIPS, user_id=user_id), key=lambda c: c["created_at"], reverse=True)
    return {"tag": tag_for(user_id), "hashtag": HASHTAG, "points_per_step": POINTS_PER_STEP, "views_per_step": VIEWS_PER_STEP,
            "max_points_per_clip": MAX_POINTS_PER_CLIP, "clips": [_out(c) for c in rows]}


def refresh(user: dict, clip_id: str, screenshot: str) -> dict:
    """Captură nouă a aceleiași postări: dacă views-urile au crescut, se plătește diferența."""
    c = docstore.get(CLIPS, clip_id)
    if not c or c["user_id"] != user["id"]:
        raise NotFound("Clipul nu există.")
    if c["status"] == "rejected":
        raise Forbidden("Clipul a fost refuzat, deci nu mai primește puncte.")
    image, media = decode_screenshot(screenshot)
    tag = tag_for(user["id"])
    r = read_screenshot(image, media, tag)
    if r is None:
        raise Invalid("Verificarea automată nu merge acum. Încearcă mai târziu.")
    _check_tags(r, tag)
    if r["looks_edited"]:
        raise Invalid("Captura pare editată. Fă o captură direct din TikTok.")
    if r["views"] is None:
        raise Invalid("În captură nu se văd views-urile clipului.")
    with _lock:
        c = docstore.get(CLIPS, clip_id) or c
        c["views"] = max(c.get("views") or 0, r["views"])  # doar în sus
        c["views_checked_at"] = _iso(_now())
        got = _pay(c)
        docstore.put(CLIPS, clip_id, c)
    return _out(c) | {"points_awarded": got}


def queue() -> dict:
    """Pentru organizator: clipurile de verificat și cât a costat programul."""
    from app.core.perks import POINTS_PER_LEU_OF_REWARD

    rows = sorted(docstore.find(CLIPS), key=lambda c: c["created_at"], reverse=True)
    approved = [c for c in rows if c["status"] == "approved"]
    paid = sum(c.get("points_paid", 0) for c in rows)

    def view(c: dict) -> dict:
        return _out(c) | {"first_name": c["first_name"]}

    return {
        "review": [view(c) for c in rows if c["status"] == "review"],
        "recent": [view(c) for c in rows[:20]],
        "approved": len(approved), "rejected": sum(1 for c in rows if c["status"] == "rejected"),
        "views": sum(c.get("views") or 0 for c in approved), "points_paid": paid,
        "cost_lei": round(paid / POINTS_PER_LEU_OF_REWARD, 2),
    }


def decide(clip_id: str, approve: bool, views: int | None = None) -> dict:
    """Organizatorul aprobă sau refuză un clip. La aprobare poate scrie views-urile, dacă AI-ul nu le-a citit."""
    with _lock:
        c = docstore.get(CLIPS, clip_id)
        if not c:
            raise NotFound("Clipul nu există.")
        c["status"] = "approved" if approve else "rejected"
        c["ai_reason"] = "Aprobat de organizator." if approve else "Refuzat de organizator: nu pare de la festival."
        if approve and views is not None:
            c["views"] = max(c.get("views") or 0, views)
            c["views_checked_at"] = _iso(_now())
        got = _pay(c)
        docstore.put(CLIPS, clip_id, c)
    if not approve:
        notifications.notify(c["user_id"], "points", "Clipul tău nu a primit puncte",
                             "Organizatorul a decis că nu e de la festival.", link="/clipuri-virale")
    return _out(c) | {"points_awarded": got, "first_name": c["first_name"]}
