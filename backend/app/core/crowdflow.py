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
from zoneinfo import ZoneInfo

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


# #315: o sugestie pornită nu dispare la următoarea citire doar pentru că oferta a scăzut puțin aglomerația
HOLD_MINUTES = 3     # rămâne cel puțin atât
HOLD_CLEAR = 0.75    # și până când zona (și prognoza ei) coboară sub atât
_held: dict[str, dict] = {}   # zona plină → {"to": zona-țintă, "since": de când}


def plan(zones: list[dict], max_percent: int, hold: dict[str, dict] | None = None,
         now: datetime | None = None) -> list[dict]:
    """Ce oferte ar trebui trimise acum, fără să trimită nimic.

    Fără `hold`, e pur (pentru teste). Cu `hold` (memoria lui `_held`), are histereză, ca avertizările (#258):
    o sugestie pornită rămâne cel puțin HOLD_MINUTES și până când zona coboară sub HOLD_CLEAR, iar zona-țintă
    rămâne aceeași cât timp e încă liberă, ca rândul din tablou să nu se schimbe sub mouse."""
    now = now or _now()
    by_slug = {z["slug"]: z for z in zones}
    out = []
    for z in sorted(zones, key=lambda z: -z.get("forecast_density", z["density"])):
        fd = max(z.get("forecast_density", 0.0), z["density"])
        held = hold.get(z["slug"]) if hold is not None else None
        if fd < CROWDED:
            if not held:
                continue
            if now - held["since"] >= timedelta(minutes=HOLD_MINUTES) and fd < HOLD_CLEAR:
                continue
        kept = by_slug.get(held["to"]) if held else None
        to = kept if kept and kept["slug"] in STANDS and kept.get("level") == "ok" else pick_target(zones, z["slug"])
        if not to:
            continue
        if hold is not None:
            hold[z["slug"]] = {"to": to["slug"], "since": held["since"] if held else now}
        out.append({"from": z, "to": to, "stand": STANDS[to["slug"]], "percent": percent_for(max(fd, CROWDED), max_percent)})
    if hold is not None:
        for slug in [k for k in hold if k not in {p["from"]["slug"] for p in out}]:
            del hold[slug]
    return out


def held_plan(zones: list[dict], max_percent: int) -> list[dict]:
    """`plan` cu memoria comună (bucla automată și tabloul organizatorului văd aceleași sugestii)."""
    with _lock:
        return plan(zones, max_percent, _held)


def tick(status: dict | None = None) -> list[dict]:
    """Un pas: trimite campaniile programate care au ajuns la ora lor, apoi citește prognoza și trimite ofertele
    automate noi. Întoarce ce a trimis automat."""
    run_due()
    if status is None:
        from app.festival import store as festival

        status = festival.organizer_status()
    gate_queues(status.get("gates") or [])
    s = discounts.settings()
    if not (s["enabled"] and s.get("crowd_enabled", True)):
        return []
    sent = []
    now = _now()
    for p in held_plan(status["zones"], s["max_percent"]):
        if max(p["from"].get("forecast_density", 0.0), p["from"]["density"]) < CROWDED:
            continue  # ținută doar pe ecran (#315): zona s-a mai golit, deci nu trimitem singuri încă o ofertă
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


def gate_queues(doors: list[dict]) -> list[str]:
    """#210: la o poartă se face coadă (sau se va face în 15 minute): cei cu bilet care n-au intrat află ce poartă
    e liberă („La Poarta de acces 1 se face coadă. Mergi la Poarta de acces 2: e liberă.”). E o anunțare de
    siguranță, nu o reducere, deci pleacă și cu ofertele oprite. Nu se repetă mai des de 10 minute pe poartă
    (discounts.notify_gate_queue). Întoarce porțile pentru care s-a trimis."""
    from app.festival import gates

    names = {g["slug"]: g["name"] for g in doors}
    sent = []
    for g in doors:
        better = g.get("better")
        if not better or better not in names:
            continue
        minutes = None if gates.queued_now(g) else gates.AHEAD
        if discounts.notify_gate_queue(g["name"], names[better], g["slug"], better, minutes):
            sent.append(g["slug"])
    return sent


def remember(code: str, user_id: int, to_zone: str, stand: str, sku: str | None = None) -> None:
    docstore.put("core.crowd_offers", code,
                 {"code": code, "user_id": user_id, "to_zone": to_zone, "stand": stand, "sku": sku})


