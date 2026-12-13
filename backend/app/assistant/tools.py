"""Owner: Petru. Tool-urile asistentului: definițiile pentru Messages API și execuția lor.

Tool-urile apelează funcțiile interne din docs/API_CONTRACT.md („Interfața Python internă”):
- app/core/services.py (Ayan): evenimente, produse, coș;
- app/content/store.py (Onete): locuri, FAQ, regulament, camping.

Tool-urile de acțiune (add_to_cart, open_event, show_on_map) nu schimbă nimic singure:
adaugă o acțiune propusă în ChatResponse.actions, pe care frontend-ul o execută după confirmarea omului.
Excepție: add_to_cart cu confirmed=true și cart_id primit adaugă direct în coș (contract: „Dacă primește cart_id…”).
"""
from __future__ import annotations

import inspect
import json
import logging
import os
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable
from zoneinfo import ZoneInfo

from app.content import store
from app.core import services
from app.core.errors import CoreError


@dataclass
class ToolContext:
    cart_id: str | None = None
    user_id: int | None = None
    actions: list[dict] = field(default_factory=list)
    cart: dict | None = None

    def add_action(self, action: dict) -> None:
        if action not in self.actions:
            self.actions.append(action)


# Ce întorc tool-urile care doar pun un buton. Pe Sonnet 5.5, textul scris înaintea lor nu ajunge la om,
# așa că îi amintim modelului chiar aici că mesajul final trebuie să conțină tot răspunsul.
PROPOSED = {
    "status": "proposed",
    "note": "Butonul apare sub mesajul tău final. Omul n-a văzut încă nimic din ce ai aflat: "
    "scrie acum, în mesajul final, tot răspunsul (date, ore, locuri, prețuri), nu doar că ai pus butonul.",
}


class ToolError(Exception):
    """Eroare pe care o trimitem modelului ca tool_result cu is_error=true."""


# Singurul loc cu paginile în care Helios te poate duce (cheie -> (ruta, ce găsești acolo)).
ROUTES: dict[str, tuple[str, str]] = {
    "acasa": ("/", "pagina de start"),
    "evenimente": ("/evenimente", "toate evenimentele"),
    "calendar": ("/calendar", "programul pe zile"),
    "harta": ("/harta", "harta festivalului"),
    "prieteni": ("/prieteni", "prietenii și familia pe hartă"),
    "familie": ("/familie", "copiii legați de cont și trecerile lor la poartă"),
    "portofel": ("/portofel", "soldul, alimentarea și plata la baruri"),
    "biletele-mele": ("/biletele-mele", "biletele cumpărate"),
    "cos": ("/cos", "coșul"),
    "presale": ("/presale", "vânzarea înainte de public"),
    "revanzare": ("/revanzare", "revânzarea biletelor la preț plafonat"),
    "reduceri": ("/reduceri", "reducerile primite"),
    "puncte": ("/puncte", "punctele și recompensele"),
    "comunitate": ("/comunitate", "artiștii urmăriți și postările lor"),
    "transport": ("/drum", "autobuzele spre festival și înapoi, cu rezervare și locul live (și carpooling)"),
    "drum": ("/drum", "autobuzele spre festival și înapoi, cu rezervare și locul live (și carpooling)"),
    "cazare": ("/cazare", "cazările verificate"),
    "notificari": ("/notificari", "notificările"),
    "intrebari": ("/intrebari-frecvente", "întrebările frecvente"),
    "cont": ("/cont", "contul și setările"),
    "poarta": ("/poarta", "brățara și intrările la poartă"),
    "planete": ("/planete", "festivalurile (planetele) din WAVEZ"),
}


# ---------- definițiile pentru Messages API ----------

_SELECTION_SCHEMA = {
    "type": "object",
    "description": (
        "Ce s-a ales, după Product.needs_selection: "
        "'day' -> {\"day\": \"2027-07-14\"}; "
        "'range' (camping) -> {\"from\": \"2027-07-14\", \"to\": \"2027-07-17\", \"guests\": \"2\"}; "
        "'slot' (masă, padel) -> {\"date\": \"2027-07-14\", \"time\": \"21:00\"}. "
        "Toate valorile sunt string-uri."
    ),
    "additionalProperties": {"type": "string"},
}

