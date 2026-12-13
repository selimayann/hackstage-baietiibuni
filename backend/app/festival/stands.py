"""Owner: Onete. Standurile: ce se vinde, cât se stă la coadă acum și unde merită să mergi.

Coada nu se ghicește din câți oameni sunt în zonă: cine doar trece sau ascultă muzică nu comandă. Vine din ce știe casa
standului (`queue` din products.json):
- `orders`: comenzile în așteptare și cât de repede sunt predate, deci minute;
- `payments`: doar plățile cu brățara, deci cât de ocupată e casa, fără minute;
- `none`: standul n-are nimic sau a cerut să nu-i arătăm coada. Spunem „necunoscută”, nu inventăm.
Comenzile și plățile sunt simulate (`_till`). Estimarea citește doar ce ar raporta o casă, deci ar merge și cu date reale.

Recomandarea adună drumul cu coada de la sosire, aceeași formulă pentru toate standurile. Harta face aceeași socoteală
cu drumul exact, pe alei (components/places/stands.ts).
"""
from __future__ import annotations

import math
import re
import unicodedata

from app.content import store as content
from app.core.errors import Invalid, NotFound
from app.festival import store

BUSY, CROWDED = 5, 10  # minute la coadă
WORTH = 3  # minute: sub atâta diferență, două standuri sunt la fel de bune
RECENT, TREND, HISTORY = 10, 5, 40  # minute: pentru ritmul casei, pentru tendință, cât simulăm în urmă
HIDDEN = 2  # minute în plus când casa merge la maximum
PAYMENTS_WAIT = {"ok": 2, "busy": 5, "crowded": 11}  # cu ce comparăm un stand când știm doar plățile
UNKNOWN_WAIT = 8  # la fel, când nu știm nimic: nici premiat, nici scos din listă
AHEAD = 10  # minute: mai departe de atât nu prelungim tendința cozii

# simulatorul
SPEED = {False: 2.0, True: 3.0}  # comenzi predate pe minut; True = băuturi reci și înghețată
ORDERING = 1.7  # cât din capacitatea casei cer oamenii din jur când zona e plină
GIVE_UP = 30  # minute de coadă la care nu mai stă nimeni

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


# ---------------------------------------------------------------- simulatorul: ce ar raporta casele standurilor


def _near(place: dict) -> list[tuple[str, float]]:
    """Cât contează fiecare zonă la un loc: cea în care e contează întreg, restul tot mai puțin cu distanța."""
    x, y = _xy(place)
    out = []
    for z in store._zones():
        zx, zy = _xy(z)
        away = math.hypot((x - zx) / (z["size"] * 10), (y - zy) / (z["size"] * 8))  # 1 = marginea zonei
        out.append((z["slug"], 1 / (1 + 0.5 * max(0.0, away - 1))))
    return out


def _till(slug: str, cold: bool, crowds: list[float], past: list[dict]) -> dict:
    """Casa unui stand în ultimele minute: comenzi date, predate și în așteptare.

    Doar o parte din oamenii din jur comandă, după cât de căutat e standul. Când coada e lungă, unii renunță.
    """
    speed = SPEED[cold]
    own = sum(map(ord, slug))  # fiecare stand are ritmul lui
    pending, log = None, []
    for crowd, now in zip(crowds, past, strict=True):
        wish = ORDERING * crowd * content.stand_popularity(slug) * (1 + 0.08 * math.sin(now["minute"] / 15 + own))
        if cold:  # la căldură se adună mai multă lume la băuturi reci și înghețată
            wish *= 1 + 0.3 * min(1.0, max(0.0, (now["temperature"] - 30) / 7))
        if pending is None:
            pending = speed * GIVE_UP * max(0.0, 1 - 1 / max(wish, 0.1))
        placed = speed * wish * max(0.0, 1 - pending / (speed * GIVE_UP))
        done = min(speed, pending + placed)
        pending += placed - done
        log.append({"placed": placed, "done": done, "pending": pending + min(wish, 1) * speed})  # plus ce se gătește acum
    return {"speed": speed, "log": log}


# ---------------------------------------------------------------- estimarea: doar din comenzi sau din plăți


def _from_orders(till: dict) -> dict:
    """Comenzile în așteptare împărțite la cât de repede sunt predate."""
    log = till["log"]

    def wait(at: int) -> float:
        rate = sum(m["done"] for m in log[at - RECENT:at]) / RECENT
        return log[at - 1]["pending"] / max(rate, till["speed"] / 4)  # la puține comenzi, ritmul nu spune nimic

    now = wait(len(log))
    growth = max(-0.5, min(0.5, (now - wait(len(log) - TREND)) / TREND))
    minutes = round(now)
    # casa ia comenzi cât de repede poate: mai e lume care încă n-a comandat
    hidden = HIDDEN if sum(m["placed"] for m in log[-TREND:]) / TREND >= 0.95 * till["speed"] else 0
    level = "crowded" if minutes >= CROWDED else "busy" if minutes >= BUSY else "ok"
    return {"level": level, "wait_minutes": minutes, "pending": round(log[-1]["pending"]), "growth": round(growth, 2), "expected": minutes + hidden}


