"""Owner: Ayan. Limită de request-uri pe IP, ținută în memorie (un singur proces de backend).

Protejează login-ul și codurile OTP de ghicit, iar asistentul AI de consum (fiecare mesaj costă la Anthropic).
"""
from __future__ import annotations

import os
import re
import threading
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse

# (cale, metode, request-uri, fereastră în secunde). Prima regulă care se potrivește câștigă.
# Calea e un prefix, sau un tipar re.compile(...) pentru rutele cu id la mijloc.
RULES: list[tuple[str | re.Pattern, tuple[str, ...], int, int]] = [
    ("/api/auth/login", ("POST",), 10, 60),
    ("/api/demo/login", ("POST",), 20, 60),
    ("/api/auth/register", ("POST",), 5, 60),
    ("/api/auth/verify", ("POST",), 10, 60),
    ("/api/auth/resend", ("POST",), 5, 60),
    ("/api/auth/password", ("POST",), 5, 60),
    ("/api/assistant", ("POST",), 15, 60),
    # rutele studioului și moderarea apelează tot Claude: fiecare cerere costă (#62)
    ("/api/studio/broadcast", ("POST",), 5, 60),
    ("/api/studio/insights", ("GET",), 10, 60),
    ("/api/studio/summary", ("GET",), 10, 60),
    ("/api/moderation/check", ("POST",), 30, 60),
    # comunitatea (Robert): comentariile, clipurile și postările artistului trec prin moderarea AI (#91)
    (re.compile(r"^/api/posts/[^/]+/comments/?$"), ("POST",), 20, 60),
    ("/api/clips", ("POST",), 10, 60),
    ("/api/viral/clips", ("POST",), 6, 600),     # TikTok + verificarea cu Claude: fiecare trimitere costă
    ("/api/social/tiktok/sync", ("POST",), 6, 600),  # fiecare clip nou găsit trece prin Claude
    (re.compile(r"^/api/artists/[^/]+/posts/?$"), ("POST",), 10, 60),  # anunță toți urmăritorii
    ("/api/artists/", ("POST",), 30, 60),                               # urmărire și vot
    ("/api/family/join", ("POST",), 10, 60),      # codul de familie are 6 caractere: nu-l lăsăm ghicit
    ("/api/family/sos", ("POST",), 6, 60),        # fiecare cerere de ajutor trimite o alertă părinților
    (re.compile(r"^/api/family/\d+/call$"), ("POST",), 6, 60),   # „vino la mine” trimite o notificare copilului
    ("/api/referral/claim", ("POST",), 10, 60),
    ("/api/groups/join", ("POST",), 10, 60),         # codul de grup are 6 caractere: nu-l lăsăm ghicit
    ("/api/groups", ("POST", "PUT", "DELETE"), 30, 60),
    ("/api/me/discounts/ask", ("POST",), 10, 60),
    ("/api/organizer/planets", ("POST", "PATCH", "DELETE"), 30, 60),   # editorul de planete
    ("/api/location/sightings", ("POST",), 60, 60),  # telefonul care aude coduri prin Bluetooth
    ("/api/me/location", ("POST", "PUT"), 60, 60),
    ("/rest/v1/zone_sightings", ("POST",), 240, 60), # plăcile puse în zone
    ("/api/wallet/band-pay", ("POST",), 120, 60),    # cititoarele de la standuri
    ("/api/resale", ("POST", "DELETE"), 20, 60),   # anunțuri și cumpărări din revânzare
    ("/rest/v1/gate_events", ("POST",), 120, 60),  # poarta (ESP32) trimite de pe un singur IP
    ("/api/checkout", ("POST",), 20, 60),
    # merch (Ayan): analiza pozei apelează Claude cu o imagine; designurile și comenzile scriu în baza de date
    ("/api/merch/analyze", ("POST",), 6, 60),
    ("/api/merch/check-frames", ("POST",), 6, 60),   # un apel Claude cu până la 8 cadre, o dată pe moment
    ("/api/merch/stylize", ("POST",), 3, 60),   # OpenAI, cea mai scumpă cerere
    ("/api/merch/designs", ("POST", "DELETE"), 20, 60),
    ("/api/merch/orders", ("POST",), 15, 60),
    # conturile de șofer (Ayan): linkul de intrare nu se lasă ghicit
    ("/api/auth/driver-link", ("POST",), 10, 60),
    ("/api/organizer/drivers", ("POST", "PATCH", "DELETE"), 30, 60),
    # drumul cu mașina (Ayan): verificarea șoferului trimite două documente la Claude
    ("/api/carpool/driver/", ("POST",), 4, 60),
    (re.compile(r"^/api/carpool/rides/[^/]+/board$"), ("POST",), 12, 60),   # codul de urcare are 4 cifre: nu-l lăsăm ghicit
    ("/api/carpool/", ("POST", "DELETE"), 30, 60),
    # autobuzele (Robert, #276): telefonul șoferului își trimite locul la 5 secunde; scanerul de la urcare
    ("/api/bus/position", ("POST",), 30, 60),
    ("/api/bus/scan", ("POST",), 60, 60),
    ("/api/", ("GET", "POST", "PATCH", "PUT", "DELETE"), 600, 60),
]