TOOLS: list[dict] = [
    {
        "name": "search_events",
        "description": (
            "Caută evenimente în calendarul WAVEZ (NIBIRU și celelalte planete). Întoarce EventSummary[] (slug, titlu, date, locație, tag-uri, "
            "min_price = cel mai mic preț total cu comisioane). Toți parametrii sunt opționali; fără parametri "
            "întoarce tot calendarul. Folosește-l înainte să recomanzi orice eveniment."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "q": {"type": "string", "description": "Text liber: titlu, artist, gen muzical."},
                "date_from": {"type": "string", "description": "Data de început, YYYY-MM-DD."},
                "date_to": {"type": "string", "description": "Data de sfârșit, YYYY-MM-DD."},
                "tag": {"type": "string", "description": "Un tag, de exemplu techno, jazz, acustic."},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_event",
        "description": (
            "Detaliile unui eveniment după slug: descriere, reguli, politica de vârstă, artiști, program și "
            "produsele care se pot cumpăra (sku, base_price, fees, price_total, needs_selection). "
            "Singura sursă de prețuri pentru bilete."
        ),
        "input_schema": {
            "type": "object",
            "properties": {"slug": {"type": "string"}},
            "required": ["slug"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_faq",
        "description": "Întrebările frecvente oficiale (FaqItem: id, category, question, answer). Opțional filtrate după cuvinte cheie.",
        "input_schema": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "Cuvinte cheie, de exemplu 'vârstă' sau 'bagaje'."}},
            "additionalProperties": False,
        },
    },
    {
        "name": "get_regulament",
        "description": "Textul complet al regulamentului, în markdown, cu articole numerotate. Citează articolul când răspunzi din el.",
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "find_places",
        "description": (
            "Pinii de pe hartă (Place: slug, name, category, lat, lng, description, open_hours). "
            "Categorii: toalete, intrari, medical, water (unde găsești apă: barurile cu apă rece), mancare, cafea, shopping, nightlife, entertainment, activitati, evenimente, info."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "category": {"type": "string"},
                "query": {"type": "string", "description": "Text căutat în nume sau descriere."},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "camping_availability",
        "description": (
            "Locurile de camping disponibile pentru un interval și un număr de persoane. "
            "Întoarce CampingOption[]: product (cu sku și price_total PE NOAPTE), capacity, availability pe nopți."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "date_from": {"type": "string", "description": "Ziua sosirii, YYYY-MM-DD."},
                "date_to": {"type": "string", "description": "Ziua plecării, YYYY-MM-DD."},
                "guests": {"type": "integer", "minimum": 1},
            },
            "required": ["date_from", "date_to", "guests"],
            "additionalProperties": False,
        },
    },
    {
        "name": "estimate_budget",
        "description": (
            "Calculează bugetul total al unui plan, din prețurile reale ale produselor (cu toate comisioanele). "
            "Folosește-l pentru orice total: nu aduna prețurile singur. "
            "Pentru camping, 'nights' = numărul de nopți (prețul e pe noapte)."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "sku": {"type": "string"},
                            "qty": {"type": "integer", "minimum": 1},
                            "nights": {"type": "integer", "minimum": 1},
                        },
                        "required": ["sku", "qty"],
                        "additionalProperties": False,
                    },
                },
                "budget": {"type": "number", "description": "Bugetul omului în RON, dacă l-a spus."},
            },
            "required": ["items"],
            "additionalProperties": False,
        },
    },
    {
        "name": "add_to_cart",
        "description": (
            "Propune adăugarea unui produs în coș. Omul vede un buton „Adaugă în coș” și confirmă el. "
            "Apelează-l o dată pentru fiecare produs din plan. Pentru camping, qty = numărul de locuri de cort "
            "(nu de nopți): nopțile vin din selection.from/to și prețul se înmulțește automat. "
            "Pune confirmed=true doar dacă omul a cerut "
            "explicit, în ultimul mesaj, să adaugi în coș."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "sku": {"type": "string"},
                "qty": {"type": "integer", "minimum": 1},
                "selection": _SELECTION_SCHEMA,
                "label": {"type": "string", "description": "Textul butonului, scurt, de exemplu „Abonament 3 nopți × 3”."},
                "confirmed": {"type": "boolean"},
            },
            "required": ["sku", "qty", "label"],
            "additionalProperties": False,
        },
    },
    {
        "name": "open_event",
        "description": "Pune un buton „Vezi evenimentul” sub răspuns, care deschide pagina evenimentului.",
        "input_schema": {
            "type": "object",
            "properties": {"slug": {"type": "string"}, "label": {"type": "string"}},
            "required": ["slug", "label"],
            "additionalProperties": False,
        },
    },
    {
        "name": "show_on_map",
        "description": (
            "Arată pe hartă un loc (slug din find_places). Cu `start` (slug-ul locului în care e omul sau din care pleacă) "
            "harta desenează DRUMUL de la `start` până la loc, pe alei, ocolind aglomerația; fără `start` se vede doar "
            "locul, fără drum. Deci când omul cere drumul, ruta sau „du-mă la…”, dă mereu `start`: locul pe care l-a spus "
            "în conversație („sunt la intrare”, „am ajuns la Dabo”) sau, dacă nu l-a spus, întreabă-l într-o propoziție "
            "unde e. Rezultatul spune dacă s-a pus drumul (`route`: true) sau doar locul."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "slug": {"type": "string", "description": "Locul la care vrea să ajungă."},
                "label": {"type": "string"},
                "start": {"type": "string", "description": "Slug-ul locului din care pleacă omul (din find_places)."},
            },
            "required": ["slug", "label"],
            "additionalProperties": False,
        },
    },
    {
        "name": "bus_trips",
        "description": (
            "Cursele autobuzului spre și dinspre festival într-o zi (TransportTrip): from, to, departs_at, arrives_at, "
            "seats_left (0 = plin), sku, price_total (cu comisioane, pe loc) și selection, gata de pus în add_to_cart. "
            "Pleacă din Constanța și Mangalia spre stațiune; întoarcerea pleacă din „stațiune”. Cursele de noapte "
            "(00:30 și 04:30) sunt în ziua URMĂTOARE concertului: pentru întoarcerea după un concert din 16 iulie, "
            "caută cu day=2027-07-17 și from_city=stațiune. Sezonul: 1 iulie – 31 august 2027."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "day": {"type": "string", "description": "Ziua, YYYY-MM-DD."},
                "from_city": {"type": "string", "enum": ["Constanța", "Mangalia", "stațiune"], "description": "De unde pleacă cursa."},
            },
            "required": ["day"],
            "additionalProperties": False,
        },
    },
    {
        "name": "navigate",
        "description": (
            "Propune omului un buton care îl duce într-o pagină a aplicației (acțiunea navigate). Folosește-l când "
            "omul vrea să ajungă undeva („du-mă la portofel”, „unde îmi văd biletele?”). Paginile: "
            + "; ".join(f"{k} = {v[1]}" for k, v in ROUTES.items())
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "page": {"type": "string", "enum": list(ROUTES)},
                "label": {"type": "string", "description": "Textul scurt al butonului, în limba omului."},
            },
            "required": ["page"],
            "additionalProperties": False,
        },
    },
    {
        "name": "find_friend",
        "description": (
            "Unde e un prieten sau un membru al familiei care își împarte locația cu omul (zona și de când a fost "
            "văzut). Doar pentru omul logat. Dacă persoana nu își împarte locația sau nu e găsită, spune asta "
            "simplu, fără să ghicești. Când e găsită, apare și butonul care o arată pe hartă."
        ),
        "input_schema": {
            "type": "object",
            "properties": {"name": {"type": "string", "description": "Numele (sau prenumele) persoanei."}},
            "required": ["name"],
            "additionalProperties": False,
        },
    },
    {
        "name": "ask_discount",
        "description": (
            "Cere la server o reducere pentru omul logat. Serverul hotărăște dacă se dă și cât; tu doar transmiți "
            "rezultatul. Un refuz (de ex. are deja una, s-au terminat) e un răspuns normal. Nu promite nimic "
            "înainte de rezultat și nu spune limitele organizatorului."
        ),
        "input_schema": {
            "type": "object",
            "properties": {"reason": {"type": "string", "description": "Motivul omului, pe scurt, în cuvintele lui."}},
            "required": ["reason"],
            "additionalProperties": False,
        },
    },
    {
        "name": "presale",
        "description": (
            "Presale-ul (vânzarea înainte de public, pentru fanii cu acces): pentru un eveniment (slug) sau, fără slug, "
            "toate cele care n-au trecut. Întoarce state (upcoming = nu a început, presale = doar cu acces, "
            "public = oricine), starts_at, public_sale_at, eligible (are omul acces), reason (text gata de spus, "
            "de ex. cum obține accesul), max_per_account și bought. Răspunsul ține cont de contul omului."
        ),
        "input_schema": {
            "type": "object",
            "properties": {"slug": {"type": "string", "description": "Slug-ul evenimentului. Gol = toate."}},
            "additionalProperties": False,
        },
    },
    {
        "name": "list_lodging",
        "description": (
            "Cazările verificate din jurul festivalului (pensiuni, apartamente): nume, distanță, preț de la, ce s-a "
            "verificat. Nu se rezervă prin aplicație: doar le recomanzi, iar omul le contactează singur."
        ),
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "crowd_status",
        "description": (
            "Starea de acum a festivalului, din harta live: temperatura, zonele (nume, câți oameni, capacitate, "
            "level, trend) și avertizările pentru vizitatori. level: ok = liber, busy = animat, crowded = aglomerat, "
            "danger = periculos. Datele sunt SIMULATE (nu avem senzori reali). Folosește-l pentru „unde e aglomerat?”, "
            "„e cald?”, „unde e mai liber?”."
        ),
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "where_to_buy",
        "description": (
            "Unde să meargă omul ACUM ca să cumpere ceva la stand (apă, shaorma, mici, burger, pizza, cafea, bere…): "
            "`best` e recomandarea: minutele pe jos și coada (`queue`), `others` celelalte standuri, `nearest` cel mai apropiat, "
            "dacă acolo durează mai mult. Coada vine din comenzile sau plățile standului, nu din câți oameni sunt în zonă; "
            "dacă e „necunoscută”, spune asta și nu da minute. `score` e doar pentru ordine, nu-l spune. Datele sunt SIMULATE. "
            "Dacă omul cere un stand anume („la Shaormeria Băneasa”), dă `stand`: îl ducem acolo, iar restul sunt doar o variantă. Folosește-l, nu find_places, când omul vrea "
            "să mănânce, să bea sau să cumpere ceva. Pune singur butonul cu drumul pe hartă, deci nu adăuga și show_on_map. `near` e locul lângă care "
            "a spus omul că e (slug din find_places); fără el se folosește zona pe care o împarte, dacă există. "
            "Dacă `near` din rezultat e gol, s-au comparat doar cozile: întreabă-l la final lângă ce loc e. "
            "Fiecare stand are `price_lei` (prețul orientativ, de demo, pentru `price_for`), iar `cheapest` e cel mai ieftin: "
            "spune prețul („cam 34 de lei”), iar când omul vrea ieftin, recomandă `cheapest` (cu `stand`, ca să-l duci acolo)."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "product": {"type": "string", "description": "Ce vrea, în română: „shaorma”, „apă”."},
                "near": {"type": "string", "description": "Slug-ul locului lângă care e omul."},
                "stand": {"type": "string", "description": "Slug-ul standului cerut pe nume (din find_places)."},
            },
            "required": ["product"],
            "additionalProperties": False,
        },
    },
    {
        "name": "cheap_eats",
        "description": (
            "Ce se poate mânca sau bea IEFTIN la standuri: cele mai ieftine produse, fiecare cu standul unde e cel mai ieftin "
            "și prețul în lei. Folosește-l când omul vrea „ceva ieftin”, are un buget („ce iau de 20 de lei?”) sau întreabă "
            "cât costă mâncarea ori băutura. Prețurile sunt orientative, de demo: spune-le cu „cam”. Apoi, dacă vrea să "
            "meargă acolo, cheamă where_to_buy cu produsul și `stand`."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "kind": {"type": "string", "enum": ["food", "drink", "any"], "description": "Mâncare, băutură sau orice."},
                "max_price": {"type": "number", "description": "Bugetul, în lei, dacă omul l-a spus."},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "whats_on",
        "description": (
            "Cine cântă acum și ce urmează, din programul evenimentelor (happenings: titlu, scenă, oră). "
            "Fără `at` folosește ora de acum (Europe/Bucharest). Dacă sezonul nu a început sau s-a terminat, "
            "playing_now e gol, iar `next` arată primele momente care urmează după `at`. "
            "Folosește-l pentru „cine cântă acum?”, „ce urmează?”, „ce e diseară pe scenă?”."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "at": {
                    "type": "string",
                    "description": "Momentul de referință, ISO: 2027-07-17T22:00 sau 2027-07-17 (atunci ora 00:00). Opțional.",
                },
                "limit": {"type": "integer", "minimum": 1, "maximum": 10, "description": "Câte momente din „next”. Implicit 5."},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "bus_departures",
        "description": (
            "Autobuzele WAVEZ spre festival (direction=to) și înapoi după concert (direction=back), pe două linii prin "
            "stațiuni: Nord (Mamaia, Constanța, Eforie Nord, Eforie Sud) și Sud (Vama Veche, 2 Mai, Mangalia, Saturn, "
            "Venus, Neptun, Olimp). Întoarce plecările următoare din stația omului: ora la stație, ora de sosire, câte "
            "autobuze (mai multe la orele aglomerate), scaunele rezervabile și locurile în picioare rămase, prețurile "
            "(scaun rezervat = dublu, nerezervat = prețul stației, în picioare = jumătate, doar din stațiile la cel mult "
            "30 de minute). Rezervarea se face până cu o oră înainte; nerezervatul merge pe orice cursă a zilei."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "stop": {"type": "string", "description": "stația, de exemplu „Eforie Sud” sau „mangalia”"},
                "direction": {"type": "string", "enum": ["to", "back"]},
                "day": {"type": "string", "description": "AAAA-LL-ZZ; lipsă = azi"},
                "after": {"type": "string", "description": "HH:MM: doar plecările de la ora asta încolo (de exemplu 17:00 sau 23:30)"},
            },
            "required": ["stop", "direction"],
            "additionalProperties": False,
        },
    },
    {
        "name": "my_bus",
        "description": (
            "Biletele de autobuz ale omului logat: cursa, stația, locul, și când ajunge autobuzul în stația lui (după "
            "GPS-ul șoferului sau după orar), plus unde e acum autobuzul. Pentru „unde e autobuzul meu?”."
        ),
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "book_bus",
        "description": (
            "Pregătește rezervarea unui loc de autobuz: pune un buton care deschide rezervarea completată (cursa, "
            "stația, felul locului); omul alege locul pe schemă și plătește el. Folosește run_id din bus_departures. "
            "kind: reserved (scaun numerotat), free (nerezervat, fără run_id, cu day), standing (în picioare)."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "stop": {"type": "string"},
                "direction": {"type": "string", "enum": ["to", "back"]},
                "kind": {"type": "string", "enum": ["reserved", "free", "standing"]},
                "run_id": {"type": "string"},
                "day": {"type": "string"},
                "label": {"type": "string", "description": "textul butonului, de exemplu „Rezervă: 17:50 din Eforie Sud”"},
            },
            "required": ["stop", "direction", "kind", "label"],
            "additionalProperties": False,
        },
    },
]


