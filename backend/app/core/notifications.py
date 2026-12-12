"""Owner: Ayan. Notificări în aplicație (nu trimitem SMS, email sau push).

Pentru celelalte module:

    from app.core import notifications
    notifications.notify(user_id, "community", "Irina Rimes a postat", "Un sneak peek nou", link="/artist/luna-valcu")
    notifications.notify_role("organizer", "safety", "Zona scenei se umple", "Estimare: periculos în 30 de minute")

`kind` e unul dintre KINDS. Frontend-ul ia lista cu GET /api/me/notifications și află pe loc de cele noi
din fluxul GET /api/me/notifications/stream (SSE, vezi `stream` mai jos).
"""
from __future__ import annotations

import asyncio
import json
import threading
from datetime import datetime, timezone

from sqlalchemy import func, insert, select, update

from app.core import db
from app.core.errors import TooManyRequests
from app.core.store import store

KINDS = ("gate", "family", "community", "wallet", "presale", "resale", "points", "safety", "system")
MAX_LIST = 50

# Timp real (SSE). Abonații stau în memoria procesului: o notificare creată în același proces ajunge pe loc.
# La fiecare semnal de viață fluxul se uită și în baza de date, deci o notificare creată în alt proces
# (sau un semnal pierdut) ajunge cel târziu după HEARTBEAT_SECONDS.
STREAM_SECONDS = 600        # apoi fluxul se închide, iar browserul se reconectează singur
HEARTBEAT_SECONDS = 15      # un rând gol, ca proxy-urile să nu închidă conexiunea
MAX_STREAMS_PER_USER = 4    # câteva file deschise
MAX_STREAMS = 300
_subs: dict[int, set[tuple[asyncio.AbstractEventLoop, asyncio.Event]]] = {}
_subs_lock = threading.Lock()


def _wake(user_ids) -> None:
    """Anunță fluxurile deschise ale acestor conturi. Se poate chema din orice fir de execuție."""
    with _subs_lock:
        targets = [sub for uid in user_ids for sub in _subs.get(uid, ())]
    for loop, event in targets:
        try:
            loop.call_soon_threadsafe(event.set)
        except RuntimeError:  # bucla acelui flux s-a închis între timp
            pass


def _row(user_id: int, kind: str, title: str, body: str, link: str | None) -> dict:
    if kind not in KINDS:
        raise ValueError(f"notifications: kind necunoscut „{kind}”. Valori: {', '.join(KINDS)}")
    return {
        "user_id": user_id, "kind": kind, "title": str(title)[:160], "body": str(body)[:2000],
        "link": (link or None) and str(link)[:200], "created_at": datetime.now(timezone.utc), "read": False,
    }


def notify(user_id: int, kind: str, title: str, body: str, link: str | None = None) -> bool:
    """Creează o notificare. Întoarce False dacă nu există contul (nu ridică eroare: o notificare
    pierdută nu trebuie să strice acțiunea care a produs-o)."""
    row = _row(user_id, kind, title, body, link)
    with store.engine.begin() as conn:
        if conn.execute(select(db.users.c.id).where(db.users.c.id == user_id)).first() is None:
            return False
        conn.execute(insert(db.notifications).values(**row))
    _wake([user_id])
    return True


def notify_many(user_ids: list[int], kind: str, title: str, body: str, link: str | None = None) -> int:
    """Aceeași notificare pentru mai mulți oameni. Întoarce câte s-au creat."""
    ids = sorted(set(user_ids))
    if not ids:
        _row(0, kind, title, body, link)  # validează `kind` și când lista e goală
        return 0
    with store.engine.begin() as conn:
        existing = [r[0] for r in conn.execute(select(db.users.c.id).where(db.users.c.id.in_(ids)))]
        if existing:
            conn.execute(insert(db.notifications), [_row(uid, kind, title, body, link) for uid in existing])
    _wake(existing)
    return len(existing)


def notify_role(role: str, kind: str, title: str, body: str, link: str | None = None) -> int:
    """Notificare pentru toate conturile cu un rol (de exemplu toți organizatorii)."""
    from app.core import auth

    return notify_many(auth.users_with_role(role), kind, title, body, link)


