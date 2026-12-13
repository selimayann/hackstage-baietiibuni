"""Owner: Ayan. Funcțiile interne folosite de routere și de tool-urile asistentului (Petru).

Semnăturile din docs/API_CONTRACT.md (list_events, get_event, get_product, create_cart, add_item, get_cart)
nu se schimbă. Erorile sunt app.core.errors.* (Invalid moștenește ValueError).
"""
from __future__ import annotations

import functools
import hashlib
import hmac
import os
import secrets
import unicodedata
import uuid
from datetime import date, datetime, time, timedelta, timezone

from app.core import bus, discounts, presale, pricing
from app.core.errors import Conflict, Forbidden, Invalid, NotFound
from app.core.store import store

HOLD_MINUTES = 10
EXTEND_MINUTES = 5
MAX_QTY_PER_LINE = 20
DEFAULT_SLOT_MINUTES = 120
PERSONALIZE_DEADLINE = timedelta(hours=24)
TICKET_KINDS = {"ticket", "pass", "package"}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime) -> str:
    return d.isoformat(timespec="seconds")


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def _persist(fn):
    """Salvează starea după fiecare operație care modifică coșuri, comenzi sau bilete."""

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        with store.lock:
            result = fn(*args, **kwargs)
            store.save()
            return result

    return wrapper


# ---------------------------------------------------------------- catalog


def _event_days(e: dict) -> list[date]:
    """Zilele în care se desfășoară evenimentul (o noapte care trece de miezul nopții ține de ziua în care începe)."""
    first = e["_start"].date()
    last = (e["_end"] - timedelta(hours=8)).date()
    if last < first:
        last = first
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def _product_out(p: dict) -> dict:
    return pricing.product_view(p, store.fee_policy, store.stock[p["sku"]])


def _summary(e: dict) -> dict:
    prods = [_product_out(p) for p in e["products"]]
    available = [p["price_total"] for p in prods if not p["sold_out"]] or [p["price_total"] for p in prods] or [0]
    return {
        "slug": e["slug"],
        "title": e["title"],
        "short_description": e.get("short_description", ""),
        "starts_at": e["starts_at"],
        "ends_at": e["ends_at"],
        "location_slug": e["location_slug"],
        "location_name": e["location_name"],
        "poster_url": e.get("poster_url"),
        "tags": e.get("tags", []),
        "min_price": min(available),
        "is_featured": bool(e.get("is_featured")),
        "planet": e.get("planet") or "valuri",
    }


def _parse_day(value: str | None, field: str) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(str(value).strip())
    except ValueError:
        raise Invalid(f"Data „{value}” ({field}) nu e validă. Folosește formatul AAAA-LL-ZZ, de exemplu 2027-07-14.") from None


def list_events(q=None, date_from=None, date_to=None, location=None, tag=None, planet=None) -> list[dict]:
    out = []
    nq = _norm(q.strip()) if q and q.strip() else None
    d_from, d_to = _parse_day(date_from, "from"), _parse_day(date_to, "to")
    for e in store.events.values():
        days = _event_days(e)
        if d_from and days[-1] < d_from:
            continue
        if d_to and days[0] > d_to:
            continue
        if location and e["location_slug"] != location:
            continue
        if planet and (e.get("planet") or "valuri") != planet:
            continue
        if tag and _norm(tag) not in [_norm(t) for t in e.get("tags", [])]:
            continue
        if nq:
            hay = " ".join(
                [e["title"], e.get("short_description", ""), e["location_name"], *e.get("tags", [])]
                + [store.artists[a]["name"] for a in e["artists"]]
            )
            if nq not in _norm(hay):
                continue
        out.append(_summary(e))
    return sorted(out, key=lambda s: s["starts_at"])


def get_event(slug: str) -> dict | None:
    e = store.events.get(slug)
    if not e:
        return None
    d = _summary(e)
    d.update(
        description=e.get("description", ""),
        rules=e.get("rules", []),
        age_policy=e.get("age_policy"),
        artists=[store.artists[a] for a in e["artists"]],
        happenings=e.get("happenings", []),
        products=[_product_out(p) for p in e["products"]],
        faq_category=e.get("faq_category"),
    )
    return d


def get_product(sku: str) -> dict | None:
    p = store.products.get(sku)
    return _product_out(p) if p else None


def get_artist(slug: str) -> dict | None:
    a = store.artists.get(slug)
    if not a:
        return None
    events = [_summary(e) for e in store.events.values() if slug in e["artists"]]
    return {**a, "events": sorted(events, key=lambda s: s["starts_at"])}


def search(q: str) -> dict:
    nq = _norm(q.strip())
    artists = [a for a in store.artists.values() if nq and (nq in _norm(a["name"]) or any(nq in _norm(g) for g in a["genres"]))]
    places: list[dict] = []
    try:  # locurile sunt ale lui Onete; până le livrează, căutarea merge fără ele
        from app.content import store as content

        places = [p for p in content.list_places() if nq and nq in _norm(p.get("name", ""))]
    except (NotImplementedError, ImportError, AttributeError):
        pass
    return {"events": list_events(q=q) if nq else [], "artists": artists, "places": places[:10]}


# ---------------------------------------------------------------- coș


def _validate_selection(p: dict, selection: dict | None) -> dict | None:
    need = p.get("needs_selection")
    if not need:
        return None
    if need == "bus":  # autobuze (#276): cursa, stația de urcare, felul locului și locul
        return bus.validate_selection(p, selection)
    sel = {k: str(v).strip() for k, v in (selection or {}).items()}
    try:
        if need == "day":
            day = date.fromisoformat(sel.get("day", ""))
            e = store.events.get(p.get("event_slug") or "")
            if e and day not in _event_days(e):
                zile = ", ".join(d.strftime("%d.%m") for d in _event_days(e))
                raise Invalid(f"Alege una dintre zilele evenimentului: {zile}.")
            return {"day": day.isoformat()}
        if need == "range":
            d1, d2 = date.fromisoformat(sel.get("from", "")), date.fromisoformat(sel.get("to", ""))
            n = (d2 - d1).days
            if n < 1 or n > 14:
                raise Invalid("Intervalul trebuie să aibă între 1 și 14 nopți.")
            out = {"from": d1.isoformat(), "to": d2.isoformat()}
            if sel.get("guests"):
                out["guests"] = str(int(sel["guests"]))
            return out
        if need == "slot":
            d = date.fromisoformat(sel.get("date", ""))
            t = time.fromisoformat(sel.get("time", ""))
            return {"date": d.isoformat(), "time": t.strftime("%H:%M")}
    except ValueError as exc:
        if isinstance(exc, Invalid):
            raise
        raise Invalid({
            "day": "Alege ziua (format AAAA-LL-ZZ).",
            "range": "Alege data de sosire și de plecare (format AAAA-LL-ZZ).",
            "slot": "Alege data și ora (AAAA-LL-ZZ și HH:MM).",
        }[need]) from None
    return None


