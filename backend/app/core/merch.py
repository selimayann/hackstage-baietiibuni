"""Owner: Ayan. Merch făcut de fani: tricou sau hanorac cu un design creat de fan din poza lui.

Drumul:
1. Fanul alege o poză a lui (de exemplu artistul pe scenă). `analyze` o trimite la Claude, care spune unde e
   subiectul (zona de decupat), ce stil de efecte i se potrivește și ce culori. Fără cheie de API, răspunsul
   are `ai: False`, iar pagina decupează singură (după zona cea mai luminoasă și colorată a pozei).
   Poza trimisă la analiză NU se păstrează.
2. Opțional, „Stil AI”: modelul de imagini OpenAI redesenează decupajul ca grafică de tricou (`stylize`).
   Efectele, textul și previzualizarea 3D se fac în browser. La salvare primim doar designul final (o imagine).
3. Designul e al fanului (`private`). Îl poate cumpăra oricând pentru el.
4. Dacă îl publică, ajunge la artistul de pe el (`pending`). Abia după acordul artistului (`public`) îl pot
   cumpăra și alții: pe design e chipul unui om real, deci nu-l vindem fără acordul lui.
5. La fiecare vânzare către altcineva, autorul primește `DESIGNER_POINTS` puncte, iar artistul partea lui
   (`ARTIST_SHARE`, afișată ca informație: plățile sunt SIMULATE, din portofelul de festival).

Datele stau în `docstore`: `core.merch.designs` (cheia = id-ul designului) și `core.merch.orders`.
"""
from __future__ import annotations

import base64
import binascii
import logging
import re
import secrets
import threading
from datetime import datetime, timedelta, timezone

from app.core import auth, docstore, notifications, points, wallet
from app.core.errors import Conflict, Forbidden, Invalid, NotFound, TooManyRequests
from app.core.store import store

log = logging.getLogger(__name__)

DESIGNS = "core.merch.designs"
ORDERS = "core.merch.orders"

PRODUCTS: dict[str, dict] = {
    "tricou": {"name": "Tricou", "price": 129.0},
    "hanorac": {"name": "Hanorac", "price": 229.0},
}
COLORS: dict[str, dict] = {
    "negru": {"name": "Negru", "hex": "#141414"},
    "alb": {"name": "Alb", "hex": "#f2efe8"},
    "nisip": {"name": "Nisip", "hex": "#d9c7a2"},
    "ocean": {"name": "Ocean", "hex": "#1f3a5a"},
}
SIZES = ("XS", "S", "M", "L", "XL", "XXL")
STYLES = ("neon", "halftone", "duotone", "chrome", "grunge", "poster")
STATUSES = ("private", "pending", "public", "rejected")

ARTIST_SHARE = 0.15          # partea artistului din prețul unui produs cu designul aprobat de el
DESIGNER_POINTS = 40         # puncte pentru autor la fiecare produs vândut altcuiva
MAX_DESIGNS_PER_DAY = 12
MAX_QTY = 5
MAX_ANALYZE_BYTES = 2_500_000    # poza trimisă la analiză (o micșorăm în browser la ~1024 px)
MAX_DESIGN_BYTES = 900_000       # designul final (webp sau png)
_MIME = {"image/jpeg", "image/png", "image/webp"}
_DATA_URL = re.compile(r"^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$")
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_lock = threading.Lock()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(d: datetime) -> str:
    return d.isoformat(timespec="seconds")


def _lei(amount: float) -> str:
    return f"{amount:.2f}".rstrip("0").rstrip(".").replace(".", ",") + " lei"