def stand_offer(user_id: int, stand: str | None, sku: str | None = None) -> dict | None:
    """Oferta anti-aglomerație a contului, valabilă la standul ăsta (cea mai mare, dacă are mai multe).
    O ofertă pe un singur produs (#316) contează doar când se plătește produsul acela."""
    if not stand or stand not in ZONE_OF_STAND:
        return None
    codes = {o["code"] for o in docstore.find("core.crowd_offers", user_id=user_id, stand=stand)
             if not o.get("sku") or o["sku"] == sku}
    usable = [d for d in discounts.mine(user_id) if d["code"] in codes and d["usable"]]
    return max(usable, key=lambda d: d["percent"], default=None)


def apply_at_stand(user_id: int, stand: str | None, total: float, sku: str | None = None) -> tuple[float, dict | None]:
    """Prețul după reducere și oferta folosită (sau prețul întreg și None)."""
    offer = stand_offer(user_id, stand, sku)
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


# ---------------------------------------------------------------- campaniile organizatorului (manual sau programat)
#
# Organizatorul trimite o ofertă acum sau o programează (de exemplu la sfârșitul concertului principal).
# Publicul: `zone` (cei văzuți într-o zonă), `inside` (toți cei din festival care își partajează locul) sau
# `outside` (cei cu bilet care n-au intrat încă: îi chemi mai devreme sau pe altă poartă, ca să nu se adune la intrare).
# Fiecare campanie are runda ei (negativă, sub CAMPAIGN_ROUND_BASE), deci un om poate primi oferte din campanii
# diferite, dar una singură din aceeași campanie.

CAMPAIGNS = "core.crowd_campaigns"
CAMPAIGN_ROUND_BASE = -100000
AUDIENCES = ("zone", "inside", "outside")


def _zone_names() -> dict[str, str]:
    from app.festival import store as festival

    return {z["slug"]: z["name"] for z in festival.organizer_status()["zones"]}


def audience(kind: str, from_zone: str | None = None) -> list[int]:
    if kind == "zone":
        return discounts.people_in_zone(from_zone) if from_zone else []
    if kind == "inside":
        return discounts.people_in_zone(None)
    if kind == "outside":
        return discounts.not_inside_ticket_holders()
    return []


def preview(kind: str, from_zone: str | None = None) -> dict:
    return {"audience": kind, "from_zone": from_zone, "count": len(audience(kind, from_zone))}


def stand_item(to_zone: str, sku: str | None) -> dict | None:
    """Produsul din meniu pe care se dă reducerea (#316), dacă e al standului din zonă. None = tot standul."""
    from app.core import wallet
    from app.core.errors import Invalid

    if not sku:
        return None
    item = wallet._BY_SKU.get(sku)
    if not item or item["vendor"] != STANDS.get(to_zone):
        raise Invalid(f"Produsul nu se vinde la {STANDS.get(to_zone, 'standul ales')}.")
    return item


def _validate(kind: str, from_zone: str | None, to_zone: str) -> None:
    from app.core.errors import Invalid

    if kind not in AUDIENCES:
        raise Invalid("Publicul trebuie să fie `zone`, `inside` sau `outside`.")
    names = _zone_names()
    if kind == "zone" and from_zone not in names:
        raise Invalid("Alege zona din care pleacă oamenii.")
    if to_zone not in STANDS:
        raise Invalid("Zona în care trimiți oamenii trebuie să aibă un stand: " + ", ".join(STANDS) + ".")
    if kind == "zone" and from_zone == to_zone:
        raise Invalid("Zona de plecare și cea de sosire trebuie să fie diferite.")


def _send(c: dict) -> dict:
    names = _zone_names()
    to_name = f"{names.get(c['to_zone'], c['to_zone'])}, la {STANDS[c['to_zone']]}"
    if c["audience"] == "zone":
        where_from = names.get(c["from_zone"], c["from_zone"])
        title = f"E plin la {where_from}"
    elif c["audience"] == "outside":
        where_from, title = "intrare", "Intră mai devreme, ai reducere"
    else:
        where_from, title = "festival", "Ofertă de la organizatori"
    r = discounts.send_offers(audience(c["audience"], c.get("from_zone")), c["round"], c["percent"], c["minutes"],
                              title=title, where_from=where_from, to_zone=c["to_zone"], to_name=to_name,
                              stand=STANDS[c["to_zone"]], message=c.get("message"),
                              sku=c.get("sku"), item_name=c.get("item_name"))
    return {**c, "status": "sent", "sent": r["sent"], "percent": r["percent"],
            "sent_at": _now().isoformat(timespec="seconds")}