def _cart_or_404(cart_id: str) -> dict:
    c = store.carts.get(cart_id)
    if not c:
        raise NotFound("Coșul nu există sau a expirat. Adaugă din nou produsele.")
    _expire_if_needed(c)
    return c


def _expire_if_needed(c: dict) -> None:
    if c["items"] and c["hold_expires_at"] and _now() >= c["hold_expires_at"]:
        c["items"] = []
        c["coupon"] = None
        c["hold_expires_at"] = None
        c["extended"] = False
        c["notices"].append("Rezervarea a expirat și produsele au fost scoase din coș. Le poți adăuga din nou.")


def _intervals(p: dict, sel: dict | None) -> list[tuple[datetime, datetime]]:
    """Intervalele orare ocupate de un produs, pentru verificarea conflictelor de program."""
    e = store.events.get(p.get("event_slug") or "")
    if e:
        start_t, dur = e["_start"].timetz(), e["_end"] - e["_start"]
        days = _event_days(e)
        if sel and sel.get("day"):
            days = [date.fromisoformat(sel["day"])]
        if len(_event_days(e)) > 1:  # festival pe mai multe zile: fereastra zilnică
            end_t = e["_end"].timetz()
            res = []
            for d in days:
                s = datetime.combine(d, start_t)
                en = datetime.combine(d, end_t)
                if en <= s:
                    en += timedelta(days=1)
                res.append((s, en))
            return res
        return [(e["_start"], e["_start"] + dur)]
    if sel and sel.get("date") and sel.get("time"):
        tz = timezone(timedelta(hours=3))
        s = datetime.combine(date.fromisoformat(sel["date"]), time.fromisoformat(sel["time"]), tz)
        return [(s, s + timedelta(minutes=int(p.get("duration_minutes") or DEFAULT_SLOT_MINUTES)))]
    return []


def _conflicts(items: list[dict]) -> list[str]:
    warns: list[str] = []
    spans = []
    for it in items:
        p = store.products[it["sku"]]
        for iv in _intervals(p, it.get("selection")):
            spans.append((it, p, iv))
    for i in range(len(spans)):
        for j in range(i + 1, len(spans)):
            (a, pa, (s1, e1)), (b, pb, (s2, e2)) = spans[i], spans[j]
            if a["uid"] == b["uid"]:
                continue
            if pa.get("event_slug") and pa.get("event_slug") == pb.get("event_slug"):
                continue
            if s1 < e2 and s2 < e1:
                na, nb = _label(pa), _label(pb)
                msg = f"Atenție: „{na}” ({_hm(s1)}–{_hm(e1)}) se suprapune cu „{nb}” ({_hm(s2)}–{_hm(e2)})."
                if msg not in warns:
                    warns.append(msg)
    return warns


def _hm(d: datetime) -> str:
    return d.strftime("%d.%m %H:%M")


def _label(p: dict) -> str:
    e = store.events.get(p.get("event_slug") or "")
    return f"{e['title']}: {p['name']}" if e else p["name"]


def _check_presale(cart: dict, user_id: int | None, extra: dict | None = None) -> None:
    """Evenimentele din coș care sunt în presale: are contul acces și încape în limita pe cont? (presale.py)
    `extra` = ce se adaugă acum, pe eveniment. La adăugare verificăm doar evenimentul atins."""
    per_event: dict[str, int] = {}
    for it in cart["items"]:
        slug = store.products[it["sku"]].get("event_slug")
        if slug:
            per_event[slug] = per_event.get(slug, 0) + it["qty"]
    touched = [s for s in (extra or {}) if s] if extra is not None else list(per_event)
    for slug in touched:
        event = store.events.get(slug)
        if event and event.get("presale"):
            presale.check(event, user_id, per_event.get(slug, 0) + (extra or {}).get(slug, 0))


def _line(it: dict) -> dict:
    p = store.products[it["sku"]]
    base, fees = pricing.unit_price(p, store.fee_policy, it.get("selection"))
    e = store.events.get(p.get("event_slug") or "")
    return {
        "uid": it["uid"],
        "sku": p["sku"],
        "name": p["name"],
        "kind": p["kind"],
        "qty": it["qty"],
        "selection": it.get("selection"),
        "unit_base": base,
        "unit_fees": fees,
        "line_total": pricing.r2((base + sum(f["amount"] for f in fees)) * it["qty"]),
        "event_slug": e["slug"] if e else None,
        "event_title": e["title"] if e else None,
        "for_user_id": it.get("for_user_id"),
        "for_name": it.get("for_name"),
    }


def _cart_view(c: dict) -> dict:
    lines = [_line(it) for it in c["items"]]
    warnings = list(c["notices"])
    c["notices"].clear()
    qty = sum(it["qty"] for it in c["items"])
    if c["coupon"]:
        try:
            if discounts.is_personal(c["coupon"]):  # coșul e anonim: al cui e codul se verifică la aplicare și la plată
                discounts.check(c["coupon"], None, owner_required=False)
            else:
                pricing.check_coupon(c["coupon"], qty)
        except Invalid as exc:
            warnings.append(f"Codul {c['coupon']} a fost scos: {exc.message}")
            c["coupon"] = None
    tot = pricing.totals(lines, c["coupon"])
    # #219: asigurarea acoperă doar biletele la evenimente și nu e bifată din start
    amount = pricing.insurance_amount(sum(l["line_total"] for l in lines if _insurable(l["sku"])), tot)
    insurance = {"available": amount > 0, "percent": pricing.INSURANCE_PERCENT, "amount": amount,
                 "selected": amount > 0 and bool(c.get("insured"))}
    if insurance["selected"]:
        tot = pricing.with_insurance(tot, amount)
    warnings += _conflicts(c["items"])
    products = [store.products[it["sku"]] for it in c["items"]]
    return {
        "id": c["id"],
        "items": lines,
        "coupon": c["coupon"],
        "totals": tot,
        "hold_expires_at": _iso(c["hold_expires_at"]) if c["hold_expires_at"] else None,
        "can_extend": bool(c["hold_expires_at"]) and not c["extended"],
        "warnings": warnings,
        "installment_options": pricing.installment_options(products, tot),
        "insurance": insurance,
    }