def _from_payments(till: dict) -> dict:
    """Plățile spun cât de ocupată e casa, nu câți așteaptă: avem un nivel probabil, fără minute."""
    used = sum(m["done"] for m in till["log"][-RECENT:]) / RECENT / till["speed"]
    level = "crowded" if used >= 0.95 else "busy" if used >= 0.75 else "ok"
    return {"level": level, "wait_minutes": None, "pending": None, "growth": 0, "expected": PAYMENTS_WAIT[level]}


_UNKNOWN = {"level": "unknown", "wait_minutes": None, "pending": None, "growth": 0, "expected": UNKNOWN_WAIT}


def list_stands() -> list[dict]:
    """Toate standurile cu produse (Stand), cu ce știm despre coada de acum."""
    past = store.zones_past(HISTORY)
    density = [{z["slug"]: z["density"] for z in p["zones"]} for p in past]
    places = {p["slug"]: p for p in content.base_places()}
    sold: dict[str, list[dict]] = {}
    for p in content.list_products():
        for slug in p["stands"]:
            sold.setdefault(slug, []).append(p)
    out = []
    for slug, products in sold.items():
        place, source = places[slug], content.stand_source(slug)
        near = _near(place)
        crowds = [max(d[z] * share for z, share in near) for d in density]
        queue = _UNKNOWN
        if source != "none":
            till = _till(slug, any(p.get("cold") for p in products), crowds, past)
            queue = _from_orders(till) if source == "orders" else _from_payments(till)
        out.append({
            "slug": slug, "name": place["name"], "map_xy": place["map_xy"], "products": [p["slug"] for p in products],
            "source": source, **queue, "area": store._level(crowds[-1]),
        })
    return out


def queue_ro(stand: dict) -> str:
    """Coada în cuvinte, pentru asistent."""
    if stand["source"] == "orders":
        n = stand["pending"]
        orders = "o comandă" if n == 1 else f"{n} {'de ' if n % 100 == 0 or n % 100 >= 20 else ''}comenzi"
        return f"cam {stand['wait_minutes']} min, {orders} în așteptare"
    return {"ok": "probabil fără coadă, după plăți", "busy": "poate o coadă mică, după plăți", "crowded": "probabil coadă, după plăți",
            "unknown": "necunoscută"}[stand["level"]]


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


def _total(stand: dict, walk: int) -> int:
    """Drumul plus coada pe care o găsești la sosire."""
    return walk + max(0, round(stand["expected"] + stand["growth"] * min(walk, AHEAD)))


def recommend(product: str, near: str | None = None, minor: bool = False, stand: str | None = None, limit: int = 4) -> dict:
    """Unde să meargă omul acum pentru un produs: standurile în ordinea drum + coadă.

    `near` e locul lângă care e omul: slug din places.json sau o zonă din zones.json. Fără el contează doar coada.
    `minor`: produsele pentru adulți sunt refuzate.
    `stand`: omul a cerut standul ăsta, deci rămâne `best`, oricât ar fi coada; restul vin în `others`.
    `nearest` din rezultat e cel mai apropiat stand, dacă acolo durează clar mai mult decât la `best`.
    """
    item = find_product(product)
    if not item:
        raise NotFound(f"Nu știm un stand pentru „{product}”. Avem: {', '.join(p['name'] for p in content.list_products())}.")
    if minor and item.get("adults_only"):
        raise Invalid(f"{item['name']}: doar pentru cei de peste 18 ani.")
    start = None
    if near:
        start = next((p for p in [*content.base_places(), *store._zones()] if p["slug"] == near), None)
        if not start:
            raise NotFound(f"Nu există locul „{near}” pe hartă.")

    options = []
    for s in list_stands():
        if item["slug"] in s["products"]:
            walk = walk_minutes(start, s) if start else None
            options.append({
                "slug": s["slug"], "name": s["name"], "level": s["level"], "queue": queue_ro(s),
                "wait_minutes": s["wait_minutes"], "walk_minutes": walk, "score": _total(s, walk or 0),
            })
    options.sort(key=lambda o: o["score"])
    best = options[0]
    if stand:
        best = next((o for o in options if o["slug"] == stand), None)
        if not best:
            raise NotFound(f"La „{stand}” nu se găsește {item['name']}.")
    nearest = min(options, key=lambda o: o["walk_minutes"]) if start else None
    return {
        "product": item["slug"], "product_name": item["name"], "adults_only": bool(item.get("adults_only")), "simulated": True,
        "near": start and {"slug": start["slug"], "name": start["name"]},
        "best": best,
        "others": [o for o in options if o is not best][:limit - 1],
        "nearest": nearest if nearest and nearest["score"] - best["score"] >= WORTH else None,
    }
