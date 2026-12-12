# Owner: Ayan (fișier comun: toate routerele sunt deja înregistrate, nu mai e nevoie să-l editeze nimeni).
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

from app.routers import assistant, bookings, cart, catalog, checkout, content, places, tickets  # noqa: E402

app = FastAPI(title="VALURI API", description="Proiect de hackathon. Date fictive, plăți simulate.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (catalog, cart, checkout, tickets, places, bookings, content, assistant):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}