def _insurable(sku: str) -> bool:
    p = store.products[sku]
    return p["kind"] in TICKET_KINDS and bool(p.get("event_slug"))


@_persist
def set_insurance(cart_id: str, selected: bool) -> dict:
    """#219: pune sau scoate asigurarea biletelor din coș."""
    with store.lock:
        c = _cart_or_404(cart_id)
        if selected and not any(_insurable(it["sku"]) for it in c["items"]):
            raise Invalid("Asigurarea e doar pentru biletele la evenimente.")
        c["insured"] = selected
        return _cart_view(c)


@_persist
def create_cart(user_id: int | None = None) -> dict:
    with store.lock:
        cid = uuid.uuid4().hex[:16]
        store.carts[cid] = {"id": cid, "items": [], "coupon": None, "hold_expires_at": None, "extended": False,
                            "notices": [], "user_id": user_id}
        return _cart_view(store.carts[cid])


def cart_access(cart_id: str, user_id: int | None) -> None:
    """Granița HTTP a coșului: un coș folosit de un cont răspunde doar acelui cont.

    Coșul unui vizitator merge pe id, ca până acum. La prima acțiune făcută cu un cont, coșul devine al lui;
    de atunci, alt cont sau un vizitator primește 404, ca la un coș care nu există. Un coș care chiar nu
    există trece mai departe: ruta dă ea răspunsul potrivit."""
    with store.lock:
        c = store.carts.get(cart_id)
        if not c:
            return
        owner = c.get("user_id")
        if owner is None:
            if user_id is not None:
                c["user_id"] = user_id
        elif owner != user_id:
            raise NotFound("Coșul nu există sau a expirat. Adaugă din nou produsele.")


@_persist
def get_cart(cart_id: str) -> dict | None:
    with store.lock:
        c = store.carts.get(cart_id)
        if not c:
            return None
        _expire_if_needed(c)
        return _cart_view(c)


def _check_stock(c: dict, sku: str, extra: int, exclude_uid: str | None = None) -> None:
    in_cart = sum(it["qty"] for it in c["items"] if it["sku"] == sku and it["uid"] != exclude_uid)
    left = store.stock[sku]
    if in_cart + extra > left:
        name = store.products[sku]["name"]
        if left <= 0:
            raise Conflict(f"„{name}” s-a epuizat.")
        raise Conflict(f"Mai sunt disponibile doar {left} bucăți din „{name}”.")


def _by_slot(p: dict) -> bool:
    """Camping, mese și padel: locurile se numără pe fiecare noapte sau oră, nu din stocul global."""
    return p.get("needs_selection") in ("slot", "range")


def _check_room(c: dict, sku: str, extra: int, sel: dict | None, exclude_uid: str | None = None) -> None:
    """Ridică Conflict dacă `extra` unități în plus nu mai încap: pe cursă (autobuze), pe noapte sau slot
    (camping, mese, padel) ori în stocul global (restul)."""
    p = store.products[sku]
    if bus.is_bus(p):
        bus.check(c, sku, extra, sel or {}, exclude_uid)
    elif _by_slot(p):
        _check_slots(c, sku, extra, sel, exclude_uid)
    else:
        _check_stock(c, sku, extra, exclude_uid)


def _check_slots(c: dict, sku: str, extra: int, sel: dict | None, exclude_uid: str | None = None) -> None:
    """Ridică Conflict dacă `extra` unități în plus depășesc locurile libere dintr-o noapte sau dintr-un slot.

    Capacitatea o calculează Onete (content.store.check_availability), din comenzile plătite și coșurile active.
    Coșul ăsta e scos temporar din coșurile active, ca să-i numărăm aici liniile o singură dată.
    """
    from app.content import store as content  # import local: content.store importă și el din core

    p, sel = store.products[sku], sel or {}
    if p["needs_selection"] == "range":
        d1, d2 = date.fromisoformat(sel["from"]), date.fromisoformat(sel["to"])
        units = [((d1 + timedelta(days=i)).isoformat(), None) for i in range((d2 - d1).days)]
    else:
        units = [(sel["date"], sel["time"])]

    def covers(s: dict | None, day: str, hour: str | None) -> bool:
        s = s or {}
        if hour is None:
            return s.get("from", "") <= day < s.get("to", "")
        return s.get("date") == day and s.get("time") == hour

    hold, c["hold_expires_at"] = c.get("hold_expires_at"), None
    try:
        for day, hour in units:
            one = {"date": day, "time": hour} if hour else {
                "from": day, "to": (date.fromisoformat(day) + timedelta(days=1)).isoformat()}
            mine = sum(
                it["qty"] for it in c["items"]
                if it["sku"] == sku and it["uid"] != exclude_uid and covers(it.get("selection"), day, hour)
            )
            try:
                content.check_availability(sku, mine + extra, one)
            except Conflict:
                left = next(q for q in range(mine + extra - 1, -1, -1) if _fits(content, sku, q, one))
                when = date.fromisoformat(day).strftime("%d.%m") + (f" la {hour}" if hour else "")
                msg = (f"Ai deja în coș toate locurile libere pe {when} pentru „{p['name']}”." if 0 < left <= mine
                       else f"Nu mai sunt locuri libere pe {when} pentru „{p['name']}”." if left == 0
                       else f"Mai e doar un loc liber pe {when} pentru „{p['name']}”." if left == 1
                       else f"Mai sunt doar {left} locuri libere pe {when} pentru „{p['name']}”.")
                if 0 < mine < left:
                    msg += f" Ai deja {mine} în coș."
                raise Conflict(msg) from None
    finally:
        c["hold_expires_at"] = hold


