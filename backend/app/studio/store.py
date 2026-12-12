"""Owner: Petru. Studioul artistului: cifrele, recomandările AI și mesajele traduse.

Contract: docs/API_CONTRACT.md, „AI și studioul artistului”. Tipurile: StudioOverview, StudioInsight, Broadcast.

Sursele de date:
- `app/data/studio_seed.json`: date de pornire FICTIVE, ca pagina să nu fie goală în demo;
- când există, abonații reali (`app.core.subscriptions`, Ayan), notificările (`app.core.notifications`) și
  locul de păstrare (`app.core.docstore`). Până apar, mesajele stau în memorie și ajung la fanii din seed.
"""
from __future__ import annotations

import copy
import json
import logging
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from app.ai.client import ask_json
from app.ai.translate import translate_many
from app.core.errors import CoreError

log = logging.getLogger(__name__)
_SEED = json.loads((Path(__file__).resolve().parent.parent / "data" / "studio_seed.json").read_text(encoding="utf-8"))
DEFAULT_ARTIST: str = _SEED["default_artist"]

INSIGHTS_TTL_S = 600
_insights_cache: dict[str, tuple[float, list[dict]]] = {}
_broadcasts: list[dict] = []


def _seed(artist_slug: str) -> dict:
    """Datele fictive ale artistului; pentru un artist fără seed, aceleași cifre de pornire."""
    return copy.deepcopy(_SEED["artists"].get(artist_slug) or _SEED["artists"][DEFAULT_ARTIST])


def _pct(a: float, b: float) -> int:
    return round((a - b) / b * 100) if b else 0


# ---------- cifrele ----------

def _demand(artist_slug: str) -> list[dict]:
    """Voturile „Vreau concert aici” reale (community.store, Robert), cu votes_last_week din seed (#99).
    Fără community.store sau pentru un artist necunoscut acolo: datele fixe din seed."""
    last_week = {c["city"].casefold(): c.get("votes_last_week", c["votes"]) for c in _seed(artist_slug)["demand"]}
    try:
        from app.community import store as community

        live = community.demand(artist_slug)
    except (ImportError, AttributeError, CoreError):
        live = [{k: c[k] for k in ("city", "country", "lat", "lng", "votes")} for c in _seed(artist_slug)["demand"]]
    rows = [
        {k: c[k] for k in ("city", "country", "lat", "lng", "votes")} | {"votes_last_week": last_week.get(c["city"].casefold(), c["votes"])}
        for c in live
    ]
    return sorted(rows, key=lambda c: -c["votes"])


def overview(artist_slug: str) -> dict:
    s = _seed(artist_slug)
    demand = [{k: c[k] for k in ("city", "country", "lat", "lng", "votes")} | {"voted": False} for c in _demand(artist_slug)]
    return {
        "artist_slug": artist_slug,
        "followers": s["followers"],
        "subscribers": s["subscribers"],
        "fans_by_country": s["fans_by_country"],
        "fans_by_language": s["fans_by_language"],
        "returning_rate": s["returning_rate"],
        "return_reasons": s["return_reasons"],
        "demand": demand,
    }


# ---------- recomandările ----------

def _facts(artist_slug: str) -> dict:
    """Faptele calculate în Python, din care pornesc și regulile, și AI-ul (care nu are voie să inventeze cifre)."""
    s = _seed(artist_slug)
    e = s["engagement"]
    cities = [c | {"growth_pct": _pct(c["votes"], c["votes_last_week"]), "new_votes": c["votes"] - c["votes_last_week"]} for c in _demand(artist_slug)]
    top_city = max(cities, key=lambda c: (c["votes"] - c["votes_last_week"], c["votes"]))
    releases = [
        r | {"save_rate_pct": round(r["saves_first_week"] / r["plays_first_week"] * 100, 1)} for r in s["releases"]
    ]
    best = max(releases, key=lambda r: (r["save_rate_pct"], r["new_followers"]))
    others = [r for r in releases if r is not best]
    return {
        "followers": s["followers"],
        "subscribers": s["subscribers"],
        "returning_rate_pct": round(s["returning_rate"] * 100),
        "active_90d": e["fans_active_90d"],
        "active_prev_90d": e["fans_active_prev_90d"],
        "active_change_pct": _pct(e["fans_active_90d"], e["fans_active_prev_90d"]),
        "inactive_since_last_tour": e["fans_inactive_since_last_tour"],
        "top_return_reason": max(s["return_reasons"], key=lambda r: r["share"]),
        "cities": cities,
        "top_city": top_city,
        "best_release": best,
        "other_releases": others,
    }


