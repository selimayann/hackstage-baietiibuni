"""Owner: Ayan. Limită de request-uri pe IP, ținută în memorie (un singur proces de backend).

Protejează login-ul și codurile OTP de ghicit, iar asistentul AI de consum (fiecare mesaj costă la Anthropic).
"""
from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse

# (prefix de cale, metode, request-uri, fereastră în secunde). Prima regulă care se potrivește câștigă.
RULES: list[tuple[str, tuple[str, ...], int, int]] = [
    ("/api/auth/login", ("POST",), 10, 60),
    ("/api/auth/register", ("POST",), 5, 60),
    ("/api/auth/verify", ("POST",), 10, 60),
    ("/api/auth/resend", ("POST",), 5, 60),
    ("/api/auth/password", ("POST",), 5, 60),
    ("/api/assistant", ("POST",), 15, 60),
    # rutele studioului și moderarea apelează tot Claude: fiecare cerere costă (#62)
    ("/api/studio/broadcast", ("POST",), 5, 60),
    ("/api/studio/insights", ("GET",), 10, 60),
    ("/api/moderation/check", ("POST",), 30, 60),
    ("/api/family/join", ("POST",), 10, 60),      # codul de familie are 6 caractere: nu-l lăsăm ghicit
    ("/api/referral/claim", ("POST",), 10, 60),
    ("/api/resale", ("POST", "DELETE"), 20, 60),   # anunțuri și cumpărări din revânzare
    ("/rest/v1/gate_events", ("POST",), 120, 60),  # poarta (ESP32) trimite de pe un singur IP
    ("/api/checkout", ("POST",), 20, 60),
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


def reset() -> None:
    with _lock:
        _hits.clear()


def check(request: Request) -> JSONResponse | None:
    """Întoarce răspunsul 429 dacă s-a depășit limita, altfel None."""
    if not enabled() or request.url.path == "/api/health":
        return None
    path, method = request.url.path, request.method
    rule = next((r for r in RULES if path.startswith(r[0]) and method in r[1]), None)
    if not rule:
        return None
    prefix, _, limit, window = rule
    now = time.monotonic()
    with _lock:
        q = _hits[(client_ip(request), prefix)]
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