def _decode(data_url: str, limit: int, what: str) -> tuple[str, bytes]:
    """(tipul imaginii, octeții) dintr-un data URL. Verifică și semnătura fișierului, nu doar ce scrie în URL."""
    m = _DATA_URL.match(str(data_url or "").strip())
    if not m:
        raise Invalid(f"{what} trebuie să fie o imagine JPEG, PNG sau WebP.")
    mime, b64 = m.group(1), re.sub(r"\s+", "", m.group(2))
    if len(b64) > limit * 4 // 3 + 8:
        raise Invalid(f"{what} e prea mare. Încearcă o imagine mai mică.")
    try:
        raw = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise Invalid(f"{what} nu se poate citi.") from None
    sniff = ("image/png" if raw[:8] == b"\x89PNG\r\n\x1a\n" else
             "image/jpeg" if raw[:3] == b"\xff\xd8\xff" else
             "image/webp" if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP" else None)
    if sniff is None or sniff != mime or len(raw) > limit or len(raw) < 64:
        raise Invalid(f"{what} nu e o imagine validă.")
    return mime, raw


def _artist(slug: str | None) -> dict:
    a = store.artists.get(str(slug or ""))
    if not a:
        raise Invalid("Alege artistul de pe design.")
    return a


def options() -> dict:
    """Ce se poate comanda, pentru pagină (și pentru un vizitator fără cont)."""
    return {
        "products": [{"id": k, **v} for k, v in PRODUCTS.items()],
        "colors": [{"id": k, **v} for k, v in COLORS.items()],
        "sizes": list(SIZES),
        "styles": list(STYLES),
        "artists": sorted(({"slug": a["slug"], "name": a["name"]} for a in store.artists.values()),
                          key=lambda a: a["name"].casefold()),
        "artist_share": ARTIST_SHARE,
        "designer_points": DESIGNER_POINTS,
        "stylize": stylize_available(),
        "simulated": True,
    }


# ------------------------------------------------ analiza pozei (Claude)

_SYSTEM = (
    "Ești directorul artistic al unui atelier de merch pentru festivaluri. Primești o poză făcută de un fan "
    "(de obicei un artist pe scenă) și pregătești decupajul pentru un print pe tricou. "
    "Găsește subiectul principal (omul de pe scenă, cu capul și bustul; dacă nu e niciun om, cel mai puternic "
    "element vizual) și dă un dreptunghi strâns în jurul lui, în pixeli, pe imaginea primită. "
    "Alege stilul de efecte care se potrivește luminii și atmosferei pozei și două-trei culori hex care arată "
    "bine împreună pe un print. Textul scurt (`headline`) e o propunere de 1-3 cuvinte pentru tricou, fără "
    "citate puse în gura artistului și fără numele lui. `note` e o propoziție în română pentru fan, despre ce ai "
    "ales. Dacă poza nu e potrivită pentru un print (nuditate, violență, date personale, copii în prim-plan), "
    "pune `suitable` pe false și explică pe scurt în `note`."
)

_SCHEMA = {
    "type": "object",
    "properties": {
        "suitable": {"type": "boolean"},
        "subject": {"type": "string", "description": "ce e în decupaj, în 2-6 cuvinte, în română"},
        "box": {
            "type": "object",
            "properties": {"x": {"type": "integer"}, "y": {"type": "integer"},
                           "width": {"type": "integer"}, "height": {"type": "integer"}},
            "required": ["x", "y", "width", "height"],
            "additionalProperties": False,
        },
        "style": {"type": "string", "enum": list(STYLES)},
        "palette": {"type": "array", "items": {"type": "string"}},
        "headline": {"type": "string"},
        "note": {"type": "string"},
    },
    "required": ["suitable", "subject", "box", "style", "palette", "headline", "note"],
    "additionalProperties": False,
}


def _claude_analyze(mime: str, raw: bytes, width: int, height: int, artist_name: str | None) -> dict | None:
    """Un singur apel cu imaginea și răspuns JSON validat de API. None dacă nu avem AI sau apelul nu merge."""
    from app.ai import client as ai   # clientul comun (Petru); fără cheie întoarce None

    claude = ai.get_client()
    if claude is None:
        return None
    import anthropic

    who = f" Artistul de pe poză ar trebui să fie {artist_name}." if artist_name else ""
    prompt = (f"Imaginea are {width}x{height} pixeli. Dă dreptunghiul în pixeli absoluți pe această imagine."
              f"{who} Pregătește decupajul pentru print.")
    try:
        response = claude.beta.messages.create(
            model=ai.MODEL,
            max_tokens=4000,
            system=_SYSTEM,
            messages=[{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": mime,
                                             "data": base64.standard_b64encode(raw).decode("ascii")}},
                {"type": "text", "text": prompt},
            ]}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": _SCHEMA}},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if response.stop_reason in ("refusal", "max_tokens"):
            log.warning("merch: Claude stop_reason=%s", response.stop_reason)
            return None
        import json

        return json.loads("".join(b.text for b in response.content if b.type == "text"))
    except (anthropic.APIError, ValueError) as e:
        log.warning("merch: analiza cu Claude nu a mers, pagina decupează singură: %s", e)
        return None