def _rule_insights(f: dict) -> list[dict]:
    c, r = f["top_city"], f["best_release"]
    avg_other = round(sum(o["save_rate_pct"] for o in f["other_releases"]) / len(f["other_releases"]), 1) if f["other_releases"] else 0
    return [
        {
            "id": "churn",
            "kind": "churn",
            "title": "Fani care se îndepărtează",
            "summary": (
                f"Fanii activi au scăzut cu {abs(f['active_change_pct'])}% în ultimele 90 de zile, iar "
                f"{f['inactive_since_last_tour']} nu au mai interacționat de la ultimul turneu."
                if f["active_change_pct"] < 0
                else "Numărul fanilor activi e stabil sau în creștere."
            ),
            "evidence": [
                f"Activi în ultimele 90 de zile: {f['active_90d']} (înainte: {f['active_prev_90d']})",
                f"Inactivi de la ultimul turneu: {f['inactive_since_last_tour']}",
                f"Rata de revenire: {f['returning_rate_pct']}%",
            ],
            "action": (
                f"Trimite-le un mesaj cu un sneak peek pentru abonați: „{f['top_return_reason']['label']}” e motivul "
                "pentru care revin cei mai mulți."
            ),
            "confidence": "medium" if f["active_change_pct"] <= -10 else "low",
        },
        {
            "id": "tour",
            "kind": "tour",
            "title": f"Unde ar merita un concert: {c['city']}",
            "summary": f"{c['city']} are {c['votes']} de voturi „Vreau concert aici”, cu {c['growth_pct']}% mai multe decât săptămâna trecută.",
            "evidence": [f"{x['city']}: {x['votes']} voturi ({x['growth_pct']:+d}% într-o săptămână)" for x in sorted(f["cities"], key=lambda x: -x["votes"])[:3]],
            "action": f"Anunță o dată în {c['city']} întâi pentru abonați (pre-sale), apoi pentru toți.",
            "confidence": "high" if c["growth_pct"] >= 25 else "medium",
        },
        {
            "id": "release",
            "kind": "release",
            "title": f"Ce lansare a mers bine: „{r['title']}”",
            "summary": (
                f"În prima săptămână, {r['save_rate_pct']}% dintre ascultări au devenit salvări "
                f"(media celorlalte: {avg_other}%), plus {r['new_followers']} de urmăritori noi."
            ),
            "evidence": [
                f"„{r['title']}”: {r['plays_first_week']} ascultări, {r['saves_first_week']} salvări în prima săptămână",
                *[f"„{o['title']}”: {o['save_rate_pct']}% salvări" for o in f["other_releases"]],
            ],
            "action": f"Fă un listening party cu povestea din spatele piesei „{r['title']}” și pune-o în setlist.",
            "confidence": "high" if r["save_rate_pct"] >= avg_other * 1.4 else "medium",
        },
    ]