def _fits(content, sku: str, qty: int, one: dict) -> bool:
    try:
        content.check_availability(sku, qty, one)
        return True
    except Conflict:
        return False


def _child_for(user_id: int | None, child_id: int) -> dict:
    """Copilul pentru care părintele cumpără (`for_user_id` din coș). Ridică Forbidden dacă nu e legat de cont."""
    from app.core import auth, family  # import local: family importă și el modulul ăsta

    if user_id is None:
        raise Forbidden("Intră în cont ca să cumperi pentru copilul tău.")
    child = auth.get_user(child_id) if family.is_parent_of(user_id, child_id) else None
    if not child:
        raise Forbidden("Poți cumpăra pentru altcineva doar pentru copiii legați de contul tău, din pagina Familie.")
    return child


@_persist
def add_item(cart_id: str, sku: str, qty: int, selection: dict | None = None, user_id: int | None = None,
             for_user_id: int | None = None) -> dict:
    """`for_user_id`: copilul legat de cont pentru care e linia. La plată, biletele ei trec la el (family.give_ticket)."""
    with store.lock:
        c = _cart_or_404(cart_id)
        p = store.products.get(sku)
        if not p:
            raise NotFound("Produsul nu există.")
        if qty < 1 or qty > MAX_QTY_PER_LINE:
            raise Invalid(f"Cantitatea trebuie să fie între 1 și {MAX_QTY_PER_LINE}.")
        child = _child_for(user_id, for_user_id) if for_user_id is not None else None
        sel = _validate_selection(p, selection)
        _check_presale(c, user_id, extra={p.get("event_slug"): qty})
        _check_room(c, sku, qty, sel)
        same = next((it for it in c["items"] if it["sku"] == sku and it.get("selection") == sel
                     and it.get("for_user_id") == for_user_id), None)
        if same:
            if same["qty"] + qty > MAX_QTY_PER_LINE:
                raise Invalid(f"Poți avea cel mult {MAX_QTY_PER_LINE} bucăți din același produs.")
            same["qty"] += qty
        else:
            item = {"uid": uuid.uuid4().hex[:10], "sku": sku, "qty": qty, "selection": sel}
            if child:
                item.update(for_user_id=child["id"], for_name=child["first_name"])
            c["items"].append(item)
        if not c["hold_expires_at"]:
            c["hold_expires_at"] = _now() + timedelta(minutes=HOLD_MINUTES)
        return _cart_view(c)


@_persist
def update_item(cart_id: str, uid: str, qty: int, user_id: int | None = None) -> dict:
    with store.lock:
        c = _cart_or_404(cart_id)
        it = next((i for i in c["items"] if i["uid"] == uid), None)
        if not it:
            raise NotFound("Produsul nu mai e în coș.")
        if qty == 0:
            return remove_item(cart_id, uid)
        if qty > it["qty"]:  # scăderea cantității e mereu permisă
            _check_presale(c, user_id, extra={store.products[it["sku"]].get("event_slug"): qty - it["qty"]})
        _check_room(c, it["sku"], qty, it.get("selection"), exclude_uid=uid)
        it["qty"] = qty
        return _cart_view(c)


@_persist
def remove_item(cart_id: str, uid: str) -> dict:
    with store.lock:
        c = _cart_or_404(cart_id)
        c["items"] = [i for i in c["items"] if i["uid"] != uid]
        if not c["items"]:
            c["hold_expires_at"], c["extended"], c["coupon"] = None, False, None
        return _cart_view(c)


@_persist
def apply_coupon(cart_id: str, code: str, user_id: int | None = None) -> dict:
    with store.lock:
        c = _cart_or_404(cart_id)
        if not c["items"]:
            raise Invalid("Adaugă întâi ceva în coș.")
        if discounts.is_personal(code):  # reducerea de la Helios: doar contul care a primit-o
            c["coupon"] = discounts.check(code, user_id)
        else:
            c["coupon"] = pricing.check_coupon(code, sum(i["qty"] for i in c["items"]))
        return _cart_view(c)


@_persist
def remove_coupon(cart_id: str) -> dict:
    with store.lock:
        c = _cart_or_404(cart_id)
        c["coupon"] = None
        return _cart_view(c)


@_persist
def extend_hold(cart_id: str) -> dict:
    with store.lock:
        c = _cart_or_404(cart_id)
        if not c["hold_expires_at"]:
            raise Invalid("Coșul e gol, nu e nimic de prelungit.")
        if c["extended"]:
            raise Conflict("Rezervarea a fost deja prelungită o dată.")
        c["hold_expires_at"] += timedelta(minutes=EXTEND_MINUTES)
        c["extended"] = True
        return _cart_view(c)


# ---------------------------------------------------------------- checkout simulat și bilete


def _secret() -> bytes:
    return os.environ.get("TICKET_SECRET", "dev-secret-schimba-ma").encode()


def _qr(code: str) -> str:
    sig = hmac.new(_secret(), code.encode(), hashlib.sha256).hexdigest()[:16]
    return f"VALURI1.{code}.{sig}"


def verify_qr(payload: str) -> bool:
    try:
        prefix, code, sig = payload.split(".")
    except ValueError:
        return False
    return prefix == "VALURI1" and hmac.compare_digest(_qr(code), payload)


def _valid_on(p: dict, sel: dict | None) -> str | None:
    if sel:
        if sel.get("day"):
            return sel["day"]
        if sel.get("date"):
            return f"{sel['date']} {sel.get('time', '')}".strip()
        if sel.get("from"):
            return f"{sel['from']} – {sel['to']}"
    e = store.events.get(p.get("event_slug") or "")
    if e:
        days = _event_days(e)
        return days[0].isoformat() if len(days) == 1 else f"{days[0].isoformat()} – {days[-1].isoformat()}"
    return None


