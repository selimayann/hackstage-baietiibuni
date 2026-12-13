"""Owner: Ayan. Puncte după reach: fanul își face editul în „Studioul de clipuri”, îl urcă pe TikTok,
apoi vine cu linkul și cu numărul de vizualizări.

NU avem acces la API-ul TikTok. Numărul de vizualizări e DECLARAT de fan și nu îl verificăm: fiecare răspuns
spune `verified: False`, iar pagina scrie asta lângă formular. De aceea limitele de mai jos sunt strânse:

- linkul trebuie să fie de pe TikTok (`tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`) și să ducă la un clip;
- un link aparține unui singur cont (primul care îl trimite);
- cel mult `MAX_LINKS_PER_DAY` linkuri noi pe zi pentru un cont;
- vizualizările au un plafon (`MAX_VIEWS`);
- la actualizare se dă doar DIFERENȚA dintre treapta nouă și ce s-a dat deja pentru acel link. Punctele date
  nu se iau înapoi dacă numărul scade.

Datele stau în `docstore`, colecția `core.clip_reach`, cu cheia = amprenta linkului.

#272 (Denis): când pagina publică a clipului se poate citi (`viral.tiktok_video`), clipul trebuie să existe,
vizualizările se iau de acolo (nu din formular, `verified: True`), iar cheia e id-ul real al clipului, așa că
linkul scurt și cel lung sunt același clip. Un clip care a luat deja puncte în „Clipuri virale” (`core/viral.py`)
nu mai ia și aici, și invers. Dacă TikTok nu răspunde, rămâne ca înainte: vizualizări declarate, cu limitele de mai sus.
"""
from __future__ import annotations

import hashlib
import re
import threading
from datetime import datetime, timezone
from urllib.parse import urlparse

from sqlalchemy.exc import IntegrityError

from app.core import docstore, points
from app.core.errors import Conflict, Invalid, TooManyRequests

COLLECTION = "core.clip_reach"
# (de la câte vizualizări începe treapta, punctele treptei)
TIERS: tuple[tuple[int, int], ...] = ((0, 10), (100, 25), (1_000, 60), (10_000, 150), (100_000, 400))
MAX_VIEWS = 50_000_000
MAX_LINKS_PER_DAY = 3

_HOSTS_FULL = ("tiktok.com",)                 # tiktok.com/@nume/video/123 sau tiktok.com/t/COD
_HOSTS_SHORT = ("vm.tiktok.com", "vt.tiktok.com")   # linkurile scurte din „Distribuie”
_VIDEO = re.compile(r"^/@[\w.\-]{1,40}/(?:video|photo)/(\d{5,25})$")
_SHORT = re.compile(r"^/(?:t/)?([A-Za-z0-9]{5,20})$")
_lock = threading.Lock()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime) -> str:
    return d.isoformat(timespec="seconds")


def tier_for(views: int) -> int:
    """Indexul treptei din `TIERS` pentru un număr de vizualizări."""
    idx = 0
    for i, (start, _) in enumerate(TIERS):
        if views >= start:
            idx = i
    return idx


def tiers() -> list[dict]:
    out = []
    for i, (start, pts) in enumerate(TIERS):
        nxt = TIERS[i + 1][0] if i + 1 < len(TIERS) else None
        out.append({"min_views": start, "max_views": nxt - 1 if nxt else None, "points": pts})
    return out


def clean_link(url: str) -> tuple[str, str]:
    """(linkul curat, fără parametri de urmărire; identitatea clipului). Ridică `Invalid` dacă nu e un clip TikTok."""
    u = str(url or "").strip()
    if not u or len(u) > 300 or any(ch in u for ch in " <>\"'\\"):
        raise Invalid("Lipește linkul clipului tău de pe TikTok.")
    if "://" not in u:
        u = "https://" + u
    try:
        p = urlparse(u)
        bad = p.scheme not in ("http", "https") or p.username or p.password or p.port
        host = (p.hostname or "").casefold().removeprefix("www.").removeprefix("m.")
    except ValueError:   # de exemplu un port care nu e număr
        bad, host = True, ""
    if bad:
        raise Invalid("Lipește linkul clipului tău de pe TikTok. Începe cu https://.")
    path = p.path.rstrip("/")
    if host in _HOSTS_FULL:
        m = _VIDEO.match(path)
        if m:
            return f"https://www.tiktok.com{path}", f"video:{m.group(1)}"
        m = _SHORT.match(path) if path.startswith("/t/") else None
        if m:
            return f"https://www.tiktok.com{path}", f"scurt:{m.group(1)}"
        raise Invalid("Linkul trebuie să ducă la clipul tău, nu la profil. În TikTok apasă „Distribuie”, apoi „Copiază linkul”.")
    if host in _HOSTS_SHORT:
        m = _SHORT.match(path)
        if m and not path.startswith("/t/"):
            return f"https://{host}{path}", f"scurt:{m.group(1)}"
        raise Invalid("Linkul scurt nu arată bine. În TikTok apasă „Distribuie”, apoi „Copiază linkul”.")
    raise Invalid("Primim doar linkuri de pe TikTok (tiktok.com sau vm.tiktok.com).")