def _clean_box(box: dict, width: int, height: int) -> dict | None:
    """Dreptunghiul de la Claude, normalizat la 0..1 și ținut în imagine. None dacă e absurd."""
    try:
        x, y, w, h = (int(box[k]) for k in ("x", "y", "width", "height"))
    except (KeyError, TypeError, ValueError):
        return None
    x, y = max(0, min(x, width - 1)), max(0, min(y, height - 1))
    w, h = max(1, min(w, width - x)), max(1, min(h, height - y))
    if w < width * 0.05 or h < height * 0.05:
        return None
    return {"x": round(x / width, 4), "y": round(y / height, 4), "w": round(w / width, 4), "h": round(h / height, 4)}


def analyze(user: dict, image: str, width: int, height: int, artist_slug: str | None = None) -> dict:
    """Unde să decupăm și ce efecte să punem. Poza nu se păstrează."""
    mime, raw = _decode(image, MAX_ANALYZE_BYTES, "Poza")
    if not (64 <= width <= 4096 and 64 <= height <= 4096):
        raise Invalid("Poza trebuie să aibă între 64 și 4096 de pixeli pe fiecare latură.")
    artist = store.artists.get(str(artist_slug or ""))
    out = _claude_analyze(mime, raw, width, height, artist["name"] if artist else None)
    if out is None:
        return {"ai": False, "suitable": True, "crop": None, "style": None, "palette": [], "headline": None,
                "subject": None, "note": "Am decupat automat, după zona cea mai luminoasă a pozei."}
    palette = [c for c in out.get("palette", []) if isinstance(c, str) and _HEX.match(c)][:3]
    style = out.get("style") if out.get("style") in STYLES else None
    return {
        "ai": True,
        "suitable": bool(out.get("suitable", True)),
        "crop": _clean_box(out.get("box") or {}, width, height),
        "style": style,
        "palette": palette,
        "headline": str(out.get("headline") or "")[:24] or None,
        "subject": str(out.get("subject") or "")[:60] or None,
        "note": str(out.get("note") or "")[:240] or None,
    }


# ------------------------------------------------ „Stil AI” (OpenAI, opțional)
#
# Claude nu desenează imagini, așa că redesenarea decupajului ca ilustrație de merch o face modelul de imagini
# OpenAI (`OPENAI_API_KEY`, modelul din `OPENAI_IMAGE_MODEL`). Fără cheie, pagina nu arată butonul și rămân
# efectele din browser. Rezultatul NU se păstrează: se întoarce paginii, care pune peste el textul fanului.

STYLE_PROMPTS = {
    "neon": "glowing neon outlines, electric magenta and cyan rim light, dark club atmosphere",
    "halftone": "bold pop-art halftone dots, screen-print look, limited ink colors",
    "duotone": "high-contrast two-color duotone, gig poster aesthetic",
    "chrome": "liquid chrome and holographic highlights, Y2K rave flyer aesthetic",
    "grunge": "distressed grunge screen print, rough ink texture, vintage band tee",
    "poster": "flat vector illustration with posterized shapes, clean bold outlines",
}
MAX_STYLIZE_PER_DAY = 8
STYLIZE_COLLECTION = "core.merch.stylize"


def stylize_available() -> bool:
    import os

    return bool(os.environ.get("OPENAI_API_KEY"))


