"""Owner: Petru. Umple baza WAVEZ (Supabase sau orice PostgreSQL) cu MULTE date de demo, ca aplicația să pară plină.

Toți oamenii sunt INVENTAȚI (nume generate, emailuri @fan.wavez.demo). Plățile sunt SIMULATE, ca peste tot în aplicație.
Nu pune clipuri sau filmări (nici în comunitate, nici în postări) și nu scrie nimic în numele artiștilor reali:
fanii doar urmăresc, dau like, votează orașe și comentează.

Ce trece prin funcțiile aplicației (formatul e exact cel pe care îl așteaptă codul): conturile demo (`demo.seed`),
comenzile și biletele (`services.checkout`), biletele date copiilor, revânzarea, abonamentele, comunitatea.
Ce se scrie direct în tabele, pentru viteză și ca să aibă ore împrăștiate în timp: istoricul de la poartă, portofelul,
punctele, notificările, locurile pe hartă, grupurile de prieteni, reducerile, autobuzele.

Rulare (din backend/, cu venv-ul backend-ului):
    .venv\\Scripts\\python ..\\hardware\\supabase\\seed_demo.py              # ia SUPABASE_DB_URL din backend/.env
    .venv\\Scripts\\python ..\\hardware\\supabase\\seed_demo.py --fans 300   # mai puțini oameni
    SEED_DATABASE_URL=postgresql://... python ...                           # altă bază

Se rulează o singură dată pe o bază: a doua oară se oprește (marcajul `seed.demo` din tabelul `docs`), dacă nu dai --force.
Parola conturilor generate e aleatoare și nu se afișează: conturile sunt pentru volum, nu pentru intrat în ele.
Conturile demo (ioana, mama, ...) primesc parola din DEMO_PASSWORD; fără ea, una aleatoare, pe care backend-ul
o înlocuiește singur la pornire cu DEMO_PASSWORD-ul lui.
"""
from __future__ import annotations

import argparse
import os
import random
import re
import secrets
import string
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote

BACKEND = Path(__file__).resolve().parents[2] / "backend"


def _target_url() -> str:
    url = os.environ.get("SEED_DATABASE_URL", "").strip()
    if not url:
        env = BACKEND / ".env"
        for line in env.read_text(encoding="utf-8").splitlines() if env.exists() else []:
            m = re.match(r"\s*SUPABASE_DB_URL\s*=\s*(.+?)\s*$", line)
            if m:
                url = m.group(1).strip().strip("\"'")
    if not url:
        sys.exit("Lipsește SEED_DATABASE_URL sau SUPABASE_DB_URL în backend/.env")
    # parola poate avea caractere speciale (/ @ # ?) sau parantezele rămase din „[YOUR-PASSWORD]”
    m = re.match(r"^(postgres(?:ql)?(?:\+psycopg)?://)([^:/]+):(.*)@([^@]+)$", url)
    if m:
        scheme, user, pw, rest = m.groups()
        if pw.startswith("[") and pw.endswith("]"):
            pw = pw[1:-1]
        if "%" not in pw:
            pw = quote(pw, safe="")
        url = f"{scheme}{user}:{pw}@{rest}"
    return url


parser = argparse.ArgumentParser(description="Populează baza WAVEZ cu date de demo.")
parser.add_argument("--fans", type=int, default=600, help="câți fani inventați (implicit 600)")
parser.add_argument("--orders", type=int, default=0, help="câte comenzi (implicit 1,5 × fani)")
parser.add_argument("--force", action="store_true", help="rulează chiar dacă baza a mai fost populată")
parser.add_argument("--events", default="", help="doar fani și bilete pentru evenimentele date (slug-uri, cu virgulă), pe o bază deja populată")
parser.add_argument("--resume", action="store_true", help="continuă o rulare căzută (după comenzi)")
parser.add_argument("--seed", type=int, default=2026, help="sămânța generatorului (aceleași date la fiecare rulare)")
args = parser.parse_args()

os.environ["DATABASE_URL"] = _target_url()
os.environ["DEMO_SEED"] = "1"
os.environ.setdefault("DEMO_PASSWORD", secrets.token_urlsafe(18))
os.environ["ANTHROPIC_API_KEY"] = ""   # fără apeluri AI din seed (moderare, verificări)
sys.path.insert(0, str(BACKEND))

from sqlalchemy import insert, select, update  # noqa: E402
from sqlalchemy.exc import OperationalError  # noqa: E402

from app.core import auth, db, demo, docstore, family, location, resale, services, subscriptions  # noqa: E402
from app.core.store import store  # noqa: E402
from app.community import moderation, store as community  # noqa: E402
from app.core import wallet  # noqa: E402
from app.festival import gates as festival_gates  # noqa: E402