def _ticket_view(t: dict, manage: bool = True) -> dict:
    """`manage` spune dacă cel care cere e cumpărătorul (are tokenul comenzii sau e contul care deține comanda)."""
    p = store.products[t["sku"]]
    e = store.events.get(p.get("event_slug") or "")
    can_personalize = (
        p["kind"] in TICKET_KINDS
        and t["status"] == "valid"
        and (not e or _now() < e["_start"] - PERSONALIZE_DEADLINE)
    )
    return {
        "code": t["code"],
        "sku": t["sku"],
        "product_name": p["name"],
        "event_slug": e["slug"] if e else None,
        "event_title": e["title"] if e else None,
        "valid_on": t["valid_on"],
        "holder_name": t["holder_name"],
        "status": t["status"],
        "qr_payload": _qr(t["code"]),
        "can_personalize": can_personalize and manage,
        "can_manage": manage,
        "checked_in_at": t["checked_in_at"],
        "assigned_to": t.get("assigned_to"),
        "device_bound": _device_bound(t["code"]),
        "run_id": t.get("run_id"),
        "seat": t.get("seat"),
        "insured": _insured(t),
        "refundable": manage and _insured(t) and t["status"] == "valid" and _now() < _refund_deadline(t),
        "upgrade": _upgrade(t) if manage else None,
    }


# ---------------------------------------------------------------- #219: asigurarea și upgrade-ul


def _insured(t: dict) -> bool:
    return bool((store.orders.get(t["order"]) or {}).get("insured")) and _insurable(t["sku"])


def _refund_deadline(t: dict) -> datetime:
    """Până începe evenimentul; la biletul de o zi, până începe ziua lui."""
    start = store.events[store.products[t["sku"]]["event_slug"]]["_start"]
    try:
        day = date.fromisoformat(t["valid_on"] or "")
    except ValueError:
        return start
    return max(start, datetime(day.year, day.month, day.day, tzinfo=start.tzinfo))


def _upgrade(t: dict) -> dict | None:
    """Categoria superioară de la același eveniment: VIP dacă există și mai sunt locuri, altfel următoarea ca preț.
    Doar între bilete de același fel, fără alegerea zilei. Diferența e față de prețul plătit la cumpărare, fără cupon."""
    p = store.products[t["sku"]]
    e = store.events.get(p.get("event_slug") or "")
    if t["status"] != "valid" or not e or _now() >= e["_start"] or not _insurable(t["sku"]) or p.get("needs_selection"):
        return None
    now_paid = ticket_purchase(t["code"])["face_value"]
    options = []
    for x in e["products"]:
        if x["sku"] == t["sku"] or x["kind"] != p["kind"] or x.get("needs_selection") or store.stock[x["sku"]] <= 0:
            continue
        base, fees = pricing.unit_price(x, store.fee_policy)
        list_base, list_fees = pricing.unit_price(p, store.fee_policy)
        total = pricing.r2(base + sum(f["amount"] for f in fees))
        if total > now_paid and total > list_base + sum(f["amount"] for f in list_fees):
            options.append((total, x))
    if not options:
        return None
    total, best = min((o for o in options if "VIP" in o[1]["name"].upper()), default=None, key=lambda o: o[0]) \
        or min(options, key=lambda o: o[0])
    return {"to_sku": best["sku"], "to_name": best["name"], "price_diff": pricing.r2(total - now_paid)}


def _not_listed(code: str) -> None:
    from app.core import docstore

    if any(l["ticket_code"] == code for l in docstore.find("core.resale", status="active")):
        raise Conflict("Biletul e pus la revânzare. Scoate-l întâi de acolo.")


@_persist
def upgrade_ticket(code: str, to_sku: str) -> dict:
    """Trece biletul la categoria superioară. Diferența e plătită SIMULAT, ca la checkout. Codul rămâne același.
    `to_sku` e oferta văzută de om: dacă între timp s-a schimbat (stoc epuizat), nu plătește altceva."""
    with store.lock:
        t = store.tickets.get(code.upper())
        if not t:
            raise NotFound("Biletul nu există.")
        _not_listed(t["code"])
        offer = _upgrade(t)
        if not offer or offer["to_sku"] != to_sku:
            raise Conflict("Oferta de upgrade s-a schimbat. Reîncarcă biletul.")
        order = store.orders[t["order"]]
        done = dict(order.get("upgrades") or {})
        before = done.get(t["code"], {}).get("paid", 0.0)
        done[t["code"]] = {"to_sku": to_sku, "paid": pricing.r2(before + offer["price_diff"]), "at": _iso(_now())}
        order["upgrades"] = done
        store.stock[t["sku"]] += 1
        store.stock[to_sku] -= 1
        t["sku"] = to_sku
        return _ticket_view(t)


def _collected(order: dict, base: float) -> float:
    """Cât s-a încasat deja din prețul `base` al unui bilet. La plata în rate, doar ratele scadente până azi; partea
    biletului din ratele care urmează se scoate din grafic, deci omul nu mai plătește pe un bilet anulat."""
    inst = order.get("installments")
    if not inst:
        return pricing.r2(base)
    today = _now().date().isoformat()
    later = [r for r in inst["schedule"] if r["due_date"] > today]
    collected = pricing.r2(base * (1 - len(later) / len(inst["schedule"])))
    cut = pricing.r2(base - collected)
    order["installments"] = {**inst, "schedule": [
        {**r, "amount": max(0.0, pricing.r2(r["amount"] - cut / len(later)))} if r["due_date"] > today else r
        for r in inst["schedule"]]}
    return collected


@_persist
def _cancel_insured(code: str) -> tuple[int, float, dict, str, float]:
    with store.lock:
        t = store.tickets.get(code.upper())
        if not t:
            raise NotFound("Biletul nu există.")
        if not _insured(t):
            raise Conflict("Biletul nu are asigurare.")
        if t["status"] != "valid" or _now() >= _refund_deadline(t):
            raise Conflict("Banii se pot cere înapoi doar pentru un bilet nefolosit, înainte de eveniment.")
        _not_listed(t["code"])
        info = ticket_purchase(t["code"])
        if not info["owner_id"]:
            raise Conflict("Banii ajung în portofelul WAVEZ: intră în cont și leagă comanda de el, apoi încearcă din nou.")
        order, base = store.orders[t["order"]], info["paid"] - info["upgrade_paid"]
        amount = pricing.r2(_collected(order, base) + info["upgrade_paid"])  # diferența de upgrade se plătește pe loc
        refunded = pricing.r2(order.get("refunded", 0.0) + base)
        order["refunded"] = refunded
        tot = order["totals"]
        goods = tot["grand_total"] - tot.get("installment_fee", 0) - sum(
            f["amount"] for f in tot["fees"] if f["type"] == "insurance")
        kept = max(0.0, 1 - refunded / goods) if goods > 0 else 0.0
        t["status"], t["assigned_to"] = "cancelled", None
        store.stock[t["sku"]] += 1
        return info["owner_id"], amount, _ticket_view(t), order["number"], kept


