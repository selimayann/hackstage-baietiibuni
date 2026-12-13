"""Owner: Ayan. Conturile de demo: un fan, un părinte cu copil minor, un artist, un organizator, un șofer.

Se creează la pornire doar cu DEMO_SEED=1 și doar dacă DEMO_PASSWORD e setată (parola nu stă în repo).
Rularea repetată e sigură: conturile existente sunt aduse la zi, nu duplicate.
Numele de pe brățări și numerele lor sunt cele din firmware-ul porții (hardware/firmware, lista FANS).
"""
from __future__ import annotations

import os
import time
from datetime import datetime, timezone

from sqlalchemy import insert, select, update

from app.core import auth, db, docstore, family, location, points, resale, services, subscriptions
from app.core.errors import NotFound
from app.core.store import store

DOMAIN = "wavez.demo"
DEMO_ARTIST = "luna-valcu"
# Fiecare cont de artist și artistul lui. Contul lui Ian e o simulare pentru demo (nu e contul lui real): cu el
# aprobăm merch-ul făcut din reluarea concertului IAN de la Beach, Please! („Captură live”).
ARTIST_OF = {f"artist@{DOMAIN}": DEMO_ARTIST, f"ian@{DOMAIN}": "ian"}
DEMO_TICKET = "LV0710-GA"   # bilet simplu, fără alegeri, la un concert care n-a avut loc încă
DEMO_RESALE_PRICE = 45.0    # sub prețul plătit (59 lei + taxe)

# (email, prenume, nume, rol, data nașterii, limbă, țară, brățară: (nume, ble_id, cip RFID) sau None)
# Cipurile sunt cele din `FANS` din firmware (#183), ca standul să găsească omul după brățară.
ACCOUNTS = [
    (f"ioana@{DOMAIN}", "Ioana", "Marin", "fan", "1999-04-12", "ro", "RO", ("Ioana", 3, "55667788")),
    (f"mama@{DOMAIN}", "Maria", "Ionescu", "fan", "1984-09-03", "ro", "RO", ("Maria", 2, "11223344")),
    (f"andrei@{DOMAIN}", "Andrei", "Ionescu", "fan", "2011-08-20", "ro", "RO", ("Andrei", 1, "A1B2C3D4")),
    (f"lena@{DOMAIN}", "Lena", "Fischer", "fan", "2001-01-27", "de", "DE", None),
    (f"artist@{DOMAIN}", "Luna", "Vâlcu", "artist", "1995-06-15", "ro", "RO", None),
    (f"ian@{DOMAIN}", "Ian", "(demo)", "artist", "1995-01-01", "ro", "RO", None),
    (f"organizator@{DOMAIN}", "Radu", "Stan", "organizer", "1988-02-10", "ro", "RO", None),
    # drumul (#276): același cont e șoferul de autobuz (rolul `driver`, „Modul șofer” al lui Robert) și șoferul
    # NIBIRU Certified din carpooling (core/carpool.py); Dan e fanul care ia oameni în mașina lui
    (f"sofer@{DOMAIN}", "Mihai", "Dobre", "driver", "1986-11-02", "ro", "RO", None),
    (f"dan@{DOMAIN}", "Dan", "Pavel", "fan", "1996-05-21", "ro", "RO", None),
]


