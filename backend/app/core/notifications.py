"""Owner: Ayan. Notificări în aplicație (nu trimitem SMS, email sau push).

Pentru celelalte module:

    from app.core import notifications
    notifications.notify(user_id, "community", "Luna Vâlcu a postat", "Un sneak peek nou", link="/artist/luna-valcu")
    notifications.notify_role("organizer", "safety", "Zona scenei se umple", "Estimare: periculos în 30 de minute")

`kind` e unul dintre KINDS. Frontend-ul cere lista din nou la câteva secunde (GET /api/me/notifications).
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, insert, select, update

from app.core import db
from app.core.store import store

KINDS = ("gate", "family", "community", "wallet", "presale", "resale", "points", "safety", "system")
MAX_LIST = 50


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
