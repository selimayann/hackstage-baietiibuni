"""Owner: Ayan. Loc generic în baza de date pentru datele celorlalte module (comunitate, festival, studio).

Fiecare modul își ține datele care trebuie păstrate între reporniri aici, fără tabele sau fișiere proprii:

    from app.core import docstore
    docstore.put("community.follows", f"{user_id}:{artist_slug}", {"user_id": user_id, "artist_slug": artist_slug})
    docstore.find("community.follows", artist_slug="corali")     # toate documentele cu acel câmp
    docstore.get("community.follows", f"{user_id}:{artist_slug}")
    docstore.delete("community.follows", f"{user_id}:{artist_slug}")

Numele colecției începe cu modulul tău (`community.`, `festival.`, `studio.`), ca să nu se calce.
Valoarea e un dict care se poate scrie ca JSON (fără datetime: folosește text ISO).
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import delete as sql_delete
from sqlalchemy import select

from app.core import db
from app.core.store import store


def _check(collection: str, key: str | None = None) -> None:
    if not collection or len(collection) > 60:
        raise ValueError("docstore: numele colecției trebuie să aibă între 1 și 60 de caractere")
    if key is not None and (not key or len(key) > 120):
        raise ValueError("docstore: cheia trebuie să aibă între 1 și 120 de caractere")


def put(collection: str, key: str, value: dict) -> None:
    """Scrie documentul (îl înlocuiește dacă există)."""
    key = str(key)
    _check(collection, key)
    if not isinstance(value, dict):
        raise ValueError("docstore: valoarea trebuie să fie un dict")
    with store.engine.begin() as conn:
        db.upsert(conn, db.docs, [{
            "collection": collection, "key": key, "data": value, "updated_at": datetime.now(timezone.utc),
        }])


def get(collection: str, key: str) -> dict | None:
    key = str(key)
    _check(collection, key)
    with store.engine.connect() as conn:
        data = conn.execute(
            select(db.docs.c.data).where(db.docs.c.collection == collection, db.docs.c.key == key)
        ).scalar()
    return dict(data) if data is not None else None


def find(collection: str, **equals) -> list[dict]:
    """Documentele din colecție la care fiecare câmp dat e egal cu valoarea dată. Fără filtre: toate."""
    _check(collection)
    with store.engine.connect() as conn:
        rows = conn.execute(
            select(db.docs.c.data).where(db.docs.c.collection == collection).order_by(db.docs.c.key)
        ).scalars().all()
    return [dict(d) for d in rows if all(d.get(k) == v for k, v in equals.items())]


def keys(collection: str) -> list[str]:
    _check(collection)
    with store.engine.connect() as conn:
        return list(conn.execute(
            select(db.docs.c.key).where(db.docs.c.collection == collection).order_by(db.docs.c.key)
        ).scalars())


def delete(collection: str, key: str) -> None:
    key = str(key)
    _check(collection, key)
    with store.engine.begin() as conn:
        conn.execute(sql_delete(db.docs).where(db.docs.c.collection == collection, db.docs.c.key == key))