# Pe pagina de intrare în cont (#205): cine e fiecare cont de demo, ca juriul să intre dintr-un click.
# Ordinea e cea de pe pagină. Descrierile nu promit nimic ce contul n-are (Ioana, de exemplu, nu e abonată).
# Lena nu mai apare pe pagină (cerut de Ayan, 12 dec): contul rămâne, e prietena Ioanei de pe hartă.
PROFILES = {
    f"mama@{DOMAIN}": ("parent", "Părinte", "Maria are grijă de Andrei: îi pune bani pe brățară și primește alertele de la poartă."),
    f"andrei@{DOMAIN}": ("child", "Copil", "Andrei are sub 18 ani: cont protejat, fără alcool în portofel, legat de mama lui."),
    f"ioana@{DOMAIN}": ("adult", "Adult", "Ioana e fan: puncte, presale, gașca de prieteni pe hartă."),
    f"artist@{DOMAIN}": ("artist", "Artist", "Contul de artist al demo-ului: studioul, postările și abonații din pagina artistului."),
    f"ian@{DOMAIN}": ("artist", "Artist: Ian (simulare)", "Simulăm contul lui Ian: aprobă merch-ul făcut de AI din concertul lui de la Beach, Please!."),
    f"organizator@{DOMAIN}": ("organizer", "Organizator (admin)", "Radu organizează: reducerile, poarta și editorul de planete."),
    f"sofer@{DOMAIN}": ("driver", "Șofer", "Mihai e șofer: conduce autobuzul festivalului și face curse NIBIRU Certified, cu tarif fix din parcare."),
}


def accounts() -> list[dict]:
    """Conturile de demo pentru pagina de intrare. Gol când demo-ul e oprit."""
    if not enabled():
        return []
    rows = {a[0]: a for a in ACCOUNTS}
    return [{"email": email, "first_name": rows[email][1], "last_name": rows[email][2], "kind": kind, "label": label, "about": about}
            for email, (kind, label, about) in PROFILES.items() if email in rows]


def login(email: str) -> tuple[dict, str | None]:
    """Intrarea dintr-un click într-un cont de demo. Merge doar cu demo-ul pornit și doar pentru conturile de mai sus."""
    email = (email or "").strip().lower()
    if not enabled() or email not in {a[0] for a in ACCOUNTS}:
        raise NotFound("Contul de demo nu există.")
    return auth.login(email, os.environ["DEMO_PASSWORD"].strip())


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
                "artist_slug": ARTIST_OF.get(email) if role == "artist" and ARTIST_OF.get(email) in store.artists else None,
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
        current = family.get_wristband(ids[email]) if band else None
        if band and (current is None or not current.get("rfid_uid")):   # și brățările demo mai vechi primesc cipul
            try:
                if current is None:
                    family.set_wristband(ids[email], band[0], ble_id=band[1], rfid_uid=band[2])
                else:
                    family.set_wristband(ids[email], current["display_name"], rfid_uid=band[2])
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
    try:
        _seed_tickets(ids[f"mama@{DOMAIN}"], lena)
    except Exception as exc:  # biletele de demo sunt un plus: conturile merg și fără ele
        print(f"[demo] biletele demo nu au putut fi pregatite: {type(exc).__name__}")
    try:
        _seed_location(ids)
    except Exception as exc:  # și fără grupul de demo, conturile merg
        print(f"[demo] grupul demo nu a putut fi pregatit: {type(exc).__name__}")
    try:
        from app.core import carpool

        carpool.seed_demo({"certified": ids[f"sofer@{DOMAIN}"], "carpool": ids[f"dan@{DOMAIN}"]})
    except Exception as exc:  # cursele de demo sunt un plus
        print(f"[demo] cursele demo nu au putut fi pregatite: {type(exc).__name__}")
    try:
        from app.core import merch

        merch.seed_demo(ids[f"artist@{DOMAIN}"])   # galeria de merch nu e goală pe o bază nouă
    except Exception as exc:  # modelele de demo sunt un plus
        print(f"[demo] merch-ul demo nu a putut fi pregatit: {type(exc).__name__}")
    print(f"[demo] {len(ids)} conturi demo pregatite")
    return list(ids)


# WAVEZ 2: pe unde „umblă” conturile de demo. Locurile sunt SIMULATE și scriu asta în etichetă.
DEMO_GROUP = "Gașca de la mare"
DEMO_ROUTES = {
    f"lena@{DOMAIN}": ("scena-plajei", "faleza", "fata-scenei", "curtea-cu-nuci"),
    f"andrei@{DOMAIN}": ("fata-scenei", "scena-plajei", "camping", "faleza"),
}
DEMO_PLACE_LABEL = "cont de demo: loc simulat"
_STEP_SECONDS = 600     # la 10 minute trec în zona următoare
_REAL_PLACE_WINS_SECONDS = 1800   # un loc real (ales de om, brățară, poartă) rămâne neatins o jumătate de oră
_last_refresh = 0.0