def stylize(user: dict, image: str, style: str | None, palette: list[str] | None = None) -> dict:
    """Redesenează decupajul ca grafică de tricou, pe fundal transparent. Cel mult `MAX_STYLIZE_PER_DAY` pe zi."""
    import os

    if not stylize_available():
        raise Conflict("Stilul AI nu e pornit pe acest server. Folosește efectele de mai jos.")
    mime, raw = _decode(image, MAX_ANALYZE_BYTES, "Decupajul")
    style = style if style in STYLES else "duotone"
    colors = [c for c in (palette or []) if isinstance(c, str) and _HEX.match(c)][:3]
    key = f"{user['id']}:{_now().date().isoformat()}"
    with _lock:
        used = (docstore.get(STYLIZE_COLLECTION, key) or {}).get("count", 0)
        if used >= MAX_STYLIZE_PER_DAY:
            raise TooManyRequests(f"Poți folosi Stilul AI de cel mult {MAX_STYLIZE_PER_DAY} ori pe zi.")
        docstore.put(STYLIZE_COLLECTION, key, {"user_id": user["id"], "count": used + 1})
    prompt = (
        "Turn this concert photo into a bold t-shirt graphic for fan merch. "
        f"Style: {STYLE_PROMPTS[style]}. "
        + (f"Use mainly these colors: {', '.join(colors)}. " if colors else "")
        + "Keep the performer's pose, silhouette and stage energy recognizable. Isolate the subject on a "
        "transparent background with a clean cut-out edge, centered, filling the frame. "
        "Do not add any text, letters, logos or watermarks."
    )
    import openai

    try:
        client = openai.OpenAI(timeout=90, max_retries=1)
        ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[mime]
        result = client.images.edit(
            model=os.environ.get("OPENAI_IMAGE_MODEL") or "gpt-image-2.5-flare",
            image=(f"decupaj.{ext}", raw, mime),
            prompt=prompt,
            size="1024x1536",
            background="transparent",
            output_format="webp",
            output_compression=90,
            quality="medium",
        )
        b64 = result.data[0].b64_json if result.data else None
    except openai.BadRequestError as e:   # de obicei filtrul de conținut
        log.warning("merch: OpenAI a refuzat stilizarea: %s", e)
        raise Invalid("Modelul de imagini nu a putut stiliza poza asta. Încearcă altă poză sau efectele de mai jos.") from None
    except openai.OpenAIError as e:
        log.warning("merch: OpenAI indisponibil: %s", e)
        raise Conflict("Stilul AI nu răspunde acum. Încearcă din nou sau folosește efectele de mai jos.") from None
    if not b64:
        raise Conflict("Stilul AI nu a întors nicio imagine. Încearcă din nou.")
    return {"image": f"data:image/webp;base64,{b64}", "style": style, "left_today": MAX_STYLIZE_PER_DAY - used - 1}


# ------------------------------------------------ designuri


def _public_name(user_id: int) -> str:
    u = auth.get_user(user_id)
    if not u:
        return "Un fan"
    last = (u.get("last_name") or "").strip()
    return f"{u['first_name']} {last[:1]}." if last else u["first_name"]


def _can_review(user: dict | None, d: dict) -> bool:
    return bool(user and user["role"] == "artist" and user.get("artist_slug") == d["artist_slug"])


def _visible(user: dict | None, d: dict) -> bool:
    if d.get("deleted"):
        return bool(user and user["id"] == d["owner_id"] and d.get("sales"))   # rămâne în comenzile lui
    if d["status"] == "public":
        return True
    if not user:
        return False
    return user["id"] == d["owner_id"] or _can_review(user, d) or user["role"] == "organizer"


