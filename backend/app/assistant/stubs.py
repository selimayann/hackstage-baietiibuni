"""Owner: Petru. Date de test FICTIVE, folosite de tool-urile asistentului doar cât timp
app/core/services.py (Ayan) și app/content/store.py (Onete) ridică NotImplementedError.

Formele urmează docs/API_CONTRACT.md (EventSummary, EventDetail, Product, Place, FaqItem, CampingOption).
Nimic NIBIRU (Art. 9.1): artiști, locații și texte sunt inventate.
"""
from __future__ import annotations

import copy
from datetime import date, timedelta


def _fees(base: float) -> list[dict]:
    issuing = round(base * 0.03, 2)
    platform = 4.0
    return [
        {"type": "issuing", "label": "Taxă de emitere", "amount": issuing},
        {"type": "platform", "label": "Taxă platformă", "amount": platform},
    ]


def _product(sku, name, kind, base, *, perks=(), needs_selection=None, stock=200, description=None) -> dict:
    fees = _fees(base)
    return {
        "sku": sku,
        "name": name,
        "kind": kind,
        "description": description,
        "perks": list(perks),
        "base_price": base,
        "fees": fees,
        "price_total": round(base + sum(f["amount"] for f in fees), 2),
        "stock": stock,
        "sold_out": stock == 0,
        "needs_selection": needs_selection,
    }


_ARTISTS = {
    "marea-neagra-collective": {"slug": "marea-neagra-collective", "name": "Marea Neagră Collective", "genres": ["techno"]},
    "dj-scoica": {"slug": "dj-scoica", "name": "DJ Scoica", "genres": ["techno", "house"]},
    "trio-farului": {"slug": "trio-farului", "name": "Trio Farului", "genres": ["jazz"]},
    "lina-brizei": {"slug": "lina-brizei", "name": "Lina Brizei", "genres": ["acustic", "pop"]},
}

_EVENTS: list[dict] = [
    {
        "slug": "nopti-de-val-techno",
        "title": "Nopți de Val: techno pe plajă",
        "short_description": "Trei nopți de techno pe Scena Dunelor, până la răsărit.",
        "description": "Seturi lungi de techno și house pe nisip, cu sistem de sunet nou și zonă de chill lângă apă.",
        "starts_at": "2027-07-14T22:00:00+03:00",
        "ends_at": "2027-07-17T06:00:00+03:00",
        "location_slug": "scena-dunelor",
        "location_name": "Scena Dunelor",
        "tags": ["techno", "electronic", "noapte"],
        "is_featured": True,
        "rules": ["Acces de la 18 ani sau 16 ani cu acord parental (vezi regulamentul, Art. 3)."],
        "age_policy": "16+ cu acord parental, 18+ fără însoțitor",
        "artists": [_ARTISTS["marea-neagra-collective"], _ARTISTS["dj-scoica"]],
        "happenings": [
            {"title": "DJ Scoica", "starts_at": "2027-07-14T23:00:00+03:00", "ends_at": "2027-07-15T02:00:00+03:00", "stage": "Scena Dunelor"},
            {"title": "Marea Neagră Collective", "starts_at": "2027-07-16T00:00:00+03:00", "ends_at": "2027-07-16T04:00:00+03:00", "stage": "Scena Dunelor"},
        ],
        "products": [
            _product("ndv-zi", "Bilet de o noapte", "ticket", 120.0, perks=["Acces o noapte"], needs_selection="day"),
            _product("ndv-abonament", "Abonament 3 nopți", "pass", 290.0, perks=["Acces toate cele 3 nopți", "Bandă textilă"]),
        ],
    },
    {
        "slug": "apus-acustic",
        "title": "Apus acustic pe Terasa Pescărușului",
        "short_description": "Concert acustic la apus, cu Lina Brizei.",
        "description": "Un concert liniștit la apus, cu locuri pe perne și limonadă rece.",
        "starts_at": "2027-07-15T19:30:00+03:00",
        "ends_at": "2027-07-15T21:30:00+03:00",
        "location_slug": "terasa-pescarusului",
        "location_name": "Terasa Pescărușului",
        "tags": ["acustic", "chill", "apus"],
        "is_featured": False,
        "rules": ["Acces pentru toate vârstele; minorii sub 14 ani doar însoțiți."],
        "age_policy": "toate vârstele",
        "artists": [_ARTISTS["lina-brizei"]],
        "happenings": [],
        "products": [_product("apus-loc", "Loc pe terasă", "ticket", 60.0, perks=["Loc pe pernă"])],
    },
    {
        "slug": "jazz-pe-dig",
        "title": "Jazz pe dig",
        "short_description": "Trio Farului cântă pe digul de lângă far.",
        "description": "O seară de jazz cu vedere la mare, pe digul vechi renovat.",
        "starts_at": "2027-07-16T20:00:00+03:00",
        "ends_at": "2027-07-16T23:00:00+03:00",
        "location_slug": "digul-farului",
        "location_name": "Digul Farului",
        "tags": ["jazz", "live"],
        "is_featured": False,
        "rules": [],
        "age_policy": "toate vârstele",
        "artists": [_ARTISTS["trio-farului"]],
        "happenings": [],
        "products": [_product("jazz-intrare", "Intrare generală", "ticket", 75.0, perks=["Acces pe dig"])],
    },
]

