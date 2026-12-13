"""Owner: Ayan. Contul de TikTok legat de contul WAVEZ, prin Login Kit și Display API (OAuth 2.0, scope-urile
`user.info.basic` și `video.list`). Cu el, serverul vede clipurile fanului și views-urile lor fără link și fără captură.

Pornește doar cu TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET și TIKTOK_REDIRECT_URI în mediu (aplicația de pe
developers.tiktok.com; în modul sandbox merge doar cu conturile adăugate acolo ca testeri). Fără ele, `enabled()` e
False, iar pagina arată doar varianta cu linkul.

Tokenurile stau doar pe server (docstore, `core.tiktok_accounts`), nu ajung niciodată în frontend. Un cont TikTok
(după `open_id`) se leagă de un singur cont WAVEZ.
"""
from __future__ import annotations

import json
import logging
import os
import secrets
import threading
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from app.core import docstore
from app.core.errors import Conflict, Invalid, NotFound

log = logging.getLogger(__name__)

AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/"
API = "https://open.tiktokapis.com/v2"
VIDEO_FIELDS = "id,title,video_description,view_count,like_count,comment_count,share_count,cover_image_url,share_url,create_time"
ACCOUNTS = "core.tiktok_accounts"
STATES = "core.tiktok_states"
STATE_TTL = timedelta(minutes=10)
_lock = threading.Lock()


class TikTokError(Exception):
    """TikTok a răspuns cu o eroare sau nu a răspuns."""


def _env(name: str) -> str:
    return (os.environ.get(name) or "").strip()


def enabled() -> bool:
    return bool(_env("TIKTOK_CLIENT_KEY") and _env("TIKTOK_CLIENT_SECRET") and _env("TIKTOK_REDIRECT_URI"))


def scopes() -> str:
    return _env("TIKTOK_SCOPES") or "user.info.basic,video.list"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime) -> str:
    return d.isoformat(timespec="seconds")


# --- HTTP ---------------------------------------------------------------------------------------------------------