# ---------- implementări ----------

def _search_events(ctx: ToolContext, q=None, date_from=None, date_to=None, tag=None):
    return services.list_events(q=q, date_from=date_from, date_to=date_to, tag=tag)


def _get_event(ctx: ToolContext, slug: str):
    event = services.get_event(slug)
    if event is None:
        raise ToolError(f"Nu există evenimentul „{slug}”. Folosește search_events ca să găsești slug-ul corect.")
    return event


def _get_faq(ctx: ToolContext, query: str | None = None):
    items = store.list_faq()
    if not query:
        return items
    words = [w for w in query.lower().split() if len(w) > 2]
    hits = [i for i in items if any(w in f"{i['question']} {i['answer']} {i['category']}".lower() for w in words)]
    return hits or items


def _get_regulament(ctx: ToolContext):
    return store.get_regulament()


def _find_places(ctx: ToolContext, category=None, query=None):
    places = store.list_places(category)
    if query:
        q = query.lower()
        places = [p for p in places if q in f"{p['name']} {p.get('description') or ''}".lower()] or places
    return places


def _camping_availability(ctx: ToolContext, date_from: str, date_to: str, guests: int):
    try:
        if date.fromisoformat(date_to) <= date.fromisoformat(date_from):
            raise ToolError("date_to trebuie să fie după date_from.")
    except ValueError as e:
        raise ToolError(f"Dată invalidă: {e}. Folosește formatul YYYY-MM-DD.") from e
    return store.camping_availability(date_from, date_to, guests)