_BOOKABLES = [
    _product("camping-cort-2", "Loc de cort, 2 persoane (pe noapte)", "camping", 80.0,
             perks=["Duș și toalete", "Priză comună"], needs_selection="range",
             description="Prețul e pe noapte, pentru un loc de cort de 2 persoane."),
    _product("camping-cort-4", "Loc de cort, 4 persoane (pe noapte)", "camping", 140.0,
             perks=["Duș și toalete", "Priză comună", "Umbrar"], needs_selection="range",
             description="Prețul e pe noapte, pentru un loc de cort de până la 4 persoane."),
    _product("masa-berarie", "Masă rezervată la Berăria Valul (4 locuri)", "table", 50.0,
             perks=["Garanție de loc 2 ore"], needs_selection="slot"),
    _product("padel-1h", "Teren de padel, 1 oră", "padel", 100.0, perks=["Rachete incluse"], needs_selection="slot"),
]
_CAMPING_CAPACITY = {"camping-cort-2": 2, "camping-cort-4": 4}

_PLACES = [
    {"slug": "punct-medical-nord", "name": "Punct medical Nord", "category": "medical", "lat": 44.2101, "lng": 28.6440,
     "description": "Lângă intrarea principală. Echipaj de prim ajutor non-stop.", "open_hours": "non-stop"},
    {"slug": "punct-medical-plaja", "name": "Punct medical Plajă", "category": "medical", "lat": 44.2062, "lng": 28.6478,
     "description": "Lângă Scena Dunelor.", "open_hours": "18:00–07:00"},
    {"slug": "intrare-principala", "name": "Intrarea principală", "category": "intrari", "lat": 44.2105, "lng": 28.6432,
     "description": "Control bilete și bagaje."},
    {"slug": "toalete-promenada", "name": "Toalete Promenadă", "category": "toalete", "lat": 44.2088, "lng": 28.6455},
    {"slug": "berarie-valul", "name": "Berăria Valul", "category": "mancare", "lat": 44.2079, "lng": 28.6461,
     "description": "Bere locală, grătar, mese rezervabile.", "open_hours": "12:00–02:00"},
    {"slug": "cafeneaua-scoica", "name": "Cafeneaua Scoica", "category": "cafea", "lat": 44.2093, "lng": 28.6449,
     "open_hours": "07:00–20:00"},
    {"slug": "punct-info", "name": "Punct de informare", "category": "info", "lat": 44.2099, "lng": 28.6438,
     "description": "Brățări pierdute, obiecte găsite, informații."},
    {"slug": "terenuri-padel", "name": "Terenuri de padel", "category": "activitati", "lat": 44.2112, "lng": 28.6470},
]