def refund_insured(code: str) -> dict:
    """Asigurarea: biletul se anulează, iar cât s-a încasat pe el (fără asigurare) intră în portofelul cumpărătorului.
    Punctele primite pentru bilet se iau înapoi."""
    from app.core import points, wallet

    owner, amount, view, number, kept = _cancel_insured(code)
    points.take_back_order(owner, number, kept)
    wallet.credit(owner, amount, f"Bani înapoi pe asigurare: {view['event_title']}, {view['product_name']}")
    return view


def _device_bound(code: str) -> bool:
    from app.core import ticketkeys

    try:
        return ticketkeys.is_bound(code)
    except Exception:  # noqa: BLE001 — biletul se arată și dacă docstore nu răspunde
        return False


def checkout(
    cart_id: str, contact: dict, accept_terms: bool, payment_method: str,
    installments_count: int | None = None, user_id: int | None = None,
) -> dict:
    """Plată SIMULATĂ: nu se contactează niciun procesator, comanda e marcată direct ca plătită.

    Liniile cumpărate pentru un copil (`for_user_id`) trec apoi la el, cu family.give_ticket: le vede cu QR-ul
    lui, e anunțat, iar cumpărătorul rămâne părintele."""
    order = _checkout(cart_id, contact, accept_terms, payment_method, installments_count, user_id)
    return _give_to_children(order, user_id)


def _give_to_children(order: dict, user_id: int | None) -> dict:
    from app.core import auth, family
    from app.core.errors import CoreError

    codes, wanted = iter(order["ticket_codes"]), []
    for line in order["items"]:  # biletele sunt create în ordinea liniilor din comandă
        mine = [next(codes) for _ in range(line["qty"])]
        if line.get("for_user_id"):
            wanted += [(code, line["for_user_id"]) for code in mine]
    parent = auth.get_user(user_id) if wanted and user_id is not None else None
    if not parent:
        return order
    for code, child_id in wanted:
        try:
            family.give_ticket(parent, code, child_id)
        except CoreError:  # plata s-a făcut deja: biletul rămâne la părinte, care îl poate da din pagina Familie
            pass
    return get_order(order["number"])


@_persist
def _checkout(
    cart_id: str, contact: dict, accept_terms: bool, payment_method: str,
    installments_count: int | None = None, user_id: int | None = None,
) -> dict:
    with store.lock:
        c = _cart_or_404(cart_id)
        if not c["items"]:
            raise Invalid("Coșul e gol.")
        if not accept_terms:
            raise Invalid("Trebuie să accepți termenii și condițiile.")
        _check_presale(c, user_id)  # coșul e anonim: verificăm din nou cu contul care plătește
        for it in c["items"]:  # copilul pentru care e o linie trebuie să fie încă legat de contul care plătește
            if it.get("for_user_id") is not None:
                _child_for(user_id, it["for_user_id"])
        view = _cart_view(c)
        tot = dict(view["totals"])
        inst = None
        if payment_method == "mock_installments":
            opt = next((o for o in view["installment_options"] if o["count"] == installments_count), None)
            if not opt:
                if not view["installment_options"]:
                    raise Invalid("Plata în rate nu e disponibilă pentru produsele din coș.")
                counts = ", ".join(str(o["count"]) for o in view["installment_options"])
                raise Invalid(f"Alege numărul de rate: {counts}.")
            tot["installment_fee"], tot["grand_total"] = opt["installment_fee"], opt["grand_total"]
            inst = {"count": opt["count"], "schedule": pricing.schedule(opt["grand_total"], opt["count"], _now().date())}
        for it in c["items"]:  # verificare finală de stoc, apoi scădere
            if bus.is_bus(store.products[it["sku"]]) or _by_slot(store.products[it["sku"]]):
                _check_room(c, it["sku"], 0, it.get("selection"))
            else:
                _check_stock({"items": [i for i in c["items"] if i["sku"] == it["sku"]]}, it["sku"], 0)
        number = f"VAL-2027-{store.order_seq + 1:06d}"
        codes = {it["uid"]: [secrets.token_hex(5).upper() for _ in range(it["qty"])] for it in c["items"]}
        # Autobuze: locurile numerotate se ocupă în bază înainte de orice altă schimbare. Dacă altcineva a plătit
        # același loc cu o clipă înainte, constrângerea unică oprește plata aici și nu se schimbă nimic.
        seats = [(it["selection"]["run"], it["selection"]["seat"], codes[it["uid"]][0])
                 for it in c["items"] if (it.get("selection") or {}).get("seat") and bus.is_bus(store.products[it["sku"]])]
        bus.claim(seats, user_id)
        try:
            if discounts.is_personal(c["coupon"]):  # înainte de orice schimbare: o reducere se folosește o singură dată
                discounts.claim(c["coupon"], user_id, number)
        except Exception:
            for run, seat, _ in seats:
                bus.release_seats(run, [seat])
            raise
        for it in c["items"]:
            # Camping, mese, padel, autobuze: locul ocupat se numără pe noapte, slot sau cursă; stocul global rămâne.
            if not _by_slot(store.products[it["sku"]]) and not bus.is_bus(store.products[it["sku"]]):
                store.stock[it["sku"]] -= it["qty"]

        store.order_seq += 1
        tickets = []
        for it in c["items"]:
            p, sel = store.products[it["sku"]], it.get("selection") or {}
            on_bus = bus.is_bus(p)
            for code in codes[it["uid"]]:
                store.tickets[code] = {
                    "code": code, "sku": it["sku"], "order": number, "holder_name": None, "status": "valid",
                    "checked_in_at": None, "valid_on": _valid_on(p, it.get("selection")), "assigned_to": None,
                    "run_id": sel.get("run") if on_bus else None, "seat": sel.get("seat") if on_bus else None,
                }
                tickets.append(code)
        order = {
            "number": number, "status": "paid", "created_at": _iso(_now()), "contact": contact,
            "items": view["items"], "totals": tot, "payment_method": payment_method,
            "installments": inst, "ticket_codes": tickets, "user_id": user_id,
            "insured": view["insurance"]["selected"],
            # Numerele de comandă sunt la rând, deci nu țin loc de secret: comanda se deschide doar cu acest token.
            "access_token": secrets.token_urlsafe(24),
        }
        store.orders[number] = order
        del store.carts[cart_id]
        return get_order(number)