_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_lock = threading.Lock()


def enabled() -> bool:
    return os.environ.get("RATE_LIMIT", "1") != "0"


def client_ip(request: Request) -> str:
    # Antetele cu IP le poate trimite și clientul, deci credem UNUL singur: cel pe care proxy-ul nostru îl
    # suprascrie (TRUSTED_IP_HEADER). În docker compose: x-real-ip (pus de nginx). Pe Render: cf-connecting-ip
    # (pus de Cloudflare, care respinge cererile ce îl trimit de mână). Fără setare: adresa conexiunii.
    header = os.environ.get("TRUSTED_IP_HEADER", "").strip().lower()
    if header:
        value = request.headers.get(header, "").strip()
        if header == "x-forwarded-for":  # doar ultimele intrări sunt adăugate de proxy-urile noastre
            parts = [p.strip() for p in value.split(",") if p.strip()]
            try:
                hops = max(1, int(os.environ.get("TRUSTED_PROXY_HOPS", "1")))
            except ValueError:
                hops = 1
            value = parts[-hops] if len(parts) >= hops else ""
        if value:
            return value
    return request.client.host if request.client else "necunoscut"


def _matches(pattern: str | re.Pattern, path: str) -> bool:
    return path.startswith(pattern) if isinstance(pattern, str) else bool(pattern.match(path))


def reset() -> None:
    with _lock:
        _hits.clear()


def check(request: Request) -> JSONResponse | None:
    """Întoarce răspunsul 429 dacă s-a depășit limita, altfel None."""
    if not enabled() or request.url.path == "/api/health":
        return None
    path, method = request.url.path, request.method
    rule = next((r for r in RULES if method in r[1] and _matches(r[0], path)), None)
    if not rule:
        return None
    pattern, _, limit, window = rule
    bucket = pattern if isinstance(pattern, str) else pattern.pattern  # un contor pe regulă, nu pe postare
    now = time.monotonic()
    with _lock:
        q = _hits[(client_ip(request), bucket)]
        while q and now - q[0] >= window:
            q.popleft()
        if len(q) >= limit:
            wait = max(1, int(window - (now - q[0])) + 1)
            return JSONResponse(
                {"detail": f"Prea multe cereri într-un timp scurt. Încearcă din nou peste {wait} secunde."},
                status_code=429, headers={"Retry-After": str(wait)},
            )
        q.append(now)
        if len(_hits) > 20000:  # nu lăsăm memoria să crească la nesfârșit
            for k in [k for k, v in _hits.items() if not v or now - v[-1] >= 120]:
                del _hits[k]
    return None