def _get_product(sku: str) -> dict:
    product = services.get_product(sku)
    if product is None:
        raise ToolError(f"Nu există produsul cu sku „{sku}”. Ia sku-ul din get_event sau camping_availability.")
    return product


def _estimate_budget(ctx: ToolContext, items: list[dict], budget: float | None = None):
    lines, fees_total, base_total = [], 0.0, 0.0
    for it in items:
        p = _get_product(it["sku"])
        mult = it["qty"] * it.get("nights", 1)
        base = round(p["base_price"] * mult, 2)
        fees = round(sum(f["amount"] for f in p["fees"]) * mult, 2)
        base_total += base
        fees_total += fees
        lines.append({
            "sku": p["sku"], "name": p["name"], "qty": it["qty"], "nights": it.get("nights"),
            "unit_price_total": p["price_total"], "base": base, "fees": fees, "line_total": round(base + fees, 2),
        })
    total = round(base_total + fees_total, 2)
    out: dict[str, Any] = {
        "lines": lines,
        "subtotal_base": round(base_total, 2),
        "fees_total": round(fees_total, 2),
        "grand_total": total,
        "currency": "RON",
        "note": "Comisioanele sunt deja incluse în grand_total; în coș nu apare nicio taxă în plus.",
    }
    if budget is not None:
        out["budget"] = budget
        out["remaining"] = round(budget - total, 2)
        out["within_budget"] = total <= budget
    return out


def _add_to_cart(ctx: ToolContext, sku: str, qty: int, label: str, selection: dict | None = None, confirmed: bool = False):
    product = _get_product(sku)
    if product.get("sold_out"):
        raise ToolError(f"„{product['name']}” e epuizat.")
    need = product.get("needs_selection")
    selection = {k: str(v) for k, v in (selection or {}).items()} or None
    required = {"day": ["day"], "range": ["from", "to", "guests"], "slot": ["date", "time"]}.get(need or "", [])
    missing = [k for k in required if not selection or k not in selection]
    if missing:
        raise ToolError(f"Produsul „{product['name']}” are nevoie de selection cu câmpurile {missing} (tip '{need}').")

    if confirmed and ctx.cart_id:
        try:
            ctx.cart = _add_item(ctx, sku, qty, selection)
            return {"status": "added", "cart_grand_total": ctx.cart.get("totals", {}).get("grand_total")}
        except (CoreError, ValueError) as e:  # Invalid, NotFound, Conflict din app.core.errors
            raise ToolError(str(e)) from e

    action = {"type": "add_to_cart", "sku": sku, "qty": qty, "label": label}
    if selection:
        action["selection"] = selection
    ctx.add_action(action)
    return {"status": "proposed", "unit_price_total": product["price_total"],
            "note": "Omul vede doar butonul, cu numele produsului, nu și prețul. În răspuns scrie produsul cu prețul "
                    "total (unit_price_total × qty, cu comisioane) și spune-i că îl confirmă el din buton. "
                    "Nu spune că produsul e deja în coș."}


