"""Owner: Petru. Tool-urile asistentului: definițiile pentru Messages API și execuția lor.

Tool-urile apelează funcțiile interne din docs/API_CONTRACT.md („Interfața Python internă”):
- app/core/services.py (Ayan): evenimente, produse, coș;
- app/content/store.py (Onete): locuri, FAQ, regulament, camping.
Cât timp acelea ridică NotImplementedError, folosim datele fictive din stubs.py.

Tool-urile de acțiune (add_to_cart, open_event, show_on_map) nu schimbă nimic singure:
adaugă o acțiune propusă în ChatResponse.actions, pe care frontend-ul o execută după confirmarea omului.
Excepție: add_to_cart cu confirmed=true și cart_id primit adaugă direct în coș (contract: „Dacă primește cart_id…”).
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import date
from typing import Any, Callable

from app.assistant import stubs
from app.content import store
from app.core import services
from app.core.errors import CoreError


def _call(real: Callable, fallback: Callable, *args, **kwargs):
    """Apelează implementarea reală; dacă nu e gata încă, folosește stub-ul."""
    try:
        return real(*args, **kwargs)
    except NotImplementedError:
        return fallback(*args, **kwargs)


@dataclass
class ToolContext:
    cart_id: str | None = None
    actions: list[dict] = field(default_factory=list)
    cart: dict | None = None

    def add_action(self, action: dict) -> None:
        if action not in self.actions:
            self.actions.append(action)


class ToolError(Exception):
    """Eroare pe care o trimitem modelului ca tool_result cu is_error=true."""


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
            "Caută evenimente în calendarul VALURI. Întoarce EventSummary[] (slug, titlu, date, locație, tag-uri, "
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
            "Categorii: toalete, intrari, medical, mancare, cafea, shopping, nightlife, entertainment, activitati, evenimente, info."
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
        "description": "Pune un buton „Arată pe hartă” sub răspuns, pentru un loc (slug din find_places).",
        "input_schema": {
            "type": "object",
            "properties": {"slug": {"type": "string"}, "label": {"type": "string"}},
            "required": ["slug", "label"],
            "additionalProperties": False,
        },
    },
]


# ---------- implementări ----------

def _search_events(ctx: ToolContext, q=None, date_from=None, date_to=None, tag=None):
    return _call(services.list_events, stubs.list_events, q=q, date_from=date_from, date_to=date_to, tag=tag)


def _get_event(ctx: ToolContext, slug: str):
    event = _call(services.get_event, stubs.get_event, slug)
    if event is None:
        raise ToolError(f"Nu există evenimentul „{slug}”. Folosește search_events ca să găsești slug-ul corect.")
    return event


def _get_faq(ctx: ToolContext, query: str | None = None):
    items = _call(store.list_faq, stubs.list_faq)
    if not query:
        return items
    words = [w for w in query.lower().split() if len(w) > 2]
    hits = [i for i in items if any(w in f"{i['question']} {i['answer']} {i['category']}".lower() for w in words)]
    return hits or items


def _get_regulament(ctx: ToolContext):
    return _call(store.get_regulament, stubs.get_regulament)


def _find_places(ctx: ToolContext, category=None, query=None):
    places = _call(store.list_places, stubs.list_places, category)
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
    return _call(store.camping_availability, stubs.camping_availability, date_from, date_to, guests)


def _get_product(sku: str) -> dict:
    product = _call(services.get_product, stubs.get_product, sku)
    if product is None:
        # CERERE către Onete: backend/app/data/bookables.json cu produsele de camping, mese și padel.
        # Până atunci, sku-urile de camping vin din stubs.camping_availability și le găsim doar în stub-uri.
        # TODO(Petru): scoate fallback-ul după ce bookables.json e pe main.
        product = stubs.get_product(sku)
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
            ctx.cart = services.add_item(ctx.cart_id, sku, qty, selection)
            return {"status": "added", "cart_grand_total": ctx.cart.get("totals", {}).get("grand_total")}
        except NotImplementedError:
            pass  # coșul nu e gata: propunem acțiunea, o face frontend-ul
        except (CoreError, ValueError) as e:  # Invalid, NotFound, Conflict din app.core.errors
            raise ToolError(str(e)) from e

    action = {"type": "add_to_cart", "sku": sku, "qty": qty, "label": label}
    if selection:
        action["selection"] = selection
    ctx.add_action(action)
    return {"status": "proposed", "unit_price_total": product["price_total"],
            "note": "Omul vede butonul și confirmă el. Nu spune că produsul e deja în coș."}


def _open_event(ctx: ToolContext, slug: str, label: str):
    _get_event(ctx, slug)
    ctx.add_action({"type": "open_event", "slug": slug, "label": label})
    return {"status": "proposed"}


def _show_on_map(ctx: ToolContext, slug: str, label: str):
    places = _call(store.list_places, stubs.list_places, None)
    if not any(p["slug"] == slug for p in places):
        raise ToolError(f"Nu există locul „{slug}”. Folosește find_places.")
    ctx.add_action({"type": "show_place", "slug": slug, "label": label})
    return {"status": "proposed"}


_HANDLERS: dict[str, Callable[..., Any]] = {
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
}


def run_tool(ctx: ToolContext, name: str, tool_input: dict) -> tuple[str, bool]:
    """Execută un tool. Întoarce (conținut text pentru tool_result, is_error)."""
    handler = _HANDLERS.get(name)
    if handler is None:
        return f"Tool necunoscut: {name}", True
    try:
        result = handler(ctx, **(tool_input or {}))
        return (result if isinstance(result, str) else json.dumps(result, ensure_ascii=False)), False
    except ToolError as e:
        return str(e), True
    except (CoreError, ValueError) as e:  # erorile din services/store ajung la model, nu opresc conversația
        return str(e), True
    except TypeError as e:
        return f"Parametri invalizi pentru {name}: {e}", True
