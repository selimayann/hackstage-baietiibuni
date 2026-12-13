"""Owner: Robert. Autobuzele din pagina „Drum” (#276): liniile și cursele, autobuzele live, „Modul șofer”.

Fișier pus de Ayan doar ca routerul să fie deja înregistrat în main.py (prefix `/api`); rutele le scrie Robert aici.
Ce are la îndemână din nucleu e în docs/API_CONTRACT.md, „Autobuze”: `app.core.bus` (prețuri, locuri ocupate,
biletul cu cursă și loc, urcarea cu QR, pozițiile) și `auth.require_role("driver")` pentru rutele șoferului.
Limitele din ratelimit.py sunt deja puse pe `POST /api/bus/position` și `POST /api/bus/scan`.
"""
from fastapi import APIRouter

router = APIRouter(tags=["buses"])
