"""Owner: Ayan. Testele rulează pe o bază goală: SQLite în memorie, sau TEST_DATABASE_URL (PostgreSQL în CI)."""
import os

os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite://")
os.environ["OTP_DEMO"] = "1"
os.environ["DEMO_SEED"] = "0"  # #283: conturile demo se mută singure prin zone și strică numărătorile din teste
os.environ.setdefault("TICKET_SECRET", "secret-de-test")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core import ratelimit  # noqa: E402
from app.main import app  # noqa: E402

# Cheile de pe calculatorul omului (.env) nu intră în teste: niciun test nu sună la un serviciu plătit.
# Un test care are nevoie de o cheie și-o pune singur, falsă (monkeypatch.setenv).
for _key in ("ELEVENLABS_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"):
    os.environ.pop(_key, None)

CONTACT = {"email": "vizitator@exemplu.ro", "first_name": "Ion", "last_name": "Popescu", "phone": "0712345678"}


@pytest.fixture(autouse=True)
def _fara_limita_intre_teste():
    ratelimit.reset()
    yield


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def cart(client):
    return client.post("/api/cart").json()["id"]


def make_user(client, email, password="parola123"):
    r = client.post("/api/auth/register", json={
        "email": email, "password": password, "first_name": "Ana", "last_name": "Pop", "phone": "0712345678"})
    assert r.status_code == 200, r.text
    r = client.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]})
    assert r.status_code == 200, r.text
    return r.json()["user"]


def pay(client, cart_id, **extra):
    body = {"contact": CONTACT, "accept_terms": True, "payment_method": "mock_card", **extra}
    return client.post(f"/api/checkout/{cart_id}", json=body)


def tok(order):
    """Antetul cu tokenul comenzii: dovada că ești cumpărătorul."""
    return {"X-Order-Token": order["access_token"]}
