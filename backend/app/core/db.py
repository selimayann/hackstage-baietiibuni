"""Owner: Ayan. Baza de date: tabelele și conexiunea.

- În Docker: PostgreSQL (serviciul `db` din docker-compose.yml), prin DATABASE_URL.
- Local, fără Docker: SQLite în backend/.state/valuri.db (ignorat de git), fără nicio configurare.
- În teste: `sqlite://` (în memorie).

Catalogul (evenimente, artiști, produse) rămâne în JSON-urile din app/data: e doar de citit.
În baza de date stau datele care se schimbă: conturi, sesiuni, coduri OTP, coșuri, comenzi, bilete, stoc,
iar pentru WAVEZ: notificări, familie, brățări, evenimente de la poartă, portofel, puncte, abonamente,
pozițiile autobuzelor și locurile lor ocupate,
și `docs` (locul generic în care își țin datele celelalte module, prin app/core/docstore.py).

Tabelele se creează singure la pornire (create_all). Coloanele adăugate ulterior unui tabel care există deja
le pune `migrate()` cu ALTER TABLE ... ADD COLUMN, deci o bază veche (de exemplu cea publică) se aduce singură la zi.
Regula pentru o coloană nouă: fie acceptă NULL, fie are `server_default`.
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
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CreateColumn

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
    # WAVEZ: rolul (fan, artist, organizer), artistul administrat, data nașterii (AAAA-LL-ZZ), limba și țara
    Column("role", String(20), nullable=False, server_default="fan"),
    Column("artist_slug", String(60)),
    Column("birth_date", String(10)),
    Column("language", String(8), nullable=False, server_default="ro"),
    Column("country", String(2)),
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
    # WAVEZ: contul căruia cumpărătorul i-a dat biletul (un copil legat de contul lui)
    Column("assigned_to", Integer),
    # Autobuze (#276): cursa și locul numerotat de pe biletul de autobuz. NULL la toate celelalte bilete.
    Column("run_id", String(60)),
    Column("seat", String(8)),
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

# ------------------------------------------------ WAVEZ

# Locul generic pentru datele celorlalte module (comunitate, festival, studio). Vezi app/core/docstore.py.
docs = Table(
    "docs",
    metadata,
    Column("collection", String(60), primary_key=True),
    Column("key", String(120), primary_key=True),
    Column("data", JSON, nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)

notifications = Table(
    "notifications",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("kind", String(20), nullable=False),
    Column("title", String(160), nullable=False),
    Column("body", Text, nullable=False),
    Column("link", String(200)),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("read", Boolean, nullable=False, default=False),
)

family_links = Table(
    "family_links",
    metadata,
    Column("parent_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("child_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

family_invites = Table(
    "family_invites",
    metadata,
    Column("code", String(12), primary_key=True),
    Column("parent_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("expires_at", DateTime(timezone=True), nullable=False),
)

# Brățara leagă numele trimis de poartă (firmware-ul lui Petru) de contul din aplicație.
wristbands = Table(
    "wristbands",
    metadata,
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("display_name", String(60), nullable=False),
    Column("name_key", String(60), nullable=False, unique=True),  # numele cu litere mici: comparația nu ține de majuscule
    Column("ble_id", Integer, nullable=False, unique=True),
    Column("rfid_uid", String(32)),
)

gate_events = Table(
    "gate_events",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("created_at", DateTime(timezone=True), nullable=False, index=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("fan_name", String(80), nullable=False),
    Column("event", String(30), nullable=False),
    Column("gate", String(60), nullable=False),
)

# Portofelul de festival: soldul e suma tranzacțiilor. Bani SIMULAȚI.
wallet_tx = Table(
    "wallet_tx",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("type", String(20), nullable=False),
    Column("amount", Float, nullable=False),
    Column("description", String(200), nullable=False),
    Column("vendor", String(80)),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

points_ledger = Table(
    "points_ledger",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("reason", String(20), nullable=False),
    Column("amount", Integer, nullable=False),
    Column("description", String(200), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    # Doar la punctele „o dată pe zi”: `cont:motiv:AAAA-LL-ZZ`. Indexul unic oprește a doua scriere din aceeași
    # zi, chiar dacă două cereri ajung deodată în procese diferite. La restul e NULL (NULL-urile nu se ciocnesc).
    Column("once_key", String(60)),
    Index("uq_points_ledger_once_key", "once_key", unique=True),
)

subscriptions = Table(
    "subscriptions",
    metadata,
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("artist_slug", String(60), primary_key=True, index=True),
    Column("tier_id", String(40), nullable=False),
    Column("since", DateTime(timezone=True), nullable=False),
    Column("active", Boolean, nullable=False, default=True),
)

# WAVEZ 2: „găsește-ți oamenii”. Păstrăm doar ULTIMUL loc al fiecăruia, fără istoric.
locations = Table(
    "locations",
    metadata,
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("sharing", Boolean, nullable=False, default=False),
    Column("lat", Float),
    Column("lng", Float),
    Column("accuracy", Float),
    Column("zone", String(60)),
    Column("source", String(12)),   # gps, manual, relay (alt telefon), beacon (placă), gate (poartă)
    Column("label", String(80)),
    Column("seen_at", DateTime(timezone=True)),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)

friend_groups = Table(
    "friend_groups",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(40), nullable=False),
    Column("code", String(12), nullable=False, unique=True),
    Column("owner_id", Integer),
    Column("meet_zone", String(60)),
    Column("meet_lat", Float),
    Column("meet_lng", Float),
    Column("meet_note", String(120)),
    Column("meet_by", Integer),
    Column("meet_at", DateTime(timezone=True)),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

group_members = Table(
    "group_members",
    metadata,
    Column("group_id", Integer, ForeignKey("friend_groups.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True),
    Column("joined_at", DateTime(timezone=True), nullable=False),
)

# WAVEZ 2: reducerile date de Helios. Cel mult una pe cont într-o rundă pornită de organizator.
discounts = Table(
    "discounts",
    metadata,
    Column("code", String(16), primary_key=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("round", Integer, nullable=False, default=1),
    Column("percent", Integer, nullable=False),
    Column("reason", String(200)),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("used_at", DateTime(timezone=True)),
    Column("used_order", String(32)),
    UniqueConstraint("user_id", "round", name="uq_discounts_user_round"),
)

# Autobuze (#276, app/core/bus.py). Păstrăm doar ULTIMA poziție a fiecărei curse, fără istoric.
bus_positions = Table(
    "bus_positions",
    metadata,
    Column("run_id", String(60), primary_key=True),
    Column("lat", Float, nullable=False),
    Column("lng", Float, nullable=False),
    Column("heading", Float),   # grade, 0 = nord
    Column("speed", Float),     # km/h
    Column("at", DateTime(timezone=True), nullable=False),
)

# Locurile numerotate ocupate pe o cursă. Cheia primară (cursă, loc) e constrângerea unică: baza refuză
# al doilea rând pentru același loc, chiar dacă două plăți ajung deodată.
bus_seats = Table(
    "bus_seats",
    metadata,
    Column("run_id", String(60), primary_key=True),
    Column("seat", String(8), primary_key=True),
    Column("ticket_code", String(16), index=True),
    Column("user_id", Integer),
    Column("created_at", DateTime(timezone=True), nullable=False),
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
            migrate(engine)
            return
        except OperationalError:
            if i == attempts - 1:
                raise
            print("[db] baza de date nu raspunde inca, reincerc...")
            time.sleep(1)


def migrate(engine: Engine) -> list[str]:
    """Adaugă coloanele și indexurile care lipsesc din tabelele existente (create_all nu atinge un tabel deja creat).

    Întoarce lista celor adăugate, ca `tabel.coloană` sau `tabel.index`. Nu șterge și nu modifică nimic.
    """
    added: list[str] = []
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in metadata.sorted_tables:
            have = {c["name"] for c in insp.get_columns(table.name)}
            for column in table.columns:
                if column.name in have:
                    continue
                if not column.nullable and column.server_default is None:
                    raise RuntimeError(f"{table.name}.{column.name}: o coloană nouă NOT NULL are nevoie de server_default")
                ddl = CreateColumn(column).compile(dialect=engine.dialect)
                conn.execute(text(f"ALTER TABLE {table.name} ADD COLUMN {ddl}"))
                added.append(f"{table.name}.{column.name}")
            known = {i["name"] for i in insp.get_indexes(table.name)}
            for index in table.indexes:
                if index.name and index.name not in known:
                    index.create(conn)
                    added.append(f"{table.name}.{index.name}")
    if added:
        print(f"[db] coloane si indexuri noi: {', '.join(added)}")  # fără diacritice: consola de Windows poate să nu le știe
    return added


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