def _out(d: dict, user: dict | None) -> dict:
    mine = bool(user and user["id"] == d["owner_id"])
    return {
        "id": d["id"], "title": d["title"], "artist_slug": d["artist_slug"], "artist_name": d["artist_name"],
        "designer": d["designer"], "style": d["style"], "product": d["product"], "color": d["color"],
        "text": d.get("text"), "status": d["status"], "sales": d.get("sales", 0),
        "image_url": f"/api/merch/designs/{d['id']}/image?v={d['updated_at'].replace(':', '')}",
        "created_at": d["created_at"], "updated_at": d["updated_at"],
        "reject_reason": d.get("reject_reason") if mine or _can_review(user, d) else None,
        "mine": mine, "can_review": _can_review(user, d) and d["status"] == "pending",
        "price_from": min(p["price"] for p in PRODUCTS.values()),
    }


def _get(design_id: str) -> dict:
    d = docstore.get(DESIGNS, str(design_id)[:40]) if design_id else None
    if not d:
        raise NotFound("Designul nu există.")
    return d


def _clean_text(value: str | None, limit: int) -> str | None:
    v = re.sub(r"\s+", " ", str(value or "")).strip()
    return v[:limit] or None


def create(user: dict, body: dict) -> dict:
    """Salvează designul final. Cu `publish`, îl trimite și la artist pentru aprobare."""
    mime, raw = _decode(body.get("image"), MAX_DESIGN_BYTES, "Designul")
    artist = _artist(body.get("artist_slug"))
    product = body.get("product") if body.get("product") in PRODUCTS else "tricou"
    color = body.get("color") if body.get("color") in COLORS else "negru"
    style = body.get("style") if body.get("style") in STYLES else "duotone"
    title = _clean_text(body.get("title"), 48) or f"{artist['name']} · fan edit"
    since = _now() - timedelta(days=1)
    with _lock:
        today = [d for d in docstore.find(DESIGNS, owner_id=user["id"])
                 if datetime.fromisoformat(d["created_at"]) > since]
        if len(today) >= MAX_DESIGNS_PER_DAY:
            raise TooManyRequests(f"Poți salva cel mult {MAX_DESIGNS_PER_DAY} designuri pe zi.")
        now = _iso(_now())
        d = {
            "id": secrets.token_urlsafe(9), "owner_id": user["id"], "designer": _public_name(user["id"]),
            "artist_slug": artist["slug"], "artist_name": artist["name"], "title": title,
            "text": _clean_text(body.get("text"), 60), "style": style, "product": product, "color": color,
            "mime": mime, "image": base64.b64encode(raw).decode("ascii"),
            "status": "private", "sales": 0, "created_at": now, "updated_at": now,
        }
        docstore.put(DESIGNS, d["id"], d)
    if body.get("publish"):
        return publish(user, d["id"])
    return _out(d, user)


def publish(user: dict, design_id: str) -> dict:
    d = _get(design_id)
    if d["owner_id"] != user["id"] or d.get("deleted"):
        raise NotFound("Designul nu există.")
    if d["status"] in ("pending", "public"):
        return _out(d, user)
    d.update(status="pending", reject_reason=None, updated_at=_iso(_now()))
    docstore.put(DESIGNS, d["id"], d)
    reviewers = [uid for uid in auth.users_with_role("artist")
                 if (auth.get_user(uid) or {}).get("artist_slug") == d["artist_slug"]]
    notifications.notify_many(reviewers, "community", "Un fan a făcut merch cu tine",
                              f"{d['designer']} vrea să publice „{d['title']}”. Îl aprobi?", link="/merch#de-aprobat")
    return _out(d, user)


def remove(user: dict, design_id: str) -> None:
    """Autorul își retrage designul. Dacă s-a vândut, îl păstrăm pentru comenzi, dar nu mai apare nicăieri."""
    d = _get(design_id)
    if d["owner_id"] != user["id"] or d.get("deleted"):
        raise NotFound("Designul nu există.")
    if d.get("sales"):
        d.update(deleted=True, status="private", updated_at=_iso(_now()))
        docstore.put(DESIGNS, d["id"], d)
    else:
        docstore.delete(DESIGNS, d["id"])