_FAQ = [
    {"id": "faq-varsta", "category": "acces", "question": "De la ce vârstă pot intra?",
     "answer": "Sub 14 ani doar însoțit de un părinte. Între 14 și 17 ani, cu acordul semnat al părintelui (formular la Punctul de informare). De la 18 ani, fără restricții."},
    {"id": "faq-bagaje", "category": "acces", "question": "Ce am voie să aduc?",
     "answer": "Rucsac mic (max 30x40 cm), sticlă de plastic goală, cremă de soare, baterie externă. Nu sunt permise sticlă, obiecte ascuțite, umbrele mari sau băuturi aduse din afară."},
    {"id": "faq-banda", "category": "bilete", "question": "Cum intru cu biletul?",
     "answer": "Arăți codul QR din portofelul de bilete la intrare și primești o brățară. Brățara pierdută se reemite la Punctul de informare, o singură dată."},
    {"id": "faq-camping", "category": "camping", "question": "Când pot ajunge în camping?",
     "answer": "Check-in de la 12:00 în prima zi rezervată, check-out până la 12:00 în ultima zi."},
    {"id": "faq-plata", "category": "bilete", "question": "Pot plăti în rate?",
     "answer": "Da, pentru comenzi peste 300 RON. Taxa de rate se vede din momentul în care alegi ratele (plată simulată în această demonstrație)."},
]

_REGULAMENT = """# Regulament VALURI (fictiv)

## Art. 1. Acces
Accesul se face doar cu bilet valabil și brățară. Brățara nu se transferă.

## Art. 3. Minori
3.1. Minorii sub 14 ani au acces doar însoțiți de un părinte sau tutore.
3.2. Minorii între 14 și 17 ani au acces cu acordul scris al părintelui, depus la Punctul de informare.
3.3. La evenimentele de noapte (după ora 00:00) accesul e permis de la 16 ani, cu acordul de la 3.2.

## Art. 5. Obiecte interzise
5.1. Sunt interzise: recipiente din sticlă, obiecte ascuțite, artificii, droguri, băuturi aduse din afară, drone.
5.2. Sunt permise: rucsac mic (max 30x40 cm), sticlă de plastic goală, cremă de soare, baterie externă.

## Art. 7. Camping
7.1. Liniște între 08:00 și 12:00 în zona de camping.
7.2. Focul deschis e interzis. Grătarele se folosesc doar în zona marcată.

## Art. 9. Siguranță
9.1. Punctele medicale sunt marcate pe hartă. În caz de urgență sună la 112.
"""


# --- funcții cu aceleași semnături ca în contract ---

def list_events(q=None, date_from=None, date_to=None, location=None, tag=None) -> list[dict]:
    out = []
    for e in _EVENTS:
        text = f"{e['title']} {e['short_description']} {' '.join(e['tags'])} {' '.join(a['name'] for a in e['artists'])}".lower()
        if q and q.lower() not in text:
            continue
        if tag and tag.lower() not in e["tags"]:
            continue
        if location and location != e["location_slug"]:
            continue
        if date_from and e["ends_at"][:10] < date_from:
            continue
        if date_to and e["starts_at"][:10] > date_to:
            continue
        summary = {k: e[k] for k in ("slug", "title", "short_description", "starts_at", "ends_at", "location_slug",
                                     "location_name", "tags", "is_featured")}
        summary["min_price"] = min(p["price_total"] for p in e["products"])
        out.append(summary)
    return copy.deepcopy(out)


def get_event(slug: str) -> dict | None:
    for e in _EVENTS:
        if e["slug"] == slug:
            d = copy.deepcopy(e)
            d["min_price"] = min(p["price_total"] for p in e["products"])
            return d
    return None


def get_product(sku: str) -> dict | None:
    for e in _EVENTS:
        for p in e["products"]:
            if p["sku"] == sku:
                return copy.deepcopy(p)
    for p in _BOOKABLES:
        if p["sku"] == sku:
            return copy.deepcopy(p)
    return None


def list_places(category: str | None = None) -> list[dict]:
    return copy.deepcopy([p for p in _PLACES if not category or p["category"] == category])


def list_faq() -> list[dict]:
    return copy.deepcopy(_FAQ)


def get_regulament() -> str:
    return _REGULAMENT


def camping_availability(date_from: str, date_to: str, guests: int) -> list[dict]:
    start, end = date.fromisoformat(date_from), date.fromisoformat(date_to)
    nights = [(start + timedelta(days=i)).isoformat() for i in range((end - start).days)]
    out = []
    for p in _BOOKABLES:
        cap = _CAMPING_CAPACITY.get(p["sku"])
        if cap is None or cap < guests:
            continue
        out.append({
            "product": copy.deepcopy(p),
            "capacity": cap,
            "availability": [{"date": d, "qty_left": 12, "price": p["price_total"]} for d in nights],
        })
    return out
