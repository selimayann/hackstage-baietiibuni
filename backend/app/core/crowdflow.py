"""#210: împrăștierea mulțimii cu reduceri la standurile din zonele libere. Owner: Ayan (scris de Denis, cu acordul echipei).

Ce face:
- `tick()` citește prognoza (festival/store.py, estimarea pe 30 de minute). Când o zonă se va umple, cei văzuți
  în ea primesc o reducere la standul dintr-o zonă liberă (discounts.crowd_offer). Reducerea crește cu cât
  zona e mai plină: 10% când se aglomerează, până la maximul pus de organizator când devine periculoasă.
- La plata cu portofelul sau cu brățara, la standul din zona liberă, reducerea se aplică singură (`apply_at_stand`).
- Organizatorul vede câți au plecat (oferte folosite) și cât au cheltuit la standuri prin oferte (`revenue`).

`tick()` rulează pe un fir din main.py, la TICK_SECONDS; nu trimite aceeași ofertă pentru o zonă mai des de REPEAT_MINUTES.
Datele care trebuie păstrate stau în docstore: `core.crowd_offers` (codul → zona și standul), `core.crowd` (încasări).
"""
from __future__ import annotations

import threading
from datetime import datetime, timedelta, timezone

from app.core import discounts, docstore

TICK_SECONDS = 15
REPEAT_MINUTES = 10
OFFER_MINUTES = 30
CROWDED, DANGER = 0.80, 0.95   # aceleași praguri ca în festival/store.py

# Standul din fiecare zonă (vendorul din wallet_menu.json). O zonă fără stand nu primește oameni prin oferte.
STANDS = {
    "faleza": "Limonăria",
    "curtea-cu-nuci": "Barul Dunelor",
    "scena-plajei": "Bucătăria de pe plajă",
    "intrarea-nord": "Standul de merch",
}
ZONE_OF_STAND = {v: k for k, v in STANDS.items()}

_lock = threading.Lock()
_last_sent: dict[str, datetime] = {}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def percent_for(forecast_density: float, max_percent: int) -> int:
    """Cât de mare e reducerea: 10% la pragul de aglomerat, crește cu 5% la fiecare 5 puncte peste, până la maxim."""
    extra = max(0.0, forecast_density - CROWDED)
    pct = 10 + 5 * int(extra / 0.05 + 1e-9)
    return max(5, min(pct, max_percent))


def pick_target(zones: list[dict], crowded_slug: str) -> dict | None:
    """Zona liberă cu stand, cea mai goală (și după estimare). None dacă nu e niciuna."""
    free = [z for z in zones if z["slug"] != crowded_slug and z["slug"] in STANDS
            and z.get("level") == "ok" and z.get("forecast_level", "ok") == "ok"]
    return min(free, key=lambda z: z.get("forecast_density", z["density"]), default=None)


def plan(zones: list[dict], max_percent: int) -> list[dict]:
    """Ce oferte ar trebui trimise acum, fără să trimită nimic (pur, pentru teste și pentru tabloul organizatorului)."""
    out = []
    for z in sorted(zones, key=lambda z: -z.get("forecast_density", z["density"])):
        fd = max(z.get("forecast_density", 0.0), z["density"])
        if fd < CROWDED:
            continue
        to = pick_target(zones, z["slug"])
        if not to:
            continue
        out.append({"from": z, "to": to, "stand": STANDS[to["slug"]], "percent": percent_for(fd, max_percent)})
    return out


def tick(status: dict | None = None) -> list[dict]:
    """Un pas: citește prognoza și trimite ofertele noi. Întoarce ce a trimis."""
    if status is None:
        from app.festival import store as festival

        status = festival.organizer_status()
    s = discounts.settings()
    if not (s["enabled"] and s.get("crowd_enabled", True)):
        return []
    sent = []
    now = _now()
    for p in plan(status["zones"], s["max_percent"]):
        key = p["from"]["slug"]
        with _lock:
            if key in _last_sent and now - _last_sent[key] < timedelta(minutes=REPEAT_MINUTES):
                continue
            _last_sent[key] = now
        r = discounts.crowd_offer(
            p["from"]["slug"], p["to"]["slug"], p["percent"], OFFER_MINUTES,
            from_name=p["from"]["name"], to_name=f"{p['to']['name']}, la {p['stand']}",
            stand=p["stand"])
        sent.append({**r, "from": key, "to": p["to"]["slug"], "stand": p["stand"]})
    return sent


def remember(code: str, user_id: int, to_zone: str, stand: str) -> None:
    docstore.put("core.crowd_offers", code, {"code": code, "user_id": user_id, "to_zone": to_zone, "stand": stand})


def stand_offer(user_id: int, stand: str | None) -> dict | None:
    """Oferta anti-aglomerație a contului, valabilă la standul ăsta (cea mai mare, dacă are mai multe)."""
    if not stand or stand not in ZONE_OF_STAND:
        return None
    codes = {o["code"] for o in docstore.find("core.crowd_offers", user_id=user_id, stand=stand)}
    usable = [d for d in discounts.mine(user_id) if d["code"] in codes and d["usable"]]
    return max(usable, key=lambda d: d["percent"], default=None)


def apply_at_stand(user_id: int, stand: str | None, total: float) -> tuple[float, dict | None]:
    """Prețul după reducere și oferta folosită (sau prețul întreg și None)."""
    offer = stand_offer(user_id, stand)
    if not offer:
        return total, None
    return round(total * (100 - offer["percent"]) / 100, 2), offer


def record_sale(offer: dict, stand: str, paid: float) -> None:
    """Oferta a fost folosită: o marchează și adună încasarea pentru organizator."""
    discounts.claim(offer["code"], _owner(offer["code"]), f"STAND {stand}"[:32])
    with _lock:
        row = docstore.get("core.crowd", "revenue") or {"total": 0.0, "sales": 0}
        row = {"total": round(row["total"] + paid, 2), "sales": row["sales"] + 1}
        docstore.put("core.crowd", "revenue", row)


def _owner(code: str) -> int | None:
    o = docstore.get("core.crowd_offers", code)
    return o["user_id"] if o else None


def revenue() -> dict:
    return docstore.get("core.crowd", "revenue") or {"total": 0.0, "sales": 0}


# ---------------------------------------------------------------- firul din main.py

_thread: threading.Thread | None = None
_stop = threading.Event()


def start() -> None:
    """Pornește verificarea periodică (o singură dată pe proces)."""
    global _thread
    if _thread and _thread.is_alive():
        return

    def run() -> None:
        while not _stop.wait(TICK_SECONDS):
            try:
                tick()
            except Exception:  # noqa: BLE001 — un pas ratat nu oprește firul
                pass

    _thread = threading.Thread(target=run, name="crowdflow", daemon=True)
    _thread.start()