def review(user: dict, design_id: str, approve: bool, reason: str | None = None) -> dict:
    """Artistul de pe design îl aprobă (devine public) sau îl respinge."""
    d = _get(design_id)
    if not _can_review(user, d) or d.get("deleted"):
        raise Forbidden("Doar artistul de pe design îl poate aproba.")
    if d["status"] != "pending":
        raise Conflict("Designul nu mai așteaptă aprobare.")
    reason = _clean_text(reason, 200)
    d.update(status="public" if approve else "rejected", reject_reason=None if approve else reason,
             reviewed_at=_iso(_now()), updated_at=_iso(_now()))
    docstore.put(DESIGNS, d["id"], d)
    if approve:
        notifications.notify(d["owner_id"], "community", f"{d['artist_name']} ți-a aprobat designul",
                             f"„{d['title']}” e acum în galeria de merch. Primești {DESIGNER_POINTS} de puncte "
                             "la fiecare bucată cumpărată de altcineva.", link="/merch")
    else:
        notifications.notify(d["owner_id"], "community", "Designul tău nu a fost aprobat",
                             f"„{d['title']}” rămâne doar al tău." + (f" Motivul: {reason}" if reason else ""),
                             link="/merch")
    return _out(d, user)


def image(user: dict | None, design_id: str) -> tuple[str, bytes]:
    d = _get(design_id)
    buyer = bool(user and docstore.find(ORDERS, buyer_id=user["id"], design_id=d["id"]))
    if not (_visible(user, d) or buyer):
        raise NotFound("Designul nu există.")
    return d["mime"], base64.b64decode(d["image"])


def gallery(user: dict | None, artist_slug: str | None = None, sort: str = "new") -> list[dict]:
    items = [d for d in docstore.find(DESIGNS, status="public") if not d.get("deleted")]
    if artist_slug:
        items = [d for d in items if d["artist_slug"] == artist_slug]
    key = (lambda d: (d.get("sales", 0), d["updated_at"])) if sort == "top" else (lambda d: d["updated_at"])
    return [_out(d, user) for d in sorted(items, key=key, reverse=True)[:60]]


def mine(user: dict) -> list[dict]:
    items = [d for d in docstore.find(DESIGNS, owner_id=user["id"]) if not d.get("deleted")]
    return [_out(d, user) for d in sorted(items, key=lambda d: d["created_at"], reverse=True)]


def pending_for_artist(user: dict) -> list[dict]:
    if user["role"] != "artist" or not user.get("artist_slug"):
        raise Forbidden("Doar conturile de artist aprobă designuri.")
    items = docstore.find(DESIGNS, artist_slug=user["artist_slug"], status="pending")
    return [_out(d, user) for d in sorted(items, key=lambda d: d["updated_at"]) if not d.get("deleted")]


# ------------------------------------------------ comenzi (plată SIMULATĂ din portofel)


def order(user: dict, design_id: str, product: str, color: str, size: str, qty: int = 1) -> dict:
    d = _get(design_id)
    own = d["owner_id"] == user["id"]
    if d.get("deleted") or not (d["status"] == "public" or (own and d["status"] != "rejected")):
        raise NotFound("Designul nu se poate comanda.")
    if product not in PRODUCTS or color not in COLORS or size not in SIZES:
        raise Invalid("Alege produsul, culoarea și mărimea.")
    if not 1 <= int(qty) <= MAX_QTY:
        raise Invalid(f"Poți comanda între 1 și {MAX_QTY} bucăți.")
    qty = int(qty)
    p = PRODUCTS[product]
    total = round(p["price"] * qty, 2)
    label = f"{qty} × {p['name']} „{d['title']}” ({COLORS[color]['name']}, {size})"
    wallet.charge_user(user, total, label, vendor="Standul de merch")
    now = _iso(_now())
    o = {
        "id": secrets.token_urlsafe(9), "code": f"M-{secrets.token_hex(3).upper()}",
        "buyer_id": user["id"], "design_id": d["id"], "title": d["title"], "artist_name": d["artist_name"],
        "product": product, "product_name": p["name"], "color": color, "size": size, "qty": qty,
        "total": total, "artist_share": round(total * ARTIST_SHARE, 2) if d["status"] == "public" else 0.0,
        "pickup": "Standul de merch, cu codul comenzii", "created_at": now, "simulated": True,
    }
    docstore.put(ORDERS, o["id"], o)
    with _lock:
        fresh = docstore.get(DESIGNS, d["id"]) or d
        fresh["sales"] = int(fresh.get("sales", 0)) + qty
        docstore.put(DESIGNS, fresh["id"], fresh)
    awarded = 0
    if not own:
        awarded = DESIGNER_POINTS * qty
        points.award(d["owner_id"], "merch", awarded, f"Cineva a cumpărat {qty} × „{d['title']}”")
        notifications.notify(d["owner_id"], "points", "Cineva ți-a cumpărat designul",
                             f"{qty} × {p['name']} „{d['title']}”. Ai primit {awarded} de puncte.", link="/puncte")
    return {"order": _order_out(o, user), "balance": wallet.balance(user["id"]), "designer_points": awarded}