def _open_event(ctx: ToolContext, slug: str, label: str):
    _get_event(ctx, slug)
    ctx.add_action({"type": "open_event", "slug": slug, "label": label})
    return PROPOSED


def _show_on_map(ctx: ToolContext, slug: str, label: str, start: str | None = None):
    places = store.list_places(None)
    if not any(p["slug"] == slug for p in places):
        raise ToolError(f"Nu există locul „{slug}”. Folosește find_places.")
    if start and start != slug:
        if not any(p["slug"] == start for p in places):
            raise ToolError(f"Nu există locul de plecare „{start}”. Folosește find_places.")
        # harta (MapPage) desenează drumul între două locuri la /harta?loc=<unde>&de=<de unde>
        ctx.add_action({"type": "navigate", "path": f"/harta?loc={slug}&de={start}", "label": label})
        return PROPOSED | {"route": True}
    ctx.add_action({"type": "show_place", "slug": slug, "label": label})
    return PROPOSED | {"route": False, "note": "S-a pus doar locul, fără drum: pentru drum e nevoie de `start`."}


_ADD_ITEM_TAKES_USER = "user_id" in inspect.signature(services.add_item).parameters


def _add_item(ctx: ToolContext, sku: str, qty: int, selection: dict | None):
    """Cu contul omului (presale, #92), cât timp nucleul acceptă `user_id`."""
    if selection:  # fără câmpurile `*_zi` pe care le adaugă _add_weekdays (modelul le poate copia din bus_trips)
        selection = {k: v for k, v in selection.items() if not k.endswith("_zi")}
    if _ADD_ITEM_TAKES_USER:
        return services.add_item(ctx.cart_id, sku, qty, selection, user_id=ctx.user_id)
    return services.add_item(ctx.cart_id, sku, qty, selection)


def _bus_trips(ctx: ToolContext, day: str, from_city: str | None = None):
    from app.festival import store as festival  # Onete

    out = []
    for trip in festival.list_trips(day, from_city):
        product = trip["product"]
        out.append(
            {
                "from": trip["from"],
                "to": trip["to"],
                "departs_at": trip["departs_at"],
                "arrives_at": trip["arrives_at"],
                "seats_left": trip["seats_left"],
                "sku": product["sku"],
                "name": product["name"],
                "price_total": product.get("price_total"),
                "fees": product.get("fees"),
                "selection": trip["selection"],
            }
        )
    return out


def _presale(ctx: ToolContext, slug: str | None = None):
    """Presale (Ayan): starea, dacă omul are acces și de ce, cu contul din conversație."""
    from app.core import presale  # Ayan

    if slug:
        return presale.for_event(slug, ctx.user_id)
    return presale.all_for(ctx.user_id) or {"note": "Acum nu e niciun eveniment cu presale."}


# ---------- WAVEZ 2: navigare, prieteni, reduceri ----------



def _navigate(ctx: ToolContext, page: str, label: str | None = None):
    route = ROUTES.get(page)
    if route is None:
        raise ToolError(f"Nu știu pagina „{page}”. Alege una dintre: {', '.join(ROUTES)}.")
    ctx.add_action({"type": "navigate", "path": route[0], "label": label or route[1]})
    return PROPOSED | {"path": route[0]}


def _current_user(ctx: ToolContext) -> dict:
    if ctx.user_id is None:
        raise ToolError("Omul nu e logat: roagă-l să intre în cont ca să poți face asta.")
    from app.core import auth  # Ayan

    user = auth.get_user(ctx.user_id)
    if not user:
        raise ToolError("Omul nu e logat: roagă-l să intre în cont ca să poți face asta.")
    return user


def _ago(iso: str | None) -> str | None:
    """„acum 2 minute”, calculat în Python ca modelul să nu facă socoteli cu ore."""
    if not iso:
        return None
    seconds = max(0, int((datetime.now(timezone.utc) - datetime.fromisoformat(iso)).total_seconds()))
    if seconds < 60:
        return "chiar acum"
    minutes = seconds // 60
    if minutes < 60:
        return "acum 1 minut" if minutes == 1 else f"acum {minutes} minute"
    hours = minutes // 60
    return "acum o oră" if hours == 1 else f"acum {hours} ore"


def _find_friend(ctx: ToolContext, name: str):
    user = _current_user(ctx)
    from app.core import location  # Ayan (WAVEZ 2)

    matches = location.find_person(user["id"], name)
    if not matches:
        return {
            "found": False,
            "note": "Nu e nimeni cu numele ăsta în familia sau în grupurile omului. Nu ghici unde e; "
            "spune-i că îl poate adăuga într-un grup din Prieteni.",
            "people_in_circle": [p["first_name"] for p in location.people_for(user["id"])],
        }
    out = []
    for person in matches[:3]:
        place = person.get("place")
        row = {"name": person["first_name"], "relation": person.get("relation"), "sharing": person.get("sharing", False)}
        if not row["sharing"]:
            row["note"] = "Nu își împarte locația. Nu ghici unde e."
        elif not place:
            row["note"] = "Își împarte locația, dar n-a mai fost văzut în ultima zi."
        else:
            row |= {
                "zone": place.get("zone_name") or place.get("label"),
                "where": place.get("where"),
                "seen": _ago(place.get("seen_at")),
                "live": place.get("live", False),
                "source": place.get("source"),
            }
            ctx.add_action(
                {"type": "locate", "user_id": person["user_id"], "zone": place.get("zone"), "label": f"{person['first_name']} pe hartă"}
            )
        out.append(row)
    return {"found": True, "people": out}