def _seed_location(ids: dict[str, int]) -> None:
    """Ioana și Lena sunt într-un grup cu punct de întâlnire, iar Lena și Andrei își împart locația, ca harta
    cu prieteni și pagina Familie să nu fie goale. Se face o singură dată: ce schimbă omul apoi rămâne."""
    if docstore.get("core.demo", "location"):
        return
    ioana, lena = auth.get_user(ids[f"ioana@{DOMAIN}"]), auth.get_user(ids[f"lena@{DOMAIN}"])
    group = location.create_group(ioana, DEMO_GROUP)[-1]
    location.join_group(lena, group["code"])
    if location.zone("faleza"):
        location.set_meeting_point(ioana, group["id"], "faleza", note="La steagul albastru, după concert.")
    for email in DEMO_ROUTES:
        location.set_sharing(auth.get_user(ids[email]), True)
    docstore.put("core.demo", "location", {"group": group["id"]})
    refresh_places(force=True)


def refresh_places(force: bool = False) -> None:
    """Ține „vii” locurile conturilor de demo (altfel ar dispărea după 24 de ore). Cel mult o dată pe minut.
    Dacă omul a oprit împărțirea locației pe contul de demo, nu se întâmplă nimic."""
    global _last_refresh
    if not enabled() or (not force and time.monotonic() - _last_refresh < 60):
        return
    _last_refresh = time.monotonic()
    step = int(time.time() // _STEP_SECONDS)
    with store.engine.connect() as conn:
        ids = dict(conn.execute(select(db.users.c.email, db.users.c.id).where(db.users.c.email.in_(list(DEMO_ROUTES)))).all())
    for n, (email, route) in enumerate(DEMO_ROUTES.items()):
        zones = [z for z in route if location.zone(z)]
        if email not in ids or not zones:
            continue
        place = location.status(ids[email])["place"]
        if place and place["label"] != DEMO_PLACE_LABEL:
            # Locul e real (ales de om, de la brățară, de la poartă): simulatorul nu-l calcă cât e proaspăt.
            seen = datetime.fromisoformat(place["seen_at"])
            if (datetime.now(timezone.utc) - seen).total_seconds() < _REAL_PLACE_WINS_SECONDS:
                continue
        location.set_place(ids[email], zones[(step + n) % len(zones)], label=DEMO_PLACE_LABEL)


def _buy(user: dict, qty: int) -> dict:
    """O comandă de demo pe contul dat (plată SIMULATĂ, ca orice checkout din aplicație)."""
    cart = services.create_cart()["id"]
    services.add_item(cart, DEMO_TICKET, qty, user_id=user["id"])
    contact = {"email": user["email"], "first_name": user["first_name"], "last_name": user["last_name"], "phone": "0700000000"}
    return services.checkout(cart, contact, True, "mock_card", user_id=user["id"])


def _seed_tickets(mama_id: int, lena_id: int) -> None:
    """Mama are două bilete (unul îl poate da lui Andrei din pagina Familie), iar Lena are un bilet la
    revânzare, ca pagina să nu fie goală. Dacă biletul Lenei s-a vândut, la următoarea pornire pune altul."""
    if DEMO_TICKET not in store.products:
        return
    done = docstore.get("core.demo", "tickets") or {}
    if done.get("mama_order") not in store.orders:
        done["mama_order"] = _buy(auth.get_user(mama_id), 2)["number"]
        docstore.put("core.demo", "tickets", done)
    if not any(l["status"] == "active" for l in resale.mine(lena_id)):
        lena = auth.get_user(lena_id)
        code = _buy(lena, 1)["tickets"][0]["code"]
        resale.create(lena, code, DEMO_RESALE_PRICE)