def get_order(number: str) -> dict:
    """Intern, fără verificarea accesului. Rutele HTTP folosesc order_for()."""
    o = store.orders.get(number)
    if not o:
        raise NotFound("Comanda nu există.")
    return {**o, "tickets": [_ticket_view(store.tickets[c]) for c in o["ticket_codes"]]}


def _owns(order: dict | None, token: str | None, user_id: int | None) -> bool:
    """Cumpărătorul: are tokenul comenzii (primit la checkout) sau e contul de care e legată comanda."""
    if not order:
        return False
    if user_id is not None and order.get("user_id") == user_id:
        return True
    return bool(token) and hmac.compare_digest(str(token).encode(), str(order.get("access_token") or "").encode())


def order_for(number: str, token: str | None = None, user_id: int | None = None) -> dict:
    """Comanda, doar pentru cumpărător. Fără acces răspundem la fel ca pentru o comandă care nu există."""
    o = store.orders.get(number)
    if not _owns(o, token, user_id):
        raise NotFound("Comanda nu există sau nu ai acces la ea.")
    return get_order(number)


def owns_ticket(code: str, token: str | None = None, user_id: int | None = None) -> bool:
    t = store.tickets.get(code.upper())
    return bool(t) and _owns(store.orders.get(t["order"]), token, user_id)


def require_ticket_owner(code: str, token: str | None = None, user_id: int | None = None) -> None:
    if not store.tickets.get(code.upper()):
        raise NotFound("Biletul nu există.")
    if not owns_ticket(code, token, user_id):
        raise Forbidden("Doar cumpărătorul poate face asta. Deschide biletul de pe dispozitivul cu care l-ai cumpărat sau intră în cont.")


def get_ticket(code: str, manage: bool = True) -> dict:
    """Biletul se vede cu codul lui (codul e secretul din linkul de partajare). `manage`: vezi _ticket_view."""
    t = store.tickets.get(code.upper())
    if not t:
        raise NotFound("Biletul nu există.")
    return _ticket_view(t, manage)


def _staff_ok(staff_key: str | None) -> bool:
    """Personalul porții: STAFF_KEY sau cheia porții (GATE_API_KEY), oricare e setată în .env."""
    if not staff_key:
        return False
    keys = [os.environ.get(k, "").strip() for k in ("STAFF_KEY", "GATE_API_KEY")]
    return any(k and hmac.compare_digest(staff_key.encode(), k.encode()) for k in keys)


def scanned_code(qr_payload: str, where: str | None = None) -> str:
    """Codul biletului dintr-un QR scanat, după verificarea lui. Aceeași verificare la poartă și în autobuz.

    QR-ul e fie cel fix, semnat de server (VALURI1, doar pentru biletele neactivate pe telefon), fie cel viu, semnat
    de telefonul proprietarului (VALURI2, vezi ticketkeys). Tentativele cu copii ajung la organizator pe loc.
    `where` e locul scanării (poarta sau cursa), pentru alertă. Nu marchează biletul ca folosit."""
    from app.core import ticketkeys

    payload = (qr_payload or "").strip()
    if payload.startswith("VALURI1.") and not verify_qr(payload):
        raise Invalid("Codul QR nu e valid.")
    return ticketkeys.check(payload, where)


def staff_checkin(qr_payload: str, staff_key: str | None, gate: str | None = None) -> dict:
    """Check-in la poartă: QR-ul scanat (vezi scanned_code) plus cheia personalului."""
    if not _staff_ok(staff_key):
        raise Forbidden("Check-in-ul la poartă e doar pentru personal.")
    code = scanned_code(qr_payload, gate)
    return {**checkin_ticket(code), "can_manage": False, "can_personalize": False}


@_persist
def personalize_ticket(code: str, holder_name: str) -> dict:
    with store.lock:
        t = store.tickets.get(code.upper())
        if not t:
            raise NotFound("Biletul nu există.")
        if not _ticket_view(t)["can_personalize"]:
            raise Conflict("Biletul nu mai poate fi personalizat (a trecut termenul sau a fost folosit).")
        t["holder_name"] = " ".join(holder_name.split())
        return _ticket_view(t)


@_persist
def checkin_ticket(code: str) -> dict:
    with store.lock:
        t = store.tickets.get(code.upper())
        if not t:
            raise NotFound("Biletul nu există.")
        if t["status"] == "checked_in":
            raise Conflict(f"Biletul a fost deja folosit la check-in ({t['checked_in_at']}).")
        if t["status"] != "valid":
            raise Conflict("Biletul nu este valid.")
        t["status"], t["checked_in_at"] = "checked_in", _iso(_now())
        return _ticket_view(t)


# ---------------------------------------------------------------- WAVEZ: biletul dat unui copil, revânzarea


@_persist
def assign_ticket(code: str, child: dict | None) -> dict:
    """Cumpărătorul dă biletul unui copil legat de contul lui (`child` = contul copilului) sau îl ia înapoi (None).
    Cine are voie verifică apelantul (family.give_ticket). Biletul devine nominal, pe numele copilului."""
    with store.lock:
        t = store.tickets.get(code.upper())
        if not t:
            raise NotFound("Biletul nu există.")
        if t["status"] != "valid":
            raise Conflict("Doar un bilet valabil poate fi dat mai departe.")
        t["assigned_to"] = child["id"] if child else None
        t["holder_name"] = f"{child['first_name']} {child['last_name']}".strip() if child else None
        return _ticket_view(t)