def _ask_discount(ctx: ToolContext, reason: str):
    user = _current_user(ctx)
    from app.core import discounts  # Ayan (WAVEZ 2): serverul hotărăște

    result = discounts.grant(user, reason)
    d = result.get("discount")
    if d and d.get("usable"):
        ctx.add_action(
            {"type": "discount", "code": d["code"], "percent": d["percent"], "expires_at": d["expires_at"], "label": f"Reducerea de {d['percent']}%"}
        )
    # un refuz e un răspuns normal: modelul transmite `message`
    return {"granted": result.get("granted", False), "message": result.get("message"), "code": d and d.get("code"),
            "percent": d and d.get("percent"), "expires_at": d and d.get("expires_at")}


def _list_lodging(ctx: ToolContext):
    from app.festival import store as festival  # Onete

    return festival.list_lodging()


_LEVELS = {"ok": "liber", "busy": "animat", "crowded": "aglomerat", "danger": "periculos"}


def _crowd_status(ctx: ToolContext):
    from app.festival import store as festival  # Onete; importat aici, ca asistentul să meargă și fără el

    live = festival.live_status()
    zones = [
        {
            "name": z["name"],
            "people": z["people"],
            "capacity": z["capacity"],
            "level": z["level"],
            "level_ro": _LEVELS.get(z["level"], z["level"]),
            "trend": z.get("trend"),
        }
        for z in sorted(live["zones"], key=lambda z: -z["density"])
    ]
    return {
        "simulated": True,
        "temperature_c": live["temperature_c"],
        "zones": zones,
        "alerts": live.get("alerts", []),
    }


_TZ = ZoneInfo("Europe/Bucharest")


def _now() -> datetime:
    """Ora de acum; pentru demo, ASSISTANT_DEMO_NOW (de ex. 2027-07-17T22:30) fixează „acum” în sezon."""
    demo = os.environ.get("ASSISTANT_DEMO_NOW", "").strip()
    if demo:
        try:
            moment = datetime.fromisoformat(demo)
            return moment if moment.tzinfo else moment.replace(tzinfo=_TZ)
        except ValueError:
            pass
    return datetime.now(_TZ)


def _parse_at(at: str | None) -> datetime:
    if not at:
        return _now()
    try:
        moment = datetime.fromisoformat(at.strip())
    except ValueError as e:
        raise ToolError(f"Nu înțeleg momentul „{at}”. Folosește formatul 2027-07-17T22:00.") from e
    return moment if moment.tzinfo else moment.replace(tzinfo=_TZ)


def _whats_on(ctx: ToolContext, at: str | None = None, limit: int = 5):
    moment = _parse_at(at)
    limit = max(1, min(int(limit or 5), 10))
    now_playing, upcoming = [], []
    for summary in services.list_events():
        event = services.get_event(summary["slug"]) or {}
        for h in event.get("happenings", []):
            start, end = datetime.fromisoformat(h["starts_at"]), datetime.fromisoformat(h["ends_at"])
            item = {
                "title": h["title"],
                "stage": h.get("stage") or summary["location_name"],
                "starts_at": h["starts_at"],
                "ends_at": h["ends_at"],
                "event_slug": summary["slug"],
                "event_title": summary["title"],
            }
            if start <= moment < end:
                now_playing.append(item)
            elif start > moment:
                upcoming.append(item)
    upcoming.sort(key=lambda i: i["starts_at"])
    return {"at": moment.isoformat(timespec="minutes"), "playing_now": now_playing, "next": upcoming[:limit]}


_PRICES: dict | None = None


def _prices() -> dict:
    """Prețurile orientative de la standuri (app/data/stand_prices.json): doar Helios le știe, aplicația nu le afișează."""
    global _PRICES
    if _PRICES is None:
        from pathlib import Path

        path = Path(__file__).resolve().parents[1] / "data" / "stand_prices.json"
        _PRICES = json.loads(path.read_text(encoding="utf-8"))
    return _PRICES


def stand_price(product: str, stand: str) -> int | None:
    """Prețul în lei al produsului la stand: cel scris anume sau prețul obișnuit, mutat puțin, mereu la fel pentru același stand."""
    import zlib

    data = _prices()
    item = data["products"].get(product)
    if not item:
        return None
    fixed = data.get("stands", {}).get(stand, {}).get(product)
    if fixed is not None:
        return int(fixed)
    shift = zlib.crc32(f"{stand}|{product}".encode()) % 5 - 2  # -2..2 trepte
    return int(item["base"] + shift * item["step"])


def _cheap_eats(ctx: ToolContext, kind: str = "any", max_price: float | None = None):
    from app.core import auth

    user = auth.get_user(ctx.user_id) if ctx.user_id else None
    minor = bool(user and user.get("is_minor"))
    names = {p["slug"]: p["name"] for p in store.list_places()}
    found = []
    for product in store.list_products():
        info = _prices()["products"].get(product["slug"])
        if not info or (kind != "any" and info["kind"] != kind) or (minor and product.get("adults_only")):
            continue
        offers = [(stand_price(product["slug"], st), st) for st in product["stands"] if st in names]
        if not offers:
            continue
        price, st = min(offers)
        if max_price is not None and price > max_price:
            continue
        found.append({"product": product["slug"], "product_name": product["name"], "what": info["what"], "price_lei": price,
                      "stand": st, "stand_name": names[st], "adults_only": bool(product.get("adults_only"))})
    found.sort(key=lambda f: f["price_lei"])
    return {"demo_prices": True, "items": found[:8],
            "note": "Prețuri orientative, de demo. Pentru drumul până la un stand: where_to_buy cu produsul și `stand`."}


