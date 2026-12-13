# Owner: Ayan (fișier comun: toate routerele sunt deja înregistrate, nu mai e nevoie să-l editeze nimeni).
import mimetypes
from contextlib import asynccontextmanager
import os
from pathlib import Path

from dotenv import dotenv_values, load_dotenv

load_dotenv()
# și `.env` din rădăcina proiectului (acolo pune cheia `npx @elevenlabs/cli onboard init`): doar pentru variabilele
# care lipsesc sau sunt goale în backend/.env. În imaginea Docker fișierul nu există și nu se întâmplă nimic.
for _k, _v in dotenv_values(Path(__file__).resolve().parents[2] / ".env").items():
    if _v and not os.environ.get(_k):
        os.environ[_k] = _v

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import FileResponse, JSONResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

from app.core import demo, ratelimit  # noqa: E402
from app.core.errors import CoreError  # noqa: E402
from app.routers import assistant, auth, bookings, cart, catalog, checkout, content, places, tickets  # noqa: E402
from app.routers import community, family, festival, loyalty, market, studio, wallet  # noqa: E402  (WAVEZ)
from app.routers import buses, carpool, discounts, location  # noqa: E402  (WAVEZ 2; buses: Robert, #276)

@asynccontextmanager
async def _lifespan(_app):
    """#210: prognoza de aglomerație trimite singură oferte spre zonele libere (app/core/crowdflow.py).
    CROWDFLOW=0 în .env o oprește. Testele n-o pornesc (nu folosesc TestClient ca context)."""
    if os.environ.get("CROWDFLOW", "1") != "0":
        from app.core import crowdflow

        crowdflow.start()
    from app.core import viral  # clipurile virale: views-urile de pe TikTok la 30 s (VIRAL_POLL_SECONDS=0 oprește)

    viral.start()
    yield


app = FastAPI(title="API", description="Proiect de hackathon. Date fictive, plăți simulate.", lifespan=_lifespan)



@app.exception_handler(CoreError)
def core_error(_: Request, exc: CoreError) -> JSONResponse:
    return JSONResponse({"detail": exc.message}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Contractul cere {"detail": "mesaj în română"}; dăm primul mesaj, lizibil, plus lista completă în `errors`."""
    errs = exc.errors()
    first = errs[0] if errs else {}
    msg = str(first.get("msg", ""))
    if msg.startswith("Value error, "):
        msg = msg.removeprefix("Value error, ")
    else:
        field = ".".join(str(p) for p in first.get("loc", []) if p not in ("body", "query", "path"))
        msg = f"Câmpul „{field}” lipsește sau nu e valid." if field else "Datele trimise nu sunt valide."
    return JSONResponse({"detail": msg, "errors": jsonable(errs)}, status_code=422)


def jsonable(errs: list) -> list:
    return [{"loc": list(e.get("loc", [])), "msg": str(e.get("msg", ""))} for e in errs]


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    return ratelimit.check(request) or await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (catalog, cart, checkout, tickets, auth, places, bookings, content, assistant,
               community, family, festival, loyalty, market, studio, wallet, discounts, location, carpool, buses):
    app.include_router(module.router, prefix="/api")


app.include_router(family.gate_router)  # poarta (ESP32): /rest/v1/gate_events, în afara /api
app.include_router(location.gate_router)  # punctele de zonă (ESP32): /rest/v1/zone_sightings

try:  # conturile de demo (doar cu DEMO_SEED=1 și DEMO_PASSWORD); o problemă aici nu oprește pornirea
    demo.seed()
except Exception as exc:  # noqa: BLE001
    print(f"[demo] conturile demo nu au putut fi pregatite: {type(exc).__name__}")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


def _entry() -> str | None:
    """Scriptul principal al build-ului de frontend servit de aici (se schimbă la fiecare deploy)."""
    import re

    root = os.environ.get("STATIC_DIR")
    try:
        html = (Path(root) / "index.html").read_text(encoding="utf-8") if root else ""
    except OSError:
        return None
    m = re.search(r"/assets/index-[A-Za-z0-9_-]+\.js", html)
    return m.group(0) if m else None


_ENTRY = _entry()


@app.get("/api/version")
def version() -> JSONResponse:
    """Versiunea publicată a aplicației (`src/state/newVersion.ts`): un tab rămas pe alta se reîncarcă singur.
    `entry` e null când frontend-ul nu e servit de aici (dev cu Vite, docker compose cu nginx)."""
    return JSONResponse({"entry": _ENTRY}, headers={"Cache-Control": "no-store"})


# ------------------------------------------------ deploy într-un singur container
# Local, aplicația e servită de Vite (dev) sau de nginx (docker compose). La deploy (Dockerfile din rădăcină),
# STATIC_DIR arată spre build-ul de frontend și îl servim de aici, cu index.html pentru orice rută de pagină.
mimetypes.add_type("application/manifest+json", ".webmanifest")
class ImmutableStatic(StaticFiles):
    """#299: /assets/* au hash în nume și nu se schimbă niciodată: browserul le ține un an (ca nginx.conf local)."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


_static = Path(os.environ.get("STATIC_DIR", "")) if os.environ.get("STATIC_DIR") else None
if _static and (_static / "index.html").is_file():
    _root = _static.resolve()
    if (_root / "assets").is_dir():
        app.mount("/assets", ImmutableStatic(directory=_root / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path == "api" or path.startswith("api/"):
            return JSONResponse({"detail": "Ruta nu există."}, status_code=404)
        file = (_root / path).resolve()
        if path and file.is_file() and _root in file.parents:
            return FileResponse(file)
        return FileResponse(_root / "index.html", headers={"Cache-Control": "no-cache"})

