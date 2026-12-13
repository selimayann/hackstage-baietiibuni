"""Owner: Onete. Standurile: ce se vinde, cât se stă la coadă acum și unde merită să mergi.

Coada e simulată, ca restul aglomerației: vine din cât de plină e zona de lângă stand (store.zones_now) și din cât
de căutat e standul (`popular` din products.json). Recomandarea adună drumul pe jos cu statul la coadă, deci un stand
mai îndepărtat, dar liber, poate câștiga. Harta face aceeași socoteală cu drumul exact, pe alei (components/places/stands.ts).
"""
from __future__ import annotations

import math
import re
import unicodedata

from app.content import store as content
from app.core.errors import Invalid, NotFound
from app.festival import store

BUSY, CROWDED = 5, 10  # minute la coadă
FULL_WAIT = 15  # minute la un stand obișnuit, când zona de lângă el e plină
WORTH = 3  # minute: de la atâta diferență îi spunem omului să ocolească un stand
LEVELS_RO = {"ok": "liber", "busy": "animat", "crowded": "aglomerat"}

# Aceleași măsuri ca pe harta din frontend (plan.ts, crowdRoute.ts)
_UNITS = 453 / 1000  # unități 3D pe pixel, în desenul de 1000 × 640
_TILT = math.cos(0.436)
_UNITS_PER_MINUTE = 36
_DETOUR = 1.25  # cât e drumul pe alei față de linia dreaptă; măsurat cu route.ts, abaterea medie e sub un minut


def _xy(p: dict) -> tuple[float, float]:
    """Locul pe desenul de 1000 × 640: un loc din places.json sau o zonă."""
    x, y = p["map_xy"] if "map_xy" in p else (p["x"], p["y"])
    return x * 10, y * 6.4


def walk_minutes(a: dict, b: dict) -> int:
    """Cât faci pe jos, aproximativ. Drumul exact, pe lângă mulțime, îl calculează harta."""
    (ax, ay), (bx, by) = _xy(a), _xy(b)
    distance = math.hypot(ax - bx, (ay - by) / _TILT) * _UNITS
    return round(distance * _DETOUR / _UNITS_PER_MINUTE)


# ---------------------------------------------------------------- coada simulată


def _crowd_at(place: dict, zones: list[dict]) -> float:
    """Cât de plin e în jurul unui loc: zona în care e contează întreg, cele de lângă tot mai puțin cu distanța."""
    x, y = _xy(place)
    best = 0.0
    for z in zones:
        zx, zy = _xy(z)
        away = math.hypot((x - zx) / (z["size"] * 10), (y - zy) / (z["size"] * 8))  # 1 = marginea zonei
        best = max(best, z["density"] / (1 + 0.5 * max(0.0, away - 1)))
    return best


def _wait(slug: str, crowd: float, cold: bool, now: dict) -> int:
    """Minutele la coadă. Când e foarte cald, la băuturi reci și înghețată se adună mai multă lume."""
    own = sum(map(ord, slug))  # fiecare stand are ritmul lui
    load = crowd * content.stand_popularity(slug) * (1 + 0.08 * math.sin(now["minute"] / 15 + own))
    if cold:
        load *= 1 + 0.3 * min(1.0, max(0.0, (now["temperature"] - 30) / 7))
    return min(45, round(FULL_WAIT * load * load))


def _level(wait: int) -> str:
    return "crowded" if wait >= CROWDED else "busy" if wait >= BUSY else "ok"


def list_stands() -> list[dict]:
    """Toate standurile cu produse (Stand), cu coada de acum."""
    now = store.zones_now()
    places = {p["slug"]: p for p in content.base_places()}
    sold: dict[str, list[dict]] = {}
    for p in content.list_products():
        for slug in p["stands"]:
            sold.setdefault(slug, []).append(p)
    out = []
    for slug, products in sold.items():
        place = places[slug]
        wait = _wait(slug, _crowd_at(place, now["zones"]), any(p.get("cold") for p in products), now)
        out.append({
            "slug": slug, "name": place["name"], "map_xy": place["map_xy"], "products": [p["slug"] for p in products],
            "wait_minutes": wait, "level": _level(wait),
        })
    return out


# ---------------------------------------------------------------- ce vrea omul și unde îl trimitem


def _plain(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in text if not unicodedata.combining(c))))


def find_product(text: str) -> dict | None:
    """Produsul din ce scrie omul: „shaorma”, „vreau o shaormă”, „niște mici”. Câștigă potrivirea cea mai lungă."""
    words = f" {_plain(text)} "
    best, length = None, 0
    for p in content.list_products():
        for name in (p["slug"], p["name"], *p["aliases"]):
            key = _plain(name)
            if len(key) > length and f" {key} " in words:
                best, length = p, len(key)
    return best


def recommend(product: str, near: str | None = None, minor: bool = False, limit: int = 4) -> dict:
    """Unde să meargă omul acum pentru un produs: standurile în ordinea drum + coadă.

    `near` e locul lângă care e omul: slug din places.json sau o zonă din zones.json. Fără el contează doar coada.
    `minor`: produsele pentru adulți sunt refuzate.
    `skip` din rezultat e standul la care ar fi mers din reflex (cel mai apropiat), dacă acolo durează clar mai mult.
    """
    item = find_product(product)
    if not item:
        raise NotFound(f"Nu știm un stand pentru „{product}”. Avem: {', '.join(p['name'] for p in content.list_products())}.")
    if minor and item.get("adults_only"):
        raise Invalid(f"{item['name']}: doar pentru cei de peste 18 ani.")
    start = None
    if near:
        start = next((p for p in [*content.base_places(), *store.zones_now()["zones"]] if p["slug"] == near), None)
        if not start:
            raise NotFound(f"Nu există locul „{near}” pe hartă.")

    options = []
    for s in list_stands():
        if item["slug"] not in s["products"]:
            continue
        walk = walk_minutes(start, s) if start else None
        options.append({
            "slug": s["slug"], "name": s["name"], "level": s["level"], "level_ro": LEVELS_RO[s["level"]],
            "wait_minutes": s["wait_minutes"], "walk_minutes": walk, "total_minutes": s["wait_minutes"] + (walk or 0),
        })
    nearest = min(options, key=lambda o: o["walk_minutes"]) if start else max(options, key=lambda o: o["wait_minutes"])
    options.sort(key=lambda o: (o["total_minutes"], o["wait_minutes"]))
    best = options[0]
    return {
        "product": item["slug"], "product_name": item["name"], "adults_only": bool(item.get("adults_only")), "simulated": True,
        "near": start and {"slug": start["slug"], "name": start["name"]},
        "best": best,
        "others": [o for o in options if o is not best][:limit - 1],
        "skip": nearest if nearest["total_minutes"] - best["total_minutes"] >= WORTH else None,
    }