def create_campaign(by_user_id: int, kind: str, to_zone: str, percent: int, minutes: int,
                    from_zone: str | None = None, send_at: datetime | None = None, message: str | None = None,
                    sku: str | None = None) -> dict:
    """O campanie nouă: trimisă acum (fără `send_at` sau cu o oră trecută) sau programată."""
    from app.core.errors import Conflict

    _validate(kind, from_zone, to_zone)
    item = stand_item(to_zone, sku)
    s = discounts.settings()
    if not s["enabled"]:
        raise Conflict("Reducerile sunt oprite. Pornește-le din setări, apoi trimite.")
    with _lock:
        seq = (docstore.get("core.crowd", "campaign_seq") or {}).get("n", 0) + 1
        docstore.put("core.crowd", "campaign_seq", {"n": seq})
    # o oră fără fus (din <input type="datetime-local">) e ora festivalului, a României
    when = (send_at if send_at.tzinfo else send_at.replace(tzinfo=ZoneInfo("Europe/Bucharest"))).astimezone(timezone.utc) \
        if send_at else None
    c = {"id": f"c{seq}", "round": CAMPAIGN_ROUND_BASE - seq, "audience": kind, "from_zone": from_zone if kind == "zone" else None,
         "to_zone": to_zone, "stand": STANDS[to_zone], "percent": int(percent), "minutes": int(minutes),
         "sku": item["sku"] if item else None, "item_name": item["name"] if item else None,
         "message": " ".join((message or "").split())[:140] or None, "created_by": by_user_id,
         "created_at": _now().isoformat(timespec="seconds"),
         "send_at": when.isoformat(timespec="seconds") if when else None,
         "status": "scheduled", "sent": 0, "sent_at": None}
    if not when or when <= _now():
        c = _send(c)
    docstore.put(CAMPAIGNS, c["id"], c)
    return _campaign_out(c)


def cancel_campaign(cid: str) -> dict:
    from app.core.errors import Conflict, NotFound

    with _lock:
        c = docstore.get(CAMPAIGNS, cid)
        if not c:
            raise NotFound("Campania nu există.")
        if c["status"] != "scheduled":
            raise Conflict("Doar o campanie programată poate fi anulată.")
        c["status"] = "cancelled"
        docstore.put(CAMPAIGNS, cid, c)
    return _campaign_out(c)


def run_due() -> int:
    """Trimite campaniile programate a căror oră a venit. Întoarce câte a trimis."""
    now = _now()
    n = 0
    for c in docstore.find(CAMPAIGNS, status="scheduled"):
        if c["send_at"] and datetime.fromisoformat(c["send_at"]) <= now:
            with _lock:
                fresh = docstore.get(CAMPAIGNS, c["id"])
                if not fresh or fresh["status"] != "scheduled":
                    continue
                fresh["status"] = "sending"
                docstore.put(CAMPAIGNS, c["id"], fresh)
            docstore.put(CAMPAIGNS, c["id"], _send(fresh))
            n += 1
    return n


def _campaign_out(c: dict) -> dict:
    given, used = discounts.round_stats(c["round"]) if c["status"] == "sent" else (0, 0)
    return {k: v for k, v in c.items() if k != "round"} | {"used": used}


def campaigns() -> list[dict]:
    rows = docstore.find(CAMPAIGNS)
    return [_campaign_out(c) for c in sorted(rows, key=lambda c: c["created_at"], reverse=True)]


def overview() -> dict:
    """Tabloul organizatorului: zonele cu câți oameni ar primi o ofertă, sugestiile din prognoză, campaniile, încasările."""
    from app.festival import store as festival

    st = festival.organizer_status()
    s = discounts.settings()
    zones = [{"slug": z["slug"], "name": z["name"], "level": z["level"], "forecast_level": z.get("forecast_level", z["level"]),
              "density": z["density"], "audience": len(discounts.people_in_zone(z["slug"])), "stand": STANDS.get(z["slug"])}
             for z in st["zones"]]
    suggestions = [{"from_zone": p["from"]["slug"], "to_zone": p["to"]["slug"], "stand": p["stand"], "percent": p["percent"]}
                   for p in held_plan(st["zones"], s["max_percent"])]
    return {"zones": zones, "suggestions": suggestions, "campaigns": campaigns(), "revenue": revenue(),
            "outside": len(discounts.not_inside_ticket_holders()), "inside": len(discounts.people_in_zone(None)),
            "auto": s.get("crowd_enabled", True), "max_percent": s["max_percent"]}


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