def _where_to_buy(ctx: ToolContext, product: str, near: str | None = None, stand: str | None = None):
    from app.core import auth, location
    from app.festival import stands  # Onete

    user = auth.get_user(ctx.user_id) if ctx.user_id else None
    zone = None
    if user and not near:
        zone = (location.status(user["id"]).get("place") or {}).get("zone")
    if zone and not any(z["slug"] == zone for z in stands.store.list_zones()):
        zone = None  # e pe altă planetă
    result = stands.recommend(product, near=near or zone, minor=bool(user and user.get("is_minor")), stand=stand)
    # harta știe deja zona împărțită; `de` e doar pentru locul spus de om, și doar dacă e un loc de pe hartă
    start = f"&de={near}" if near and any(p["slug"] == near for p in store.list_places()) else ""
    best = result["best"]
    ctx.add_action({"type": "navigate", "path": f"/harta?produs={result['product']}&place={best['slug']}{start}", "label": f"Drumul până la {best['name']}"})
    # prețurile orientative, doar pentru Helios
    info = _prices()["products"].get(result["product"])
    if info:
        offers = [o for o in [best, *result.get("others", []), result.get("nearest")] if o]
        for o in offers:
            o["price_lei"] = stand_price(result["product"], o["slug"])
        low = min(offers, key=lambda o: o["price_lei"])
        result = result | {"price_for": info["what"], "demo_prices": True,
                           "cheapest": {"slug": low["slug"], "name": low["name"], "price_lei": low["price_lei"]}}
    return result


_HANDLERS: dict[str, Callable[..., Any]] = {
    "where_to_buy": _where_to_buy,
    "cheap_eats": _cheap_eats,
    "search_events": _search_events,
    "get_event": _get_event,
    "get_faq": _get_faq,
    "get_regulament": _get_regulament,
    "find_places": _find_places,
    "camping_availability": _camping_availability,
    "estimate_budget": _estimate_budget,
    "add_to_cart": _add_to_cart,
    "open_event": _open_event,
    "show_on_map": _show_on_map,
    "whats_on": _whats_on,
    "crowd_status": _crowd_status,
    "bus_trips": _bus_trips,
    "list_lodging": _list_lodging,
    "presale": _presale,
    "navigate": _navigate,
    "find_friend": _find_friend,
    "ask_discount": _ask_discount,
}


ZILE = ["luni", "marți", "miercuri", "joi", "vineri", "sâmbătă", "duminică"]
_ISO_DATE = re.compile(r"^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$")


def weekday_ro(value: str) -> str | None:
    """Ziua săptămânii în română pentru o dată ISO („2027-07-31” sau „2027-07-31T21:00:00+03:00”)."""
    m = _ISO_DATE.match(value)
    if not m:
        return None
    try:
        return ZILE[date.fromisoformat(m.group(1)).weekday()]
    except ValueError:
        return None


def _add_weekdays(obj: Any) -> Any:
    """Pune lângă fiecare câmp cu dată ISO un câmp `<cheie>_zi` (#14, #39): modelul nu mai calculează ziua singur."""
    if isinstance(obj, list):
        return [_add_weekdays(x) for x in obj]
    if not isinstance(obj, dict):
        return obj
    out: dict = {}
    for k, v in obj.items():
        out[k] = _add_weekdays(v)
        if isinstance(v, str) and (zi := weekday_ro(v)):
            out[f"{k}_zi"] = zi
    return out


def run_tool(ctx: ToolContext, name: str, tool_input: dict) -> tuple[str, bool]:
    """Execută un tool. Întoarce (conținut text pentru tool_result, is_error)."""
    handler = _HANDLERS.get(name)
    if handler is None:
        return f"Tool necunoscut: {name}", True
    try:
        result = handler(ctx, **(tool_input or {}))
        return (result if isinstance(result, str) else json.dumps(_add_weekdays(result), ensure_ascii=False)), False
    except ToolError as e:
        return str(e), True
    except (CoreError, ValueError) as e:  # erorile din services/store ajung la model, nu opresc conversația
        return str(e), True
    except TypeError as e:
        return f"Parametri invalizi pentru {name}: {e}", True
    except Exception:  # un tool stricat (date lipsă etc.) nu oprește toată conversația: modelul răspunde fără el
        logging.getLogger(__name__).exception("Tool-ul %s a căzut", name)
        return f"Eroare internă la {name}: informația nu e disponibilă acum.", True


# ------------------------------------------------------------ Helios vorbește primul: concertul care urmează

WALK_M_PER_MIN = 75  # pas de festival, prin mulțime
SOON_MINUTES = 45


def _ticket_events(user_id: int | None) -> set[str]:
    """Evenimentele pentru care omul are bilet valid (cumpărat de el sau dat lui)."""
    if not user_id:
        return set()
    from sqlalchemy import or_, select

    from app.core import db
    from app.core.store import store as core

    o, t = db.orders, db.tickets
    with core.engine.connect() as conn:
        skus = conn.execute(select(t.c.sku).select_from(t.join(o, t.c.order_number == o.c.number))
                            .where(t.c.status != "cancelled", or_(t.c.assigned_to == user_id, o.c.user_id == user_id))).scalars().all()
    return {core.products[s]["event_slug"] for s in skus if s in core.products and core.products[s].get("event_slug")}