_INSIGHT_SCHEMA = {
    "type": "object",
    "properties": {
        "insights": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "kind": {"type": "string", "enum": ["churn", "tour", "release"]},
                    "title": {"type": "string"},
                    "summary": {"type": "string"},
                    "evidence": {"type": "array", "items": {"type": "string"}},
                    "action": {"type": "string"},
                    "confidence": {"type": "string", "enum": ["low", "medium", "high"]},
                },
                "required": ["kind", "title", "summary", "evidence", "action", "confidence"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["insights"],
    "additionalProperties": False,
}

_INSIGHT_SYSTEM = (
    "Ești analistul din studioul artistului, în aplicația WAVEZ (proiect demonstrativ, date fictive). "
    "Primești cifre deja calculate și scrii exact trei recomandări, câte una pentru churn (fani care se îndepărtează), "
    "tour (unde ar merita un concert) și release (ce lansare a mers bine). Reguli: folosește DOAR cifrele primite, "
    "fără să inventezi altele; în evidence pune 2–3 cifre exacte din date; action e un singur pas concret pe care "
    "artistul îl poate face săptămâna asta; scrie în română, scurt, fără jargon; title are cel mult 8 cuvinte; "
    "nu folosi numele câmpurilor din JSON (de exemplu active_90d), ci cuvinte obișnuite („fani activi în ultimele 90 de zile”)."
)


def insights(artist_slug: str) -> list[dict]:
    f = _facts(artist_slug)
    key = f"{artist_slug}:" + ",".join(f"{c['city']}={c['votes']}" for c in f["cities"])  # un vot nou = recomandări noi
    cached = _insights_cache.get(key)
    if cached and time.monotonic() - cached[0] < INSIGHTS_TTL_S:
        return cached[1]
    rules = _rule_insights(f)
    ai = ask_json(_INSIGHT_SYSTEM, "Datele artistului (JSON):\n" + json.dumps(f, ensure_ascii=False), _INSIGHT_SCHEMA)
    result = rules
    if ai and isinstance(ai.get("insights"), list):
        by_kind = {i["kind"]: i for i in ai["insights"] if i.get("kind") in ("churn", "tour", "release")}
        if len(by_kind) == 3:
            result = [{"id": k} | by_kind[k] for k in ("churn", "tour", "release")]
    _insights_cache[key] = (time.monotonic(), result)
    return result


# ---------- mesajele traduse ----------

def _recipients(artist_slug: str) -> list[dict]:
    """Urmăritorii reali (cu id și limbă), dacă Ayan a livrat abonamentele; altfel fanii fictivi din seed."""
    try:
        from app.core import auth, subscriptions  # livrat de Ayan; până atunci ImportError/AttributeError

        users = [auth.get_user(uid) for uid in subscriptions.subscribers(artist_slug)]
        real = [{"id": u["id"], "language": u.get("language") or "ro"} for u in users if u]
        if real:
            return real
    except (ImportError, AttributeError):
        pass
    return [{"id": None, "language": f["language"]} for f in _seed(artist_slug)["sample_followers"]]


def _notify(user_id: int, title: str, body: str, artist_slug: str) -> None:
    try:
        from app.core.notifications import notify
    except ImportError:
        return
    notify(user_id, "community", title, body, link=f"/artist/{artist_slug}")


def _save(b: dict) -> None:
    try:
        from app.core import docstore

        docstore.put("broadcasts", b["id"], b)
    except (ImportError, AttributeError):
        _broadcasts.append(b)


def broadcasts(artist_slug: str) -> list[dict]:
    try:
        from app.core import docstore

        items = docstore.find("broadcasts", artist_slug=artist_slug)
    except (ImportError, AttributeError):
        items = [b for b in _broadcasts if b["artist_slug"] == artist_slug]
    return sorted(items, key=lambda b: b["sent_at"], reverse=True)


def broadcast(artist_slug: str, artist_name: str, text: str) -> dict:
    text = text.strip()
    if not text:
        raise ValueError("Mesajul e gol.")
    people = _recipients(artist_slug)
    translations = translate_many(text, [p["language"] for p in people])
    for p in people:
        if p["id"] is not None:
            _notify(p["id"], f"Mesaj de la {artist_name}", translations[p["language"]], artist_slug)
    b = {
        "id": uuid.uuid4().hex[:12],
        "artist_slug": artist_slug,
        "text": text,
        "sent_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "recipients": len(people),
        "translations": translations,
    }
    _save(b)
    return b
