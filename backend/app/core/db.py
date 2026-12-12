"""Owner: Ayan. Baza de date: tabelele și conexiunea.

- În Docker: PostgreSQL (serviciul `db` din docker-compose.yml), prin DATABASE_URL.
- Local, fără Docker: SQLite în backend/.state/valuri.db (ignorat de git), fără nicio configurare.
- În teste: `sqlite://` (în memorie).

Catalogul (evenimente, artiști, produse) rămâne în JSON-urile din app/data: e doar de citit.
În baza de date stau datele care se schimbă: conturi, sesiuni, coduri OTP, coșuri, comenzi, bilete, stoc.
Tabelele se creează singure la pornire (create_all); nu avem migrații, schema e mică.
"""
from __future__ import annotations

import os
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
)
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import StaticPool

DEFAULT_SQLITE = Path(__file__).resolve().parents[2] / ".state" / "valuri.db"

metadata = MetaData()

users = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("email", String(254), nullable=False, unique=True),
    Column("password_hash", String(255), nullable=False),
    Column("first_name", String(60), nullable=False),
    Column("last_name", String(60), nullable=False),
    Column("phone", String(20)),
    Column("verified", Boolean, nullable=False, default=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

otp_codes = Table(
    "otp_codes",
    metadata,
    Column("email", String(254), primary_key=True),
    Column("code_hash", String(64), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("sent_at", DateTime(timezone=True), nullable=False),
    Column("attempts", Integer, nullable=False, default=0),
)

sessions = Table(
    "sessions",
    metadata,
    Column("token_hash", String(64), primary_key=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
)

carts = Table(
    "carts",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("data", JSON, nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)

orders = Table(
    "orders",
    metadata,
    Column("number", String(32), primary_key=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("email", String(254), nullable=False, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("grand_total", Float, nullable=False),
    Column("data", JSON, nullable=False),
)

tickets = Table(
    "tickets",
    metadata,
    Column("code", String(16), primary_key=True),
    Column("order_number", String(32), ForeignKey("orders.number", ondelete="CASCADE"), nullable=False, index=True),
    Column("sku", String(60), nullable=False),
    Column("status", String(20), nullable=False),
    Column("holder_name", String(120)),
    Column("valid_on", String(60)),
    Column("checked_in_at", String(40)),
)

stock = Table(
    "stock",
    metadata,
    Column("sku", String(60), primary_key=True),
    Column("qty", Integer, nullable=False),
)

meta = Table(
    "meta",
    metadata,
    Column("key", String(40), primary_key=True),
    Column("value", String(255), nullable=False),
)


def database_url() -> str:
    url = os.environ.get("DATABASE_URL", "").strip()
    if url:
        return normalize_url(url)
    DEFAULT_SQLITE.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{DEFAULT_SQLITE.as_posix()}"


def normalize_url(url: str) -> str:
    """Platformele de deploy dau `postgres://` sau `postgresql://`; noi folosim driverul psycopg 3."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def make_engine(url: str | None = None) -> Engine:
    url = url or database_url()
    if url.startswith("sqlite"):
        kw: dict = {"connect_args": {"check_same_thread": False}}
        if url in ("sqlite://", "sqlite:///:memory:"):
            kw["poolclass"] = StaticPool
        return create_engine(url, **kw)
    return create_engine(url, pool_pre_ping=True)


def init_db(engine: Engine, attempts: int = 30) -> None:
    """Creează tabelele. Postgres poate porni mai greu decât backend-ul, așa că reîncercăm câteva secunde."""
    for i in range(attempts):
        try:
            metadata.create_all(engine)
            return
        except OperationalError:
            if i == attempts - 1:
                raise
            print("[db] baza de date nu răspunde încă, reîncerc...")
            time.sleep(1)


def upsert(conn: Connection, table: Table, rows: list[dict]) -> None:
    """INSERT ... ON CONFLICT DO UPDATE, pe cheia primară. Merge și pe Postgres, și pe SQLite."""
    if not rows:
        return
    if conn.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    key = [c.name for c in table.primary_key.columns]
    stmt = insert(table)
    update = {c.name: stmt.excluded[c.name] for c in table.columns if c.name not in key}
    conn.execute(stmt.on_conflict_do_update(index_elements=key, set_=update), rows)


def utc(d: datetime | None) -> datetime | None:
    """SQLite pierde fusul orar la citire; toate orele din bază sunt în UTC."""
    if d is not None and d.tzinfo is None:
        return d.replace(tzinfo=timezone.utc)
    return d