moderation.check = moderation._local   # moderarea locală, fără AI

rnd = random.Random(args.seed)
NOW = datetime.now(timezone.utc)
FANS = args.fans
ORDERS = args.orders or int(FANS * 1.5)

FIRST_RO = ["Andreea", "Bianca", "Carmen", "Daria", "Elena", "Gabriela", "Ilinca", "Ioana", "Irina", "Larisa", "Maria",
            "Miruna", "Oana", "Raluca", "Sara", "Sofia", "Teodora", "Ana", "Alexandra", "Diana", "Ruxandra", "Delia",
            "Alexandru", "Andrei", "Bogdan", "Cristian", "Darius", "Eduard", "Florin", "George", "Horia", "Ionuț",
            "Luca", "Matei", "Mihai", "Radu", "Răzvan", "Sebastian", "Ștefan", "Tudor", "Vlad", "Victor", "Paul",
            "Rareș", "Sorin", "Cosmin", "Robert", "Denis", "Adrian", "Emil"]
LAST_RO = ["Popescu", "Ionescu", "Popa", "Dumitru", "Stan", "Stoica", "Gheorghe", "Matei", "Ciobanu", "Rusu", "Munteanu",
           "Constantin", "Marin", "Tudor", "Dobre", "Barbu", "Nistor", "Florea", "Ene", "Dinu", "Toma", "Lazăr",
           "Moldovan", "Neagu", "Preda", "Sandu", "Voicu", "Radu", "Mihai", "Pavel", "Badea", "Cristea", "Oprea"]
FOREIGN = [("Lena", "Weber", "de", "DE"), ("Jonas", "Becker", "de", "DE"), ("Emma", "Rossi", "en", "IT"),
           ("Luca", "Bianchi", "en", "IT"), ("Chloé", "Martin", "en", "FR"), ("Mateo", "García", "en", "ES"),
           ("Zofia", "Nowak", "en", "PL"), ("Petar", "Ivanov", "en", "BG"), ("Noah", "Smith", "en", "GB"),
           ("Mia", "Novák", "en", "CZ"), ("Ana", "Popović", "en", "RS"), ("Dmitri", "Rusu", "ro", "MD")]
COMMENTS = ["Abia aștept să o aud live!", "Ne vedem în primul rând 🌊", "Cel mai bun refren de anul ăsta.",
            "Vin cu toată gașca din Cluj.", "Prima dată la festival, sunt emoționată!", "Repede, mai vreau!",
            "Asta o să fie piesa verii.", "Am luat biletele în prima zi de presale.", "Faleza la apus, perfect.",
            "Cineva din Iași care vine cu mașina?", "Pielea de găină din primele secunde.", "Cântați-o la final, vă rog!",
            "Vin și cu sora mea mică, e prima ei dată.", "Mersi pentru avant-premieră!", "Cât de bine sună pe mare..."]
NOTIFS = [
    ("gate", "Ai intrat în festival", "Brățara ta a trecut pe la {gate}. Distracție plăcută!", "/familie"),
    ("wallet", "Bani adăugați pe brățară", "Ai {amount} lei pe brățară (bani simulați).", "/portofel"),
    ("points", "Ai primit puncte", "+{points} puncte pentru că ai fost la concert.", "/puncte"),
    ("presale", "Presale-ul se deschide mâine", "Ai acces din contul tău la 10:00, înaintea tuturor.", "/evenimente"),
    ("community", "Postare nouă de la un artist urmărit", "Intră să vezi ce e nou în comunitate.", "/comunitate"),
    ("resale", "Un bilet pe care îl urmăreai e la revânzare", "La un preț sub cel de pe bilet. Grăbește-te!", "/revanzare"),
    ("system", "Programul de azi e live", "Vezi cine cântă acum și ce urmează.", "/program"),
    ("safety", "E foarte cald pe plajă", "Barurile cu apă rece sunt marcate pe hartă. Hidratează-te!", "/harta"),
    ("family", "Andrei a cumpărat o limonadă", "18 lei, de la Limonăria (bani simulați).", "/familie"),
]


def step(title: str):
    print(f"\n[seed] {title} ...", flush=True)
    return time.monotonic()


def done(t0: float, what: str):
    print(f"[seed]   {what} ({time.monotonic() - t0:.1f}s)", flush=True)


def ago(max_days: float, min_days: float = 0) -> datetime:
    return NOW - timedelta(seconds=rnd.uniform(min_days * 86400, max_days * 86400))


def retry(fn, tries: int = 6):
    """Internetul spre Supabase mai cade o clipă (DNS, Wi-Fi): reîncercăm în loc să pierdem tot."""
    for i in range(tries):
        try:
            return fn()
        except OperationalError as exc:
            if i == tries - 1:
                raise
            print(f"[seed]   fără legătură cu baza ({type(exc.orig).__name__}), reîncerc în {3 * (i + 1)}s", flush=True)
            time.sleep(3 * (i + 1))