def _key(identity: str) -> str:
    return hashlib.sha1(identity.encode()).hexdigest()[:24]


def _out(d: dict) -> dict:
    tier = int(d["tier"])
    nxt = TIERS[tier + 1] if tier + 1 < len(TIERS) else None
    return {
        "id": d["id"], "url": d["url"], "label": d.get("label"), "views": int(d["views"]), "tier": tier,
        "points": int(d["awarded"]),
        "next_tier": {"min_views": nxt[0], "points": nxt[1]} if nxt else None,
        "created_at": d["created_at"], "updated_at": d["updated_at"],
        "verified": bool(d.get("verified")),
    }


def submit(user: dict, url: str, views: int, label: str | None = None) -> dict:
    """Link nou sau actualizarea vizualizărilor la un link deja trimis de același cont."""
    link, identity = clean_link(url)
    try:
        views = int(views)
    except (TypeError, ValueError):
        raise Invalid("Scrie numărul de vizualizări cu cifre.") from None
    if views < 0:
        raise Invalid("Numărul de vizualizări nu poate fi negativ.")
    if views > MAX_VIEWS:
        raise Invalid(f"Numărul e prea mare. Cel mult {MAX_VIEWS:,} de vizualizări.".replace(",", " "))
    label = " ".join(str(label or "").split())[:80] or None
    from app.core import viral  # #272: clipul de pe TikTok, citit de pe pagina lui publică

    tt = viral.tiktok_video(link)
    if tt is not None and not tt["exists"]:
        raise Invalid("Clipul nu există pe TikTok sau nu e public. Verifică linkul.")
    if tt:
        identity, views = f"video:{tt['id']}", min(tt["views"], MAX_VIEWS)
        if docstore.get(viral.CLIPS, tt["id"]):
            raise Conflict("Clipul ăsta a primit deja puncte în „Clipuri virale”. Un clip aduce puncte o singură dată.")
    key = _key(identity)
    now = _now()
    today = now.date().isoformat()
    with _lock:
        doc = docstore.get(COLLECTION, key)
        if doc and doc["user_id"] != user["id"]:
            raise Conflict("Linkul ăsta a fost deja trimis din alt cont. Un clip aduce puncte unui singur cont.")
        if doc is None:
            sent_today = len(docstore.find(COLLECTION, user_id=user["id"], created_day=today))
            if sent_today >= MAX_LINKS_PER_DAY:
                raise TooManyRequests(
                    f"Ai trimis deja {MAX_LINKS_PER_DAY} clipuri azi. Mâine poți trimite altele; "
                    "la cele trimise poți actualiza vizualizările oricând.")
            doc = {"id": key, "user_id": user["id"], "url": link, "label": label, "views": 0, "tier": -1, "awarded": 0,
                   "created_at": _iso(now), "created_day": today}
        tier = max(tier_for(views), int(doc["tier"]))   # treapta nu coboară: punctele date nu se iau înapoi
        target = TIERS[tier][1]
        gain = max(0, target - int(doc["awarded"]))
        if gain:
            try:
                # cheia e unică în baza de date: aceeași treaptă a aceluiași link nu se plătește de două ori,
                # nici dacă două cereri ajung deodată în procese diferite
                points.award(user["id"], "clip", gain, _describe(tier, bool(tt)), once_key=f"reach:{key}:{tier}")
            except IntegrityError:
                gain = 0
        doc.update(views=views, tier=tier, awarded=max(target, int(doc["awarded"])), updated_at=_iso(now),
                   label=label or doc.get("label"), verified=bool(tt))
        if tt:
            doc["video_id"] = tt["id"]
        docstore.put(COLLECTION, key, doc)
    return {"submission": _out(doc), "awarded_now": gain, "balance": points.balance(user["id"]), "verified": bool(tt)}


def _describe(tier: int, verified: bool = False) -> str:
    start = TIERS[tier][0]
    how = "verificat pe TikTok" if verified else "reach declarat"
    if start == 0:
        return f"Edit urcat pe TikTok ({how})"
    return f"Edit pe TikTok: peste {start:,} vizualizări ({how})".replace(",", " ")


def mine(user_id: int) -> dict:
    docs = sorted(docstore.find(COLLECTION, user_id=user_id), key=lambda d: d["created_at"], reverse=True)
    today = _now().date().isoformat()
    return {
        "tiers": tiers(),
        "items": [_out(d) for d in docs],
        "total_points": sum(int(d["awarded"]) for d in docs),
        "links_today": sum(1 for d in docs if d.get("created_day") == today),
        "max_links_per_day": MAX_LINKS_PER_DAY,
        "max_views": MAX_VIEWS,
        "verified": False,
    }