def next_show(user_id: int | None = None) -> dict | None:
    """Ce începe în următoarele 45 de minute, cu prioritate concertele la care omul are bilet.
    Cu zona omului (dacă își împarte locația), și câte minute are de mers până la scenă. None = nimic curând.
    „Acum” e ASSISTANT_DEMO_NOW, dacă e pus (sezonul e în 2027)."""
    from app.core import location
    from app.core.store import store as core

    moment = _now()
    mine = _ticket_events(user_id)
    soon = []
    for e in core.events.values():
        for h in e.get("happenings", []):
            start = datetime.fromisoformat(h["starts_at"])
            minutes = round((start - moment).total_seconds() / 60)
            if 0 <= minutes <= SOON_MINUTES:
                soon.append((e["slug"] not in mine, minutes, e, h))
    if not soon:
        return None
    _, minutes, e, h = min(soon, key=lambda x: (x[0], x[1]))
    venue = next((loc for loc in store.list_locations() if loc["slug"] == e["location_slug"]), {})
    where = venue.get("name") or e.get("location_name") or h.get("stage")
    walk = None
    if user_id:
        try:
            place = location.status(user_id).get("place")
        except Exception:
            place = None
        if place and place.get("lat") is not None and venue.get("lat") is not None:
            meters = location._meters(place["lat"], place["lng"], venue["lat"], venue["lng"])
            walk = max(1, round(meters / WALK_M_PER_MIN))
    when = "acum" if minutes == 0 else f"în {minutes} {'minut' if minutes == 1 else 'de minute' if minutes >= 20 else 'minute'}"
    text = f"{h['title']} începe {when}, la {where}."
    if walk is not None:
        text += f" Ești la {walk} {'minut' if walk == 1 else 'de minute' if walk >= 20 else 'minute'} de mers."
    return {
        "id": f"concert:{e['slug']}:{h['starts_at']}",
        "text": text,
        "prompt": f"Cum ajung la {where} pentru {h['title']} și ce mai cântă după?",
        "to": f"/harta?place={e['location_slug']}",
        "has_ticket": e["slug"] in mine,
        "starts_in": minutes,
        "walk_minutes": walk,
    }


# ------------------------------------------------------------ autobuzele (Robert, /drum)


def _bus_stop(name: str) -> tuple[str, dict]:
    """Stația după nume sau slug, fără diacritice și majuscule. Întoarce (linia, stația)."""
    import unicodedata

    from app.buses import schedule as bus_sc

    def plain(x: str) -> str:
        return "".join(c for c in unicodedata.normalize("NFD", x.lower()) if unicodedata.category(c) != "Mn").replace("-", " ")

    want = plain(name or "")
    for ln in bus_sc.data()["lines"]:
        for st in ln["stops"]:
            if plain(st["slug"]) == want or plain(st["name"]).startswith(want) or want.startswith(plain(st["name"]).split(",")[0]):
                return ln["slug"], st
    stops = ", ".join(st["name"] for ln in bus_sc.data()["lines"] for st in ln["stops"])
    raise ToolError(f"Nu am stația „{name}”. Stațiile sunt: {stops}.")


def _bus_departures(ctx: ToolContext, stop: str, direction: str, day: str | None = None, after: str | None = None):
    from app.buses import bookings as bus_bk, schedule as bus_sc

    line, st = _bus_stop(stop)
    now = bus_sc.now()
    d = date.fromisoformat(day) if day else (now - timedelta(hours=6)).date()
    out = []
    for rid in bus_sc.runs_for(line, direction, d):
        r = bus_bk.run(rid)
        at = bus_sc.stop_time(r, st["slug"])
        if at < now or (after and at.strftime("%H:%M") < after and not (direction == "back" and at.hour < 6)):
            continue
        left = bus_bk.seats_left(r)
        out.append({"run_id": rid, "at": at.isoformat(timespec="minutes"), "arrives_at": r["arrives_at"],
                    "buses": r["buses"], "reserved_left": left["reserved"],
                    "standing_left": left["standing"] if bus_sc.standing_allowed(line, st["slug"]) else 0,
                    "bookable": (at - now).total_seconds() >= bus_sc.data()["reserve_until_minutes"] * 60})
        if len(out) >= 10:
            break
    return {"line": line, "stop": st["name"], "stop_slug": st["slug"], "direction": direction, "day": d.isoformat(),
            "minutes_to_festival": st["minutes"], "prices_lei_cu_comisioane": _bus_prices(line, st["slug"]),
            "standing_allowed": bus_sc.standing_allowed(line, st["slug"]),
            "free_tickets_left": bus_bk.free_left(line, direction, d), "departures": out}


def _bus_prices(line: str, stop: str) -> dict:
    """Aceleași prețuri ca în pagina /drum: finale, cu comisioanele aplicației."""
    from app.buses.routes import _prices

    return _prices(line, stop)


def _my_bus(ctx: ToolContext):
    from app.buses import bookings as bus_bk, live as bus_live

    user = _current_user(ctx)
    items = []
    on_road = {b["run_id"]: b for b in bus_live.buses() if b["bus"] == 1}
    for b in bus_bk.mine(user["id"]):
        item = {k: b[k] for k in ("line_name", "direction", "service_date", "stop_name", "at", "kind", "bus", "seat", "price", "status")}
        if b["run_id"] and b["status"] == "paid":
            item["eta"] = bus_live.eta(b["run_id"], b["stop"])
            bus = on_road.get(b["run_id"])
            if bus:
                item["bus_now"] = {"next_stop": bus["next_stop_name"], "at": bus["next_at"], "gps": bus["live"]}
        items.append(item)
    ctx.add_action({"type": "navigate", "path": "/drum?tab=autobuze", "label": "Biletele mele de autobuz"})
    return {"bookings": items} if items else {"bookings": [], "note": "Omul nu are bilete de autobuz."}


def _book_bus(ctx: ToolContext, stop: str, direction: str, kind: str, label: str, run_id: str | None = None,
              day: str | None = None):
    from urllib.parse import urlencode

    from app.buses import bookings as bus_bk

    line, st = _bus_stop(stop)
    if kind != "free":
        r = bus_bk.run(run_id or "")
        if not r or r["line"] != line or r["direction"] != direction:
            raise ToolError("run_id lipsește sau nu e o cursă a stației: ia-l din bus_departures.")
    q = {"tab": "autobuze", "linie": line, "statie": st["slug"], "sens": direction, "fel": kind}
    if run_id and kind != "free":
        q["cursa"] = run_id
    if day:
        q["zi"] = day
    ctx.add_action({"type": "navigate", "path": f"/drum?{urlencode(q)}", "label": label})
    return PROPOSED


_HANDLERS.update({"bus_departures": _bus_departures, "my_bus": _my_bus, "book_bus": _book_bus})