def bulk(table, rows: list[dict], chunk: int = 1000) -> int:
    def run():
        with store.engine.begin() as conn:
            for i in range(0, len(rows), chunk):
                conn.execute(insert(table), rows[i:i + chunk])
    retry(run)
    return len(rows)


def code(n: int = 6) -> str:
    return "".join(rnd.choice(string.ascii_uppercase + string.digits) for _ in range(n))


# ------------------------------------------------------------------ 0. baza, conturile demo
t = step("tabelele și conturile demo")
db.init_db(store.engine, attempts=3)
if docstore.get("seed.demo", "done") and not (args.force or args.events):
    sys.exit("[seed] baza a mai fost populată (docs: seed.demo/done). Folosește --force dacă vrei încă un rând de date.")
demo.seed()
with store.engine.connect() as conn:
    demo_ids = dict(conn.execute(select(db.users.c.email, db.users.c.id).where(db.users.c.email.like("%@wavez.demo"))).all())
done(t, f"{len(demo_ids)} conturi demo")

if args.events:
    args.resume = True   # refacem starea din bază, apoi doar evenimentele cerute
if not args.resume:
    # ------------------------------------------------------------------ 1. fanii
    t = step(f"{FANS} fani inventați")
    pw_hash = auth.hash_password(secrets.token_urlsafe(24))
    batch = f"{NOW:%m%d%H%M}"
    users = []
    for i in range(FANS):
        if rnd.random() < 0.12:
            first, last, lang, country = rnd.choice(FOREIGN)
        else:
            first, last, lang, country = rnd.choice(FIRST_RO), rnd.choice(LAST_RO), "ro", "RO"
        minor = rnd.random() < 0.16
        born = (datetime(2009, 1, 1) + timedelta(days=rnd.randint(0, 1400))) if minor else \
            (datetime(1972, 1, 1) + timedelta(days=rnd.randint(0, 12000)))
        plain = re.sub(r"[^a-z]", "", first.lower().translate(str.maketrans("ăâîșțéó", "aaistéo")))
        plain_last = re.sub(r"[^a-z]", "", last.lower().translate(str.maketrans("ăâîșțéóćí", "aaisteoci")))
        users.append({
            "email": f"{plain}.{plain_last}.{batch}{i}@fan.wavez.demo", "password_hash": pw_hash,
            "first_name": first, "last_name": last, "phone": f"07{rnd.randint(20000000, 99999999)}",
            "verified": True, "created_at": ago(400, 2), "role": "fan", "artist_slug": None,
            "birth_date": born.date().isoformat(), "language": lang, "country": country,
        })
    bulk(db.users, users)
    with store.engine.connect() as conn:
        rows = conn.execute(select(db.users).where(db.users.c.email.like(f"%.{batch}%@fan.wavez.demo"))).mappings().all()
    fans = [dict(r) for r in rows]
    adults = [u for u in fans if not auth.is_minor(u["birth_date"])]
    minors = [u for u in fans if auth.is_minor(u["birth_date"])]
    done(t, f"{len(fans)} fani ({len(minors)} minori)")

    # ------------------------------------------------------------------ 2. familiile
    t = step("familii (părinte → copii)")
    links, parents = [], []
    pool = minors[:]
    rnd.shuffle(pool)
    for parent in rnd.sample(adults, min(len(adults), max(1, len(pool) * 2 // 3))):
        if not pool:
            break
        kids = [pool.pop() for _ in range(min(len(pool), rnd.choice([1, 1, 1, 2, 2, 3])))]
        parents.append((parent, kids))
        links += [{"parent_id": parent["id"], "child_id": k["id"], "created_at": ago(60, 1)} for k in kids]
    bulk(db.family_links, links)
    done(t, f"{len(parents)} părinți, {len(links)} legături")

    # ------------------------------------------------------------------ 3. brățările
    t = step("brățări")
    with store.engine.connect() as conn:
        used_keys = {r[0] for r in conn.execute(select(db.wristbands.c.name_key))}
        max_ble = conn.execute(select(db.wristbands.c.ble_id).order_by(db.wristbands.c.ble_id.desc())).scalar() or 0
    bands, ble = [], max(100, max_ble + 1)
    for u in rnd.sample(fans, int(len(fans) * 0.7)):
        name = f"{u['first_name']}{rnd.randint(10, 9999)}"
        if name.lower() in used_keys:
            continue
        used_keys.add(name.lower())
        bands.append({"user_id": u["id"], "display_name": name, "name_key": name.lower(), "ble_id": ble,
                      "rfid_uid": secrets.token_hex(4).upper()})
        ble += 1
    bulk(db.wristbands, bands)
    band_of = {b["user_id"]: b for b in bands}
    done(t, f"{len(bands)} brățări")

    # ------------------------------------------------------------------ 4. comenzile și biletele (prin checkout-ul aplicației)
    t = step(f"{ORDERS} comenzi prin checkout (plată simulată)")
    buyable = [p for p in store.products.values()
               if not p.get("needs_selection") and p.get("kind") in ("ticket", "pass", "camping")]
    orders_made, tickets_by_user, failed = [], {}, 0
    parent_buyers = [p for p, _ in parents]
    kids_of = {p["id"]: kids for p, kids in parents}   # întâi părinții, ca să aibă bilete de dat copiilor
    for n in range(ORDERS):
        buyer = parent_buyers[n] if n < len(parent_buyers) else rnd.choice(adults)
        try:
            cart = services.create_cart()["id"]
            for p in rnd.sample(buyable, rnd.choice([1, 1, 1, 2])):
                qty = 1 + len(kids_of.get(buyer["id"], [])) if n < len(parent_buyers) else rnd.choice([1, 1, 2, 2, 3, 4])
                services.add_item(cart, p["sku"], qty, user_id=buyer["id"])
            contact = {"email": buyer["email"], "first_name": buyer["first_name"], "last_name": buyer["last_name"],
                       "phone": buyer["phone"]}
            o = services.checkout(cart, contact, True, "mock_card", user_id=buyer["id"])
            orders_made.append(o["number"])
            tickets_by_user.setdefault(buyer["id"], []).extend(t_["code"] for t_ in o["tickets"])
        except Exception:
            failed += 1
        if n and n % 100 == 0:
            print(f"[seed]   {n}/{ORDERS} comenzi ({failed} refuzate: stoc, presale)", flush=True)
else:
    # --resume: o rulare anterioară a căzut (de exemplu fără internet); refacem starea din bază și continuăm
    t = step("reiau din baza de date")
    with store.engine.connect() as conn:
        fans = [dict(r) for r in conn.execute(select(db.users).where(db.users.c.email.like("%@fan.wavez.demo"))).mappings()]
        ids = {u["id"] for u in fans}
        kids_by_parent: dict[int, list[int]] = {}
        for pid, cid in conn.execute(select(db.family_links.c.parent_id, db.family_links.c.child_id)):
            if pid in ids:
                kids_by_parent.setdefault(pid, []).append(cid)
        band_of = {r["user_id"]: dict(r) for r in conn.execute(select(db.wristbands)).mappings() if r["user_id"] in ids}
        recent = NOW - timedelta(hours=12)
        orders_made = [r[0] for r in conn.execute(select(db.orders.c.number).where(
            db.orders.c.email.like("%@fan.wavez.demo"), db.orders.c.created_at > recent))]
        tickets_by_user = {}
        for uid, c in conn.execute(select(db.orders.c.user_id, db.tickets.c.code)
                                   .select_from(db.tickets.join(db.orders, db.tickets.c.order_number == db.orders.c.number))
                                   .where(db.orders.c.email.like("%@fan.wavez.demo"), db.tickets.c.status != "cancelled")):
            tickets_by_user.setdefault(uid, []).append(c)
    by_id = {u["id"]: u for u in fans}
    adults = [u for u in fans if not auth.is_minor(u["birth_date"])]
    minors = [u for u in fans if auth.is_minor(u["birth_date"])]
    parents = [(by_id[p], [by_id[k] for k in ks if k in by_id]) for p, ks in kids_by_parent.items()]
    done(t, f"{len(fans)} fani, {len(parents)} părinți, {len(band_of)} brățări, {len(orders_made)} comenzi de pus în timp")

if args.events:
    # ------------------------------------------------------------------ doar evenimentele noi (artiștii adăugați în catalog)
    wanted = [e.strip() for e in args.events.split(",") if e.strip()]
    events = [store.events[e] for e in wanted if e in store.events]
    if not events:
        sys.exit(f"[seed] niciun eveniment găsit din: {', '.join(wanted)}")
    new_artists = sorted({a for e in events for a in e.get("artists", [])})
    products = [p for p in store.products.values() if p.get("event_slug") in {e["slug"] for e in events}
                and not p.get("needs_selection")]
    n_orders = max(50, len(fans) * 2 // 5) * len(events)
    t = step(f"{n_orders} comenzi la {', '.join(e['title'] for e in events)}")
    made, codes_by_user, refused = [], {}, 0
    for n in range(n_orders):
        buyer = rnd.choice(adults)
        try:
            cart = services.create_cart()["id"]
            p = rnd.choices(products, weights=[5 if p["base_price"] < 300 else 2 if p["base_price"] < 700 else 1 for p in products])[0]
            services.add_item(cart, p["sku"], rnd.choice([1, 1, 2, 2, 3, 4]), user_id=buyer["id"])
            o = retry(lambda: services.checkout(cart, {"email": buyer["email"], "first_name": buyer["first_name"],
                                                      "last_name": buyer["last_name"], "phone": buyer["phone"]},
                                               True, "mock_card", user_id=buyer["id"]))
            made.append(o["number"])
            codes_by_user.setdefault(buyer["id"], []).extend(x["code"] for x in o["tickets"])
        except Exception:
            refused += 1
        if n and n % 100 == 0:
            print(f"[seed]   {n}/{n_orders} comenzi", flush=True)

    def spread_new():
        with store.engine.begin() as conn:
            for number in made:
                when = ago(45, 0.1)
                data = dict(conn.execute(select(db.orders.c.data).where(db.orders.c.number == number)).scalar() or {})
                if "created_at" in data:
                    data["created_at"] = when.isoformat()
                conn.execute(update(db.orders).where(db.orders.c.number == number).values(created_at=when, data=data))
    retry(spread_new)
    done(t, f"{len(made)} comenzi, {sum(map(len, codes_by_user.values()))} bilete, {refused} refuzate")

    t = step("bilete date copiilor și revânzare")
    given = listed = 0
    for parent, kids in parents:
        for kid, c in zip(kids, codes_by_user.get(parent["id"], [])):
            try:
                family.give_ticket(auth.get_user(parent["id"]), c, kid["id"])
                given += 1
            except Exception:
                pass
    for uid, cs in rnd.sample(list(codes_by_user.items()), min(len(codes_by_user), 60)):
        try:
            tk = services.get_ticket(cs[-1])
            resale.create(auth.get_user(uid), cs[-1], round(max(20.0, (tk.get("price") or 150) * rnd.uniform(0.7, 1.0)), 0))
            listed += 1
        except Exception:
            pass
    done(t, f"{given} date copiilor, {listed} la revânzare")

    t = step(f"urmăriri și voturi pentru {len(new_artists)} artiști noi")
    follows = votes = 0
    cities = [c["city"] for c in community.cities()]
    for u in rnd.sample(fans, int(len(fans) * 0.4)):   # fiecare operație trece prin aplicație: pe Supabase ~2 s
        user = auth.get_user(u["id"])
        for a in rnd.sample(new_artists, min(len(new_artists), rnd.randint(1, 3))):
            try:
                community.follow(user, a, True)
                follows += 1
            except Exception:
                pass
        if cities and rnd.random() < 0.3:
            try:
                community.vote(rnd.choice(new_artists), rnd.choice(cities), user)
                votes += 1
            except Exception:
                pass
    done(t, f"{follows} urmăriri, {votes} voturi")
    print("\n[seed] gata. Datele sunt de DEMO: oameni inventați, plăți simulate.")
    sys.exit(0)

# orele comenzilor, împrăștiate pe ultimele 75 de zile (pentru graficele de vânzări)
def spread_orders():
    with store.engine.begin() as conn:
        for number in orders_made:
            when = ago(75, 0.2)
            row = conn.execute(select(db.orders.c.data).where(db.orders.c.number == number)).scalar()
            data = dict(row or {})
            if "created_at" in data:
                data["created_at"] = when.isoformat()
            conn.execute(update(db.orders).where(db.orders.c.number == number).values(created_at=when, data=data))
retry(spread_orders)
done(t, f"{len(orders_made)} comenzi, {sum(map(len, tickets_by_user.values()))} bilete" + ("" if args.resume else f", {failed} refuzate"))

# ------------------------------------------------------------------ 5. biletele date copiilor, validări, revânzare
t = step("bilete date copiilor, intrări validate, revânzare")
given = checked = listed = 0
for parent, kids in parents:
    codes = tickets_by_user.get(parent["id"], [])
    for kid, c in zip(kids, codes):
        try:
            family.give_ticket(auth.get_user(parent["id"]), c, kid["id"])
            given += 1
        except Exception:
            pass
all_codes = [c for cs in tickets_by_user.values() for c in cs]
for c in rnd.sample(all_codes, int(len(all_codes) * 0.25)):
    try:
        services.checkin_ticket(c)
        checked += 1
    except Exception:
        pass
for uid, cs in rnd.sample(list(tickets_by_user.items()), min(len(tickets_by_user), 140)):
    try:
        tk = services.get_ticket(cs[-1])
        price = round(max(20.0, (tk.get("price") or 80) * rnd.uniform(0.7, 1.0)), 0)
        resale.create(auth.get_user(uid), cs[-1], price)
        listed += 1
    except Exception:
        pass
done(t, f"{given} date copiilor, {checked} validate, {listed} la revânzare")

# ------------------------------------------------------------------ 6. abonamente la artiști
t = step("abonamente")
with_tiers = [(a, subscriptions.tiers(a)) for a in store.artists]
with_tiers = [(a, ts) for a, ts in with_tiers if ts]
with store.engine.connect() as conn:
    have_subs = {(r[0], r[1]) for r in conn.execute(select(db.subscriptions.c.user_id, db.subscriptions.c.artist_slug))}
subs = []
for u in rnd.sample(adults, int(len(adults) * 0.55)):
    for a, ts in rnd.sample(with_tiers, min(len(with_tiers), rnd.choice([1, 1, 2]))):
        if (u["id"], a) in have_subs:
            continue
        have_subs.add((u["id"], a))
        subs.append({"user_id": u["id"], "artist_slug": a, "tier_id": rnd.choice(ts)["id"],
                     "since": ago(180, 1), "active": rnd.random() < 0.88})
bulk(db.subscriptions, subs)
done(t, f"{len(subs)} abonamente la {len(with_tiers)} artiști")

# ------------------------------------------------------------------ 7. portofelul (bani SIMULAȚI)
t = step("portofel: alimentări și cumpărături la standuri")
menu = wallet.menu()
txs = []
for u in rnd.sample(fans, int(len(fans) * 0.8)):
    minor = auth.is_minor(u["birth_date"])
    when = ago(4, 0.05)
    top = rnd.choice([50, 100, 100, 150, 200, 300, 500])
    label = "Bani puși de părinte (simulat)" if minor else "Alimentare cu cardul (simulat)"
    txs.append({"user_id": u["id"], "type": "topup", "amount": float(top), "description": label, "vendor": None,
                "created_at": when})
    left = top
    for _ in range(rnd.randint(1, 9)):
        item = rnd.choice([m for m in menu if not (minor and m.get("adults_only"))])
        qty = rnd.choice([1, 1, 1, 2, 3])
        cost = item["price"] * qty
        if cost > left:
            break
        left -= cost
        when += timedelta(minutes=rnd.randint(5, 240))
        txs.append({"user_id": u["id"], "type": "purchase", "amount": -float(cost),
                    "description": f"{qty} × {item['name']}", "vendor": item["vendor"], "created_at": when})
bulk(db.wallet_tx, txs)
done(t, f"{len(txs)} tranzacții")

# ------------------------------------------------------------------ 8. puncte
t = step("puncte de fidelitate")
REASONS = [("attendance", 50, 200, "Ai fost la concert"), ("purchase", 10, 120, "Puncte pentru biletele cumpărate"),
           ("subscription", 50, 150, "Abonament la artist"), ("vote", 5, 15, "Ai votat un oraș pentru turneu"),
           ("follow", 5, 10, "Urmărești un artist"), ("comment", 2, 10, "Comentariu în comunitate"),
           ("referral", 100, 100, "Un prieten și-a făcut cont cu codul tău")]
pts = []
for u in fans:
    for _ in range(rnd.randint(1, 12)):
        reason, lo, hi, desc = rnd.choice(REASONS)
        pts.append({"user_id": u["id"], "reason": reason, "amount": rnd.randint(lo, hi), "description": desc,
                    "created_at": ago(200), "once_key": None})
bulk(db.points_ledger, pts)
done(t, f"{len(pts)} rânduri de puncte")

# ------------------------------------------------------------------ 9. poarta: intrări și ieșiri pe 3 zile de festival
t = step("evenimente de la poartă")
gate_names = [g["name"] for g in festival_gates.all_gates()] or ["Poarta de acces 1", "Poarta de acces 2"]
gev = []
for uid, b in band_of.items():
    for day in (3, 2, 1):   # serile trecute: au intrat și au ieșit
        if rnd.random() < 0.25:
            continue
        base = (NOW - timedelta(days=day)).replace(hour=15, minute=0, second=0, microsecond=0)
        t_in = base + timedelta(minutes=rnd.randint(0, 300))
        gev.append({"created_at": t_in, "user_id": uid, "fan_name": b["display_name"], "event": "intrat", "gate": rnd.choice(gate_names)})
        gev.append({"created_at": t_in + timedelta(minutes=rnd.randint(40, 520)), "user_id": uid, "fan_name": b["display_name"],
                    "event": "iesit", "gate": rnd.choice(gate_names)})
    if rnd.random() < 0.55:   # acum: o mare parte sunt în festival (au intrat în ultimele ore și n-au ieșit)
        t_in = NOW - timedelta(minutes=rnd.randint(3, 300))
        gev.append({"created_at": t_in, "user_id": uid, "fan_name": b["display_name"], "event": "intrat", "gate": rnd.choice(gate_names)})
        if rnd.random() < 0.15:   # câțiva au ieșit deja
            gev.append({"created_at": min(NOW, t_in + timedelta(minutes=rnd.randint(10, 120))), "user_id": uid,
                        "fan_name": b["display_name"], "event": "iesit", "gate": rnd.choice(gate_names)})
for _ in range(len(band_of) // 12):
    gev.append({"created_at": ago(3), "user_id": None, "fan_name": "necunoscut", "event": "trecere_fara_scanare",
                "gate": rnd.choice(gate_names)})
gev.sort(key=lambda r: r["created_at"])
bulk(db.gate_events, gev)
done(t, f"{len(gev)} treceri prin poartă")

# ------------------------------------------------------------------ 10. locurile pe hartă (cine își împarte locația)
t = step("locuri pe hartă")
zones = [z for z in location.zones() if z.get("planet") == "valuri"] or location.zones()
demo_uids = set(demo_ids.values())
with store.engine.connect() as conn:
    have_loc = {r[0] for r in conn.execute(select(db.locations.c.user_id))}
locs = []
for u in fans:
    if u["id"] in have_loc:
        continue
    z = rnd.choice(zones)
    sharing = rnd.random() < 0.72
    seen = NOW - timedelta(minutes=rnd.uniform(0.5, 90))
    locs.append({
        "user_id": u["id"], "sharing": sharing,
        "lat": z["lat"] + rnd.uniform(-0.00025, 0.00025), "lng": z["lng"] + rnd.uniform(-0.00025, 0.00025),
        "accuracy": rnd.choice([5.0, 8.0, 12.0, 20.0, 35.0]), "zone": z["slug"],
        "source": rnd.choice(["gps", "gps", "gps", "relay", "beacon", "gate", "manual"]), "label": None,
        "seen_at": seen, "updated_at": seen,
    })
bulk(db.locations, locs)
done(t, f"{len(locs)} locuri ({sum(l['sharing'] for l in locs)} împărțite)")

# ------------------------------------------------------------------ 11. grupuri de prieteni
t = step("grupuri de prieteni")
GROUP_NAMES = ["Gașca de la Cluj", "Colegii de cămin", "Echipa de volei", "Vecinii din bloc", "Fetele de la birou",
               "Băieții din Iași", "Prima dată la mare", "Cortul albastru", "Sudul", "Familia extinsă", "Rândul 1",
               "Fanii de la 6 dimineața", "Grupa 12", "Cei din Brașov", "Timișoara on tour", "Maratoniștii"]
with store.engine.connect() as conn:
    used_codes = {r[0] for r in conn.execute(select(db.friend_groups.c.code))}
groups = []
for i in range(max(10, len(fans) // 6)):
    c = code()
    while c in used_codes:
        c = code()
    used_codes.add(c)
    owner = rnd.choice(fans)
    meet = rnd.random() < 0.5
    z = rnd.choice(zones)
    groups.append({"name": f"{rnd.choice(GROUP_NAMES)}"[:40], "code": c, "owner_id": owner["id"],
                   "meet_zone": z["slug"] if meet else None, "meet_lat": z["lat"] if meet else None,
                   "meet_lng": z["lng"] if meet else None,
                   "meet_note": rnd.choice(["La steagul albastru", "Lângă barul cu apă", "După concert, la ieșire",
                                            "Unde am fost și aseară"]) if meet else None,
                   "meet_by": owner["id"] if meet else None, "meet_at": ago(0.2) if meet else None,
                   "created_at": ago(30, 0.5)})
with store.engine.begin() as conn:
    gids = [conn.execute(insert(db.friend_groups).values(**g)).inserted_primary_key[0] for g in groups]
members = []
for gid, g in zip(gids, groups):
    people = {g["owner_id"], *[u["id"] for u in rnd.sample(fans, rnd.randint(2, 9))]}
    members += [{"group_id": gid, "user_id": uid, "joined_at": ago(20, 0.2)} for uid in people]
bulk(db.group_members, members)
done(t, f"{len(groups)} grupuri, {len(members)} membri")

# ------------------------------------------------------------------ 12. notificări
t = step("notificări")
notes = []
for u in fans + [{"id": i} for i in demo_uids]:
    for _ in range(rnd.randint(2, 10)):
        kind, title, body, link = rnd.choice(NOTIFS)
        notes.append({"user_id": u["id"], "kind": kind, "title": title,
                      "body": body.format(gate=rnd.choice(gate_names), amount=rnd.choice([50, 100, 200]),
                                          points=rnd.choice([50, 100, 150])),
                      "link": link, "created_at": ago(10), "read": rnd.random() < 0.6})
bulk(db.notifications, notes)
done(t, f"{len(notes)} notificări")

# ------------------------------------------------------------------ 13. reducerile date de Helios
t = step("reduceri de la Helios")
with store.engine.connect() as conn:
    have = {r[0] for r in conn.execute(select(db.discounts.c.user_id).where(db.discounts.c.round == 1))}
disc = []
for u in rnd.sample(fans, int(len(fans) * 0.35)):
    if u["id"] in have:
        continue
    made = ago(6, 0.1)
    used = rnd.random() < 0.4
    disc.append({"code": "HEL" + code(9), "user_id": u["id"], "round": 1, "percent": rnd.choice([5, 10, 10, 15, 20]),
                 "reason": rnd.choice(["Prima comandă", "Ai venit cu prietenii", "Fan fidel", "Ziua ta de naștere",
                                       "Ai mutat mulțimea spre scena 2"]),
                 "created_at": made, "expires_at": made + timedelta(days=3), "used_at": made + timedelta(hours=5) if used else None,
                 "used_order": rnd.choice(orders_made) if used and orders_made else None})
bulk(db.discounts, disc)
done(t, f"{len(disc)} reduceri")

# ------------------------------------------------------------------ 14. autobuzele: locuri ocupate și poziții live
t = step("autobuze")
seats = positions = 0
try:
    from app.buses import schedule as bus_schedule  # Robert
    runs = [{"id": rid} for d in range(0, 3) for ln in bus_schedule.data()["lines"] for direction in ("to", "back")
            for rid in bus_schedule.runs_for(ln["slug"], direction, (NOW + timedelta(days=d)).date())]
    rnd.shuffle(runs)
except Exception as exc:
    print(f"[seed]   orarul autobuzelor nu s-a putut citi: {type(exc).__name__}")
    runs = []
seat_rows = []
with store.engine.connect() as conn:
    taken = {(r[0], r[1]) for r in conn.execute(select(db.bus_seats.c.run_id, db.bus_seats.c.seat))}
for r in runs[:40]:
    for s in rnd.sample(range(1, 51), rnd.randint(8, 46)):
        if (r["id"], str(s)) in taken:
            continue
        seat_rows.append({"run_id": r["id"], "seat": str(s), "ticket_code": None, "user_id": rnd.choice(fans)["id"],
                          "created_at": ago(20, 0.5)})
seats = bulk(db.bus_seats, seat_rows)
route = [(44.4268, 26.1025), (44.2, 27.0), (44.05, 28.2), (43.9667, 28.6411)]
pos_rows = []
for r in runs[:6]:
    a, b = rnd.sample(route, 2)
    f = rnd.random()
    pos_rows.append({"run_id": r["id"], "lat": a[0] + (b[0] - a[0]) * f, "lng": a[1] + (b[1] - a[1]) * f,
                     "heading": rnd.uniform(0, 360), "speed": rnd.uniform(40, 95), "at": NOW - timedelta(seconds=rnd.randint(5, 50))})
with store.engine.begin() as conn:
    for p in pos_rows:
        db.upsert(conn, db.bus_positions, [p])
done(t, f"{seats} locuri ocupate pe {min(len(runs), 40)} curse, {len(pos_rows)} poziții live")

# ------------------------------------------------------------------ 15. comunitatea: urmăriri, like-uri, voturi, comentarii
t = step("comunitate (fără clipuri și fără postări noi)")
follows = likes = votes = comments = 0
artists = list(store.artists)
post_ids = [p["id"] for a in artists for p in community.posts(a)]
cities = [c["city"] for c in community.cities()]
for u in rnd.sample(fans, int(len(fans) * 0.6)):
    user = auth.get_user(u["id"])
    for a in rnd.sample(artists, rnd.randint(1, 4)):
        try:
            community.follow(user, a, True)
            follows += 1
        except Exception:
            pass
    for pid in rnd.sample(post_ids, min(len(post_ids), rnd.randint(0, 5))):
        try:
            community.like(pid, user)
            likes += 1
        except Exception:
            pass
    if cities and rnd.random() < 0.5:
        try:
            community.vote(rnd.choice(artists), rnd.choice(cities), user)
            votes += 1
        except Exception:
            pass
    if post_ids and rnd.random() < 0.35:
        try:
            community.add_comment(rnd.choice(post_ids), rnd.choice(COMMENTS), user)
            comments += 1
        except Exception:
            pass
done(t, f"{follows} urmăriri, {likes} like-uri, {votes} voturi, {comments} comentarii")

docstore.put("seed.demo", "done", {"at": NOW.isoformat(), "fans": len(fans), "orders": len(orders_made)})
print("\n[seed] gata. Datele sunt de DEMO: oameni inventați, plăți simulate.")
