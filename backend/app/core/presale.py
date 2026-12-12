"""Owner: Ayan. Presale (WAVEZ): fereastra în care cumpără întâi fanii adevărați, nu boții.

Un eveniment are presale dacă are în events.json cheia `presale`:
    {"starts_at": ISO, "public_sale_at": ISO, "max_per_account": 2}

Stări: `upcoming` (nu se vinde încă), `presale` (doar conturile cu acces, cu limită pe cont), `public` (oricine).
În presale are acces contul care e abonat la un artist din program sau a strâns cel puțin 500 de puncte (MIN_POINTS).
Numele nivelurilor nu mai apar în aplicație (#201), deci mesajele vorbesc doar în puncte.
Contul înseamnă email confirmat: fără confirmare nu te poți autentifica.
Regulile se aplică în coș și încă o dată la checkout (services.py), nu doar în pagină.
"""
from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.core import points, subscriptions
from app.core.errors import Forbidden, NotFound
from app.core.store import store

MIN_LEVEL, MIN_POINTS = points.LEVELS[1]  # Maree, 500 de puncte adunate
_TZ = ZoneInfo("Europe/Bucharest")
_MONTHS = ("ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie",
           "octombrie", "noiembrie", "decembrie")


def now() -> datetime:
    return datetime.now(timezone.utc)


def _dt(value: str) -> datetime:
    return datetime.fromisoformat(value)


def _when(value: str) -> str:
    """„20 decembrie, ora 10:00”, la ora României."""
    d = _dt(value).astimezone(_TZ)
    return f"{d.day} {_MONTHS[d.month - 1]}, ora {d:%H:%M}"


def _points(n: int) -> str:
    """„80 de puncte”, dar „15 puncte”."""
    return f"{n} puncte" if 0 < n % 100 < 20 else f"{n} de puncte"


def state(event: dict) -> str | None:
    """None dacă evenimentul nu are presale."""
    cfg = event.get("presale")
    if not cfg:
        return None
    at = now()
    if at < _dt(cfg["starts_at"]):
        return "upcoming"
    return "presale" if at < _dt(cfg["public_sale_at"]) else "public"


def bought(event_slug: str, user_id: int | None) -> int:
    """Câte bilete are deja contul la eveniment. Un bilet revândut rămâne numărat: altfel limita s-ar ocoli
    cumpărând, revânzând și cumpărând din nou."""
    if user_id is None:
        return 0
    with store.lock:
        return sum(
            line["qty"]
            for o in store.orders.values() if o.get("user_id") == user_id
            for line in o["items"] if line.get("event_slug") == event_slug
        )


def access(event: dict, user_id: int | None) -> tuple[bool, str]:
    """(are acces în presale, de ce, pe înțelesul omului)."""
    if user_id is None:
        return False, "Intră în cont ca să vezi dacă ai acces."
    for slug in event.get("artists") or []:
        if subscriptions.is_subscribed(user_id, slug):
            name = store.artists.get(slug, {}).get("name", "artist")
            return True, f"Ai acces: ești abonat la {name}."
    have = points.lifetime(user_id)
    if have >= MIN_POINTS:
        return True, f"Ai acces: ai strâns cel puțin {_points(MIN_POINTS)}."
    return False, (
        f"Presale-ul e pentru abonații artiștilor din program și pentru fanii cu cel puțin {_points(MIN_POINTS)} adunate. "
        f"Abonează-te la un artist din program sau mai adună {_points(MIN_POINTS - have)}."
    )


def check(event: dict, user_id: int | None, qty: int) -> None:
    """Ridică Forbidden (403) dacă `qty` bilete la acest eveniment nu pot fi cumpărate acum de acest cont.
    `qty` e tot ce ar avea în coș la eveniment, cu tot cu ce adaugă acum."""
    st = state(event)
    if st in (None, "public"):
        return
    cfg = event["presale"]
    if st == "upcoming":
        raise Forbidden(f"Biletele nu sunt încă la vânzare. Presale-ul începe pe {_when(cfg['starts_at'])}.")
    ok, reason = access(event, user_id)
    if not ok:
        raise Forbidden(f"Biletele sunt în presale până pe {_when(cfg['public_sale_at'])}. {reason}")
    limit, have = int(cfg["max_per_account"]), bought(event["slug"], user_id)
    if have + qty > limit:
        already = f" Ai cumpărat deja {have}." if have else ""
        raise Forbidden(f"În presale poți cumpăra cel mult {limit} bilete pe cont la acest eveniment.{already}")


def view(event: dict, user_id: int | None) -> dict:
    cfg, st = event["presale"], state(event)
    limit, have = int(cfg["max_per_account"]), bought(event["slug"], user_id)
    if st == "public":
        eligible, reason = True, "Biletele sunt la vânzare pentru toată lumea."
    else:
        eligible, reason = access(event, user_id)
        if st == "upcoming":
            reason = f"Presale-ul începe pe {_when(cfg['starts_at'])}. {reason}"
        elif eligible and have >= limit:
            eligible, reason = False, f"Ai cumpărat deja cele {limit} bilete pe care le poți lua în presale."
    return {
        "event_slug": event["slug"], "event_title": event["title"],
        "starts_at": cfg["starts_at"], "public_sale_at": cfg["public_sale_at"],
        "state": st, "eligible": eligible, "reason": reason,
        "max_per_account": limit, "bought": have,
    }


def for_event(slug: str, user_id: int | None) -> dict:
    event = store.events.get(slug)
    if not event or not event.get("presale"):
        raise NotFound("Evenimentul nu are presale.")
    return view(event, user_id)


def all_for(user_id: int | None) -> list[dict]:
    """Evenimentele cu presale care n-au trecut, cele care încep primele sus."""
    at = now()
    events = [e for e in store.events.values() if e.get("presale") and _dt(e["ends_at"]) > at]
    return [view(e, user_id) for e in sorted(events, key=lambda e: e["presale"]["starts_at"])]