def _order_out(o: dict, user: dict) -> dict:
    keep = ("id", "code", "design_id", "title", "artist_name", "product", "product_name", "color", "size", "qty",
            "total", "artist_share", "pickup", "created_at", "simulated")
    return {**{k: o[k] for k in keep}, "image_url": f"/api/merch/designs/{o['design_id']}/image",
            "total_label": _lei(o["total"])}


def my_orders(user: dict) -> list[dict]:
    items = docstore.find(ORDERS, buyer_id=user["id"])
    return [_order_out(o, user) for o in sorted(items, key=lambda o: o["created_at"], reverse=True)]


# ------------------------------------------------ modelele de demo (galeria nu e goală pe o bază nouă)

# (cheia, artistul, ora din live, stilul, produsul, culoarea tricoului, culorile printului)
# Desenate de noi (SVG): doar numele artistului, festivalul și ora din live, fără sloganuri sau poze reale (#281).
DEMO_DESIGNS = [
    ("demo-irina", "luna-valcu", "22:14", "neon", "tricou", "negru", ("#ff3d9a", "#7b5cff", "#ffd23f")),
    ("demo-inna", "meduza", "23:52", "duotone", "tricou", "alb", ("#e63946", "#1d3557", "#f1c40f")),
    ("demo-phoenix", "faruri", "21:40", "grunge", "hanorac", "negru", ("#ff6b35", "#f7c548", "#ffffff")),
    ("demo-theo", "corali", "22:48", "halftone", "tricou", "nisip", ("#1f3a5a", "#ff3d9a", "#141414")),
    ("demo-dua", "dua-lipa", "23:05", "chrome", "hanorac", "ocean", ("#21d4fd", "#b721ff", "#fffb7d")),
    ("demo-garrix", "martin-garrix", "00:30", "poster", "tricou", "negru", ("#00f5d4", "#f15bb5", "#fee440")),
    ("demo-alternosfera", "nisip-si-sare", "20:55", "duotone", "tricou", "nisip", ("#7b2d26", "#141414", "#f2efe8")),
    ("demo-coldplay", "coldplay", "22:30", "neon", "hanorac", "negru", ("#ffd23f", "#21d4fd", "#ff3d9a")),
]