def _out(r) -> dict:
    return {
        "id": str(r["id"]), "kind": r["kind"], "title": r["title"], "body": r["body"], "link": r["link"],
        "created_at": db.utc(r["created_at"]).isoformat(timespec="seconds"), "read": bool(r["read"]),
    }


def list_for(user_id: int, limit: int = MAX_LIST) -> list[dict]:
    """Cele mai noi primele."""
    with store.engine.connect() as conn:
        rows = conn.execute(
            select(db.notifications).where(db.notifications.c.user_id == user_id)
            .order_by(db.notifications.c.id.desc()).limit(limit)
        ).mappings().all()
    return [_out(r) for r in rows]


def unread_count(user_id: int) -> int:
    with store.engine.connect() as conn:
        return int(conn.execute(
            select(func.count()).select_from(db.notifications)
            .where(db.notifications.c.user_id == user_id, db.notifications.c.read.is_(False))
        ).scalar() or 0)


def mark_read(user_id: int, ids: list[str] | None = None) -> None:
    """Fără `ids`: toate. Atinge doar notificările contului dat."""
    stmt = update(db.notifications).where(db.notifications.c.user_id == user_id).values(read=True)
    if ids is not None:
        numeric = [int(i) for i in ids if str(i).isdigit()]
        if not numeric:
            return
        stmt = stmt.where(db.notifications.c.id.in_(numeric))
    with store.engine.begin() as conn:
        conn.execute(stmt)


# ---------------------------------------------------------------- timp real (SSE)


def stream_count(user_id: int | None = None) -> int:
    with _subs_lock:
        return len(_subs.get(user_id, ())) if user_id is not None else sum(len(s) for s in _subs.values())


def check_stream_capacity(user_id: int) -> None:
    """Înainte de a deschide un flux: 429 dacă sunt prea multe (clientul rămâne pe cererea periodică)."""
    if stream_count(user_id) >= MAX_STREAMS_PER_USER or stream_count() >= MAX_STREAMS:
        raise TooManyRequests("Prea multe conexiuni deschise pentru notificări. Închide câteva file.")


def _since(user_id: int, last_id: int) -> tuple[list[dict], int]:
    """(notificările mai noi decât `last_id`, cele mai vechi primele; câte sunt necitite)."""
    n = db.notifications
    with store.engine.connect() as conn:
        rows = conn.execute(
            select(n).where(n.c.user_id == user_id, n.c.id > last_id).order_by(n.c.id).limit(MAX_LIST)
        ).mappings().all()
        unread = int(conn.execute(
            select(func.count()).select_from(n).where(n.c.user_id == user_id, n.c.read.is_(False))
        ).scalar() or 0)
    return [_out(r) for r in rows], unread


def _newest_id(user_id: int) -> int:
    with store.engine.connect() as conn:
        return int(conn.execute(
            select(func.max(db.notifications.c.id)).where(db.notifications.c.user_id == user_id)
        ).scalar() or 0)


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def stream(user_id: int, seconds: float = STREAM_SECONDS, heartbeat: float = HEARTBEAT_SECONDS):
    """Fluxul SSE al unui cont. Trimite `ready` la conectare, apoi câte un `notification` pentru fiecare
    notificare nouă: {"unread": n, "notification": {...}}. Notificările apărute înainte de conectare se iau
    cu GET /api/me/notifications."""
    from starlette.concurrency import run_in_threadpool

    loop = asyncio.get_running_loop()
    sub = (loop, asyncio.Event())
    with _subs_lock:
        _subs.setdefault(user_id, set()).add(sub)
    try:
        last_id = await run_in_threadpool(_newest_id, user_id)
        yield _sse("ready", {"unread": (await run_in_threadpool(_since, user_id, last_id))[1]})
        deadline = loop.time() + seconds
        while loop.time() < deadline:
            try:
                await asyncio.wait_for(sub[1].wait(), timeout=heartbeat)
                woken = True
            except asyncio.TimeoutError:
                woken = False
            sub[1].clear()
            fresh, unread = await run_in_threadpool(_since, user_id, last_id)
            for item in fresh:
                last_id = max(last_id, int(item["id"]))
                yield _sse("notification", {"unread": unread, "notification": item})
            if not woken and not fresh:
                yield ": ping\n\n"
    finally:
        with _subs_lock:
            mine = _subs.get(user_id)
            if mine is not None:
                mine.discard(sub)
                if not mine:
                    del _subs[user_id]