def _request(method: str, url: str, *, form: dict | None = None, body: dict | None = None, token: str | None = None) -> dict:
    headers = {"Accept": "application/json"}
    data = None
    if form is not None:
        data = urllib.parse.urlencode(form).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:  # noqa: S310 (doar gazdele TikTok de mai sus)
            out = json.loads(resp.read(2_000_000).decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        try:
            out = json.loads(e.read(200_000).decode("utf-8", "replace"))
        except ValueError:
            raise TikTokError(f"HTTP {e.code}") from e
    except (OSError, ValueError) as e:
        raise TikTokError(str(e)) from e
    err = out.get("error")
    if isinstance(err, dict) and err.get("code") not in (None, "", "ok"):
        raise TikTokError(f"{err.get('code')}: {err.get('message', '')}"[:300])
    if isinstance(err, str) and err:  # endpoint-ul de token dă `error` ca text
        raise TikTokError(f"{err}: {out.get('error_description', '')}"[:300])
    return out


# --- conectarea ---------------------------------------------------------------------------------------------------

def authorize_url(user_id: int) -> str:
    """Adresa de pe TikTok unde fanul își dă acordul. `state` leagă răspunsul de contul lui (o singură folosire)."""
    if not enabled():
        raise Invalid("Conectarea cu TikTok nu e pornită pe server.")
    state = secrets.token_urlsafe(24)
    docstore.put(STATES, state, {"user_id": user_id, "at": _iso(_now())})
    q = {"client_key": _env("TIKTOK_CLIENT_KEY"), "scope": scopes(), "response_type": "code",
         "redirect_uri": _env("TIKTOK_REDIRECT_URI"), "state": state}
    return f"{AUTHORIZE_URL}?{urllib.parse.urlencode(q)}"


def _take_state(state: str) -> int:
    doc = docstore.get(STATES, state) if state and len(state) < 100 else None
    if not doc:
        raise Invalid("Legătura cu TikTok a expirat. Încearcă din nou.")
    docstore.delete(STATES, state)
    if _now() - datetime.fromisoformat(doc["at"]) > STATE_TTL:
        raise Invalid("Legătura cu TikTok a expirat. Încearcă din nou.")
    return doc["user_id"]


def _save_tokens(acc: dict, tok: dict) -> None:
    now = _now()
    acc["access_token"] = tok["access_token"]
    acc["expires_at"] = _iso(now + timedelta(seconds=int(tok.get("expires_in") or 86400) - 120))
    if tok.get("refresh_token"):
        acc["refresh_token"] = tok["refresh_token"]
        acc["refresh_expires_at"] = _iso(now + timedelta(seconds=int(tok.get("refresh_expires_in") or 31_536_000)))
    acc["scope"] = tok.get("scope") or acc.get("scope") or ""


def finish(code: str, state: str) -> int:
    """Pasul de după acord: schimbă `code` pe tokenuri, citește profilul și leagă contul. Întoarce id-ul contului WAVEZ."""
    user_id = _take_state(state)
    if not code:
        raise Invalid("TikTok nu a trimis acordul.")
    tok = _request("POST", f"{API}/oauth/token/", form={
        "client_key": _env("TIKTOK_CLIENT_KEY"), "client_secret": _env("TIKTOK_CLIENT_SECRET"), "code": code,
        "grant_type": "authorization_code", "redirect_uri": _env("TIKTOK_REDIRECT_URI")})
    if not tok.get("access_token") or not tok.get("open_id"):
        raise TikTokError("răspuns fără token")
    fields = "open_id,union_id,avatar_url,display_name" + (",username" if "user.info.profile" in (tok.get("scope") or "") else "")
    try:
        info = (_request("GET", f"{API}/user/info/?fields={fields}", token=tok["access_token"]).get("data") or {}).get("user") or {}
    except TikTokError as e:
        log.info("tiktok: profilul nu s-a putut citi: %s", e)
        info = {}
    with _lock:
        for other in docstore.find(ACCOUNTS, open_id=tok["open_id"]):
            if other["user_id"] != user_id:
                raise Conflict("Contul ăsta de TikTok e legat deja de alt cont WAVEZ.")
        acc = docstore.get(ACCOUNTS, str(user_id)) or {}
        if acc and acc.get("open_id") != tok["open_id"]:
            acc = {}  # alt cont TikTok decât cel de dinainte: o luăm de la capăt
        acc.update(user_id=user_id, open_id=tok["open_id"], connected_at=acc.get("connected_at") or _iso(_now()),
                   display_name=str(info.get("display_name") or "")[:80],
                   username=str(info.get("username") or "").casefold()[:80] or None,
                   avatar_url=str(info.get("avatar_url") or "")[:600] or None)
        _save_tokens(acc, tok)
        docstore.put(ACCOUNTS, str(user_id), acc)
    return user_id


def account(user_id: int) -> dict | None:
    return docstore.get(ACCOUNTS, str(user_id))


def public(acc: dict | None) -> dict | None:
    """Ce vede frontend-ul: fără tokenuri."""
    if not acc:
        return None
    return {k: acc.get(k) for k in ("display_name", "username", "avatar_url", "connected_at", "last_sync_at")}


def disconnect(user_id: int) -> None:
    acc = account(user_id)
    if not acc:
        raise NotFound("Nu ai un cont de TikTok conectat.")
    try:
        _request("POST", f"{API}/oauth/revoke/", form={
            "client_key": _env("TIKTOK_CLIENT_KEY"), "client_secret": _env("TIKTOK_CLIENT_SECRET"), "token": acc["access_token"]})
    except (TikTokError, KeyError) as e:
        log.info("tiktok: revocarea a eșuat (ștergem oricum tokenurile): %s", e)
    docstore.delete(ACCOUNTS, str(user_id))


def _token(user_id: int) -> str:
    """Un access token valid; îl reîmprospătează cu refresh token-ul când a expirat."""
    acc = account(user_id)
    if not acc:
        raise NotFound("Nu ai un cont de TikTok conectat.")
    if acc.get("expires_at", "") > _iso(_now()):
        return acc["access_token"]
    if not acc.get("refresh_token") or acc.get("refresh_expires_at", "") <= _iso(_now()):
        raise TikTokError("legătura a expirat; conectează din nou TikTok")
    tok = _request("POST", f"{API}/oauth/token/", form={
        "client_key": _env("TIKTOK_CLIENT_KEY"), "client_secret": _env("TIKTOK_CLIENT_SECRET"),
        "grant_type": "refresh_token", "refresh_token": acc["refresh_token"]})
    with _lock:
        acc = account(user_id) or acc
        _save_tokens(acc, tok)
        docstore.put(ACCOUNTS, str(user_id), acc)
    return acc["access_token"]


def mark_synced(user_id: int) -> None:
    with _lock:
        acc = account(user_id)
        if acc:
            acc["last_sync_at"] = _iso(_now())
            docstore.put(ACCOUNTS, str(user_id), acc)


# --- clipurile ----------------------------------------------------------------------------------------------------

def _video(v: dict) -> dict:
    def n(k: str) -> int:
        try:
            return max(0, int(v.get(k) or 0))
        except (TypeError, ValueError):
            return 0

    return {"exists": True, "id": str(v.get("id") or ""), "desc": str(v.get("video_description") or v.get("title") or "")[:2200],
            "views": n("view_count"), "likes": n("like_count"), "comments": n("comment_count"), "shares": n("share_count"),
            "cover": v.get("cover_image_url") or None, "url": v.get("share_url") or "", "create_time": n("create_time")}


def list_videos(user_id: int, max_pages: int = 3) -> list[dict]:
    """Ultimele clipuri ale fanului (cel mult 20 × max_pages), cele mai noi primele."""
    token = _token(user_id)
    out: list[dict] = []
    cursor = None
    for _ in range(max_pages):
        body: dict = {"max_count": 20}
        if cursor:
            body["cursor"] = cursor
        data = _request("POST", f"{API}/video/list/?fields={VIDEO_FIELDS}", body=body, token=token).get("data") or {}
        out += [_video(v) for v in data.get("videos") or [] if v.get("id")]
        if not data.get("has_more"):
            break
        cursor = data.get("cursor")
    return out


def query_video(user_id: int, video_id: str) -> dict | None:
    """Views-urile de acum ale unui clip al fanului. None dacă TikTok nu răspunde; {exists: False} dacă a dispărut."""
    try:
        data = _request("POST", f"{API}/video/query/?fields={VIDEO_FIELDS}",
                        body={"filters": {"video_ids": [video_id]}}, token=_token(user_id)).get("data") or {}
    except (TikTokError, NotFound) as e:
        log.info("tiktok: clipul %s nu s-a putut citi: %s", video_id, e)
        return None
    vids = [_video(v) for v in data.get("videos") or []]
    return next((v for v in vids if v["id"] == video_id), {"exists": False})