@_persist
def unassign_tickets(owner_id: int, child_id: int) -> int:
    """La ruperea legăturii de familie, biletele date copilului se întorc la cumpărător. Întoarce câte."""
    with store.lock:
        back = [
            t for t in store.tickets.values()
            if t.get("assigned_to") == child_id and (store.orders.get(t["order"]) or {}).get("user_id") == owner_id
        ]
        for t in back:
            t["assigned_to"] = None
            if t["status"] == "valid":
                t["holder_name"] = None
        return len(back)


def tickets_assigned_to(user_id: int) -> list[dict]:
    """Biletele primite de la un părinte. Copilul le vede cu QR, dar nu le poate schimba."""
    with store.lock:
        mine = [t for t in store.tickets.values() if t.get("assigned_to") == user_id and t["status"] != "cancelled"]
        return [_ticket_view(t, manage=False) for t in mine]


def ticket_purchase(code: str) -> dict:
    """Ce știm despre cumpărarea unui bilet, pentru revânzare: produsul, evenimentul, prețul de listă pe
    bucată (`face_value`) și cât s-a plătit de fapt pe el (`paid`, mai puțin dacă s-a folosit un cupon)."""
    with store.lock:
        t = store.tickets.get(code.upper())
        if not t:
            raise NotFound("Biletul nu există.")
        o = store.orders[t["order"]]
        left = o["ticket_codes"].index(t["code"])  # biletele sunt create în ordinea liniilor din comandă
        line = o["items"][-1]
        for candidate in o["items"]:
            if left < candidate["qty"]:
                line = candidate
                break
            left -= candidate["qty"]
        p = store.products[t["sku"]]
        e = store.events.get(p.get("event_slug") or "")
        face = line["line_total"] / max(1, line["qty"])
        listed = sum(l["line_total"] for l in o["items"])
        insurance = sum(f["amount"] for f in o["totals"]["fees"] if f["type"] == "insurance")
        paid_total = o["totals"]["grand_total"] - o["totals"].get("installment_fee", 0) - insurance
        extra = (o.get("upgrades") or {}).get(t["code"], {}).get("paid", 0.0)  # diferența plătită la upgrade
        ratio = min(1.0, paid_total / listed) if listed > 0 else 1.0
        return {
            "code": t["code"], "status": t["status"], "assigned_to": t.get("assigned_to"),
            "order_number": o["number"], "owner_id": o.get("user_id"),
            "product": p, "event": e, "valid_on": t["valid_on"], "selection": line.get("selection"),
            "face_value": pricing.r2(face + extra), "paid": pricing.r2(face * ratio + extra),
            "upgrade_paid": pricing.r2(extra),
            "resalable": p["kind"] in TICKET_KINDS and not _by_slot(p),
            "started": bool(e) and _now() >= e["_start"],
        }


@_persist
def transfer_ticket(code: str, buyer: dict, price: float) -> dict:
    """Revânzare, plată SIMULATĂ: biletul vechi e anulat, iar cumpărătorul primește unul nou, cu alt cod,
    într-o comandă nouă pe contul lui. Stocul nu se schimbă: un bilet iese, unul intră."""
    with store.lock:
        old = store.tickets.get(code.upper())
        if not old or old["status"] != "valid":
            raise Conflict("Biletul nu mai e valabil.")
        info = ticket_purchase(code)
        p, e, price = info["product"], info["event"], pricing.r2(price)
        old["status"], old["assigned_to"] = "cancelled", None

        store.order_seq += 1
        number = f"VAL-2027-{store.order_seq:06d}"
        new_code = secrets.token_hex(5).upper()
        store.tickets[new_code] = {
            "code": new_code, "sku": old["sku"], "order": number, "holder_name": None, "status": "valid",
            "checked_in_at": None, "valid_on": old["valid_on"], "assigned_to": None,
            "run_id": old.get("run_id"), "seat": old.get("seat"),
        }
        store.orders[number] = {
            "number": number, "status": "paid", "created_at": _iso(_now()),
            "contact": {
                "email": buyer["email"], "first_name": buyer["first_name"], "last_name": buyer["last_name"],
                "phone": buyer.get("phone") or "",
            },
            "items": [{
                "uid": uuid.uuid4().hex[:10], "sku": p["sku"], "name": f"{p['name']} (revânzare)", "kind": p["kind"],
                "qty": 1, "selection": info["selection"], "unit_base": price, "unit_fees": [], "line_total": price,
                "event_slug": e["slug"] if e else None, "event_title": e["title"] if e else None,
            }],
            "totals": {"subtotal_base": price, "fees": [], "discount": 0.0, "installment_fee": 0.0, "grand_total": price},
            "payment_method": "mock_card", "installments": None, "ticket_codes": [new_code],
            "user_id": buyer["id"], "access_token": secrets.token_urlsafe(24), "resale_of": old["code"],
        }
        return get_order(number)


# ---------------------------------------------------------------- comenzile unui cont


@_persist
def claim_order(user_id: int, number: str, token: str) -> dict:
    """Leagă de cont o comandă făcută ca vizitator, pe baza tokenului ei (dovada că e a ta)."""
    with store.lock:
        o = store.orders.get(number)
        if not _owns(o, token, None):
            raise NotFound("Comanda nu există sau nu ai acces la ea.")
        if o.get("user_id") not in (None, user_id):
            raise Conflict("Comanda e deja legată de alt cont.")
        o["user_id"] = user_id
        return get_order(number)


@_persist
def claim_orders(user_id: int, email: str) -> int:
    """Leagă de cont comenzile făcute ca vizitator cu același email.

    Se apelează DOAR când emailul a fost confirmat cu adevărat (nu în modul demo, unde codul apare pe ecran).
    """
    with store.lock:
        n = 0
        for o in store.orders.values():
            if not o.get("user_id") and str(o["contact"].get("email", "")).lower() == email.lower():
                o["user_id"] = user_id
                n += 1
        return n


def list_user_orders(user_id: int) -> list[dict]:
    """Comenzile contului, cele mai noi primele, cu tot cu bilete."""
    mine = [o for o in store.orders.values() if o.get("user_id") == user_id]
    return [get_order(o["number"]) for o in sorted(mine, key=lambda o: (o["created_at"], o["number"]), reverse=True)]