def _xml(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def _demo_svg(name: str, time: str, style: str, colors: tuple[str, str, str]) -> str:
    """Printul unui model de demo: 900×1200, fundal transparent, ca designurile salvate din browser."""
    a, b, c = colors
    title = _xml(name.upper())
    size = 150 if len(title) <= 8 else 118 if len(title) <= 12 else 92
    if style == "halftone":
        art = "".join(f'<circle cx="{x}" cy="{y}" r="{4 + ((x * 7 + y * 3) % 50) / 5:.1f}" fill="{b}"/>'
                      for x in range(190, 720, 34) for y in range(170, 640, 34)
                      if (x - 450) ** 2 + (y - 400) ** 2 < 230 ** 2)
    elif style == "grunge":
        art = (f'<path d="M180 620 L450 160 L720 620 Z" fill="none" stroke="{a}" stroke-width="34"/>'
               f'<path d="M290 620 L450 340 L610 620 Z" fill="{b}"/>'
               + "".join(f'<rect x="{150 + i * 61 % 600}" y="{180 + i * 97 % 440}" width="{20 + i % 4 * 18}" '
                         f'height="6" fill="#00000088"/>' for i in range(24)))
    elif style == "chrome":
        art = (f'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/>'
               f'<stop offset=".45" stop-color="{a}"/><stop offset=".55" stop-color="{b}"/>'
               f'<stop offset="1" stop-color="{c}"/></linearGradient></defs>'
               f'<circle cx="450" cy="400" r="240" fill="url(#g)"/>'
               + "".join(f'<rect x="200" y="{430 + i * 34}" width="500" height="{8 + i * 3}" fill="#00000055"/>'
                         for i in range(6)))
    elif style == "poster":
        art = (f'<rect x="170" y="150" width="560" height="500" fill="{a}"/>'
               f'<circle cx="450" cy="420" r="170" fill="{b}"/>'
               f'<path d="M170 650 L450 300 L730 650 Z" fill="{c}" opacity=".9"/>')
    elif style == "duotone":
        art = (f'<circle cx="450" cy="400" r="250" fill="{a}"/>'
               + "".join(f'<path d="M180 {470 + i * 38} q67 -30 135 0 t135 0 t135 0 t135 0" fill="none" '
                         f'stroke="{b}" stroke-width="14"/>' for i in range(5)))
    else:  # neon
        art = (f'<g fill="none" stroke-width="16"><circle cx="450" cy="400" r="240" stroke="{a}"/>'
               f'<circle cx="450" cy="400" r="180" stroke="{b}"/><circle cx="450" cy="400" r="120" stroke="{c}"/></g>'
               + "".join(f'<line x1="450" y1="400" x2="{450 + 330 * dx}" y2="{400 + 330 * dy}" stroke="{a}" '
                         f'stroke-width="6" opacity=".7"/>'
                         for dx, dy in ((1, 0), (-1, 0), (.7, -.7), (-.7, -.7), (0, -1))))
    font = "Anton, Impact, 'Arial Black', sans-serif"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">{art}'
            f'<text x="450" y="{790 + size // 3}" text-anchor="middle" font-family="{font}" font-size="{size}" '
            f'fill="{c}" stroke="{a}" stroke-width="4" paint-order="stroke">{title}</text>'
            f'<text x="450" y="960" text-anchor="middle" font-family="{font}" font-size="64" letter-spacing="10" '
            f'fill="{b}">NIBIRU 2027</text>'
            f'<text x="450" y="1040" text-anchor="middle" font-family="sans-serif" font-size="38" letter-spacing="6" '
            f'fill="{a}">LIVE · {time}</text></svg>')


def seed_demo(owner_id: int) -> int:
    """Pune în galerie modelele de demo (aprobate, ca alese de artist). Sigur la rulări repetate: nu le dublează.
    Întoarce câte modele noi a pus."""
    added = 0
    base = _now() - timedelta(hours=len(DEMO_DESIGNS))
    for i, (key, slug, time, style, product, color, colors) in enumerate(DEMO_DESIGNS):
        artist = store.artists.get(slug)
        if not artist or docstore.get(DESIGNS, key):
            continue
        svg = _demo_svg(artist["name"], time, style, colors)
        when = _iso(base + timedelta(hours=i))
        docstore.put(DESIGNS, key, {
            "id": key, "owner_id": owner_id, "designer": "WAVEZ AI", "demo": True,
            "artist_slug": slug, "artist_name": artist["name"], "title": f"{artist['name']} · Live {time}",
            "text": artist["name"], "style": style, "product": product, "color": color,
            "mime": "image/svg+xml", "image": base64.b64encode(svg.encode("utf-8")).decode("ascii"),
            "status": "public", "sales": 0, "created_at": when, "updated_at": when, "reviewed_at": when,
        })
        added += 1
    return added
