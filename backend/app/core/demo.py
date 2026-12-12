"""Owner: Ayan. Conturile de demo: un fan, un părinte cu copil minor, un artist, un organizator.

Se creează la pornire doar cu DEMO_SEED=1 și doar dacă DEMO_PASSWORD e setată (parola nu stă în repo).
Rularea repetată e sigură: conturile existente sunt aduse la zi, nu duplicate.
Numele de pe brățări și numerele lor sunt cele din firmware-ul porții (hardware/firmware, lista FANS).
"""
from __future__ import annotations

import os
from datetime import datetime, timezone

from sqlalchemy import insert, select, update

from app.core import auth, db, family, points, subscriptions
from app.core.store import store

DOMAIN = "wavez.demo"
DEMO_ARTIST = "luna-valcu"

# (email, prenume, nume, rol, data nașterii, limbă, țară, brățară: (nume, ble_id) sau None)
ACCOUNTS = [
    (f"ioana@{DOMAIN}", "Ioana", "Marin", "fan", "1999-04-12", "ro", "RO", ("Ioana", 3)),
    (f"mama@{DOMAIN}", "Maria", "Ionescu", "fan", "1984-09-03", "ro", "RO", ("Maria", 2)),
    (f"andrei@{DOMAIN}", "Andrei", "Ionescu", "fan", "2011-08-20", "ro", "RO", ("Andrei", 1)),
    (f"lena@{DOMAIN}", "Lena", "Fischer", "fan", "2001-01-27", "de", "DE", None),
    (f"artist@{DOMAIN}", "Luna", "Vâlcu", "artist", "1995-06-15", "ro", "RO", None),
    (f"organizator@{DOMAIN}", "Radu", "Stan", "organizer", "1988-02-10", "ro", "RO", None),
]


def enabled() -> bool:
    return os.environ.get("DEMO_SEED", "0") == "1" and bool(os.environ.get("DEMO_PASSWORD", "").strip())


def seed() -> list[str]:
    """Creează sau aduce la zi conturile de demo. Întoarce emailurile lor (gol dacă seed-ul e oprit)."""
    if not enabled():
        if os.environ.get("DEMO_SEED", "0") == "1":
            print("[demo] DEMO_SEED=1, dar DEMO_PASSWORD lipseste: conturile demo nu se creeaza")
        return []
    password = os.environ["DEMO_PASSWORD"].strip()
    ids: dict[str, int] = {}
    with store.engine.begin() as conn:
        for email, first, last, role, born, lang, country, _ in ACCOUNTS:
            fields = {
                "first_name": first, "last_name": last, "role": role, "birth_date": born, "language": lang,
                "country": country, "verified": True,
                "artist_slug": DEMO_ARTIST if role == "artist" and DEMO_ARTIST in store.artists else None,
            }
            row = conn.execute(select(db.users).where(db.users.c.email == email)).mappings().first()
            if row:
                if not auth.check_password(password, row["password_hash"]):
                    fields["password_hash"] = auth.hash_password(password)
                conn.execute(update(db.users).where(db.users.c.id == row["id"]).values(**fields))
                ids[email] = row["id"]
            else:
                ids[email] = conn.execute(insert(db.users).values(
                    email=email, password_hash=auth.hash_password(password), created_at=datetime.now(timezone.utc),
                    **fields)).inserted_primary_key[0]
        parent, child = ids[f"mama@{DOMAIN}"], ids[f"andrei@{DOMAIN}"]
        links = db.family_links
        if conn.execute(select(links.c.parent_id).where(
                links.c.parent_id == parent, links.c.child_id == child)).first() is None:
            conn.execute(insert(links).values(parent_id=parent, child_id=child, created_at=datetime.now(timezone.utc)))
    for email, *_rest, band in ACCOUNTS:
        if band and family.get_wristband(ids[email]) is None:
            try:
                family.set_wristband(ids[email], band[0], ble_id=band[1])
            except Exception as exc:  # numele sau numărul e luat de un cont real: demo-ul merge și fără
                print(f"[demo] bratara {band[0]} nu a putut fi legata: {type(exc).__name__}")
    ioana = ids[f"ioana@{DOMAIN}"]
    if points.lifetime(ioana) == 0:  # aproape de nivelul Maree: o abonare o urcă sub ochii juriului
        points.award(ioana, "attendance", 420, "Concertele la care ai fost anul trecut")
    # Lena e abonată la artistul demo: când artistul trimite un mesaj, ea îl primește în germană.
    lena = ids[f"lena@{DOMAIN}"]
    if DEMO_ARTIST in store.artists and not any(s["artist_slug"] == DEMO_ARTIST for s in subscriptions.mine(lena)):
        available = subscriptions.tiers(DEMO_ARTIST)
        if available:
            subscriptions.subscribe(auth.get_user(lena), DEMO_ARTIST, available[0]["id"])
    print(f"[demo] {len(ids)} conturi demo pregatite")
    return list(ids)
