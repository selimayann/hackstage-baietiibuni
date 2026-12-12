"""Owner: Onete. Aglomerația simulată: avertizarea vine cu 30 de minute înainte, nu după."""
import math

import pytest

from app.festival import store


@pytest.fixture
def at(monkeypatch):
    clock = {"s": 100_000.0}
    monkeypatch.setattr(store, "_clock", lambda: clock["s"])
    for state in (store._phases, store._active, store._notified):
        state.clear()

    def forward(minutes):
        clock["s"] += minutes * 60 / store.SPEED
    yield forward
    for state in (store._phases, store._active, store._notified):
        state.clear()


def zone(status, slug):
    return next(z for z in status["zones"] if z["slug"] == slug)


def test_normal_e_linistit(at):
    for _ in range(240):
        at(1)
        assert store.organizer_status()["alerts"] == []


def test_surge_avertizeaza_cu_30_de_minute_inainte(at, monkeypatch):
    sent = []
    monkeypatch.setattr(store, "_notify", sent.append)
    at(10)
    store.simulate("surge")
    warned = danger = None
    for m in range(1, 70):
        at(1)
        s = store.organizer_status()
        if s["alerts"] and warned is None:
            warned = m
            assert s["alerts"][0]["severity"] == "critical"
            assert s["alerts"][0]["zone_slug"] == "fata-scenei"
            assert zone(s, "fata-scenei")["level"] in ("ok", "busy")
        if zone(s, "fata-scenei")["level"] == "danger" and danger is None:
            danger = m
    assert warned and danger and 24 <= danger - warned <= 36, (warned, danger)
    assert len(sent) == 1  # o singură notificare


def test_canicula_si_revenire(at):
    at(10)
    store.simulate("heat")
    at(6)
    alerts = store.organizer_status()["alerts"]
    assert [(a["kind"], a["severity"]) for a in alerts] == [("heat", "warning")]
    at(40)
    assert store.organizer_status()["alerts"][0]["severity"] == "critical"
    assert "Bea apă" in store.live_status()["alerts"][0]["body"]
    store.simulate("normal")
    at(60)
    s = store.organizer_status()
    assert s["alerts"] == [] and s["temperature_c"] == 29


def test_rute(client, at):
    live = client.get("/api/live").json()
    assert len(live["zones"]) == 6 and "forecast_density" not in live["zones"][0]
    if not store_has_roles():
        assert client.post("/api/organizer/simulate", json={"scenario": "surge"}).status_code == 200
        assert "forecast_level" in client.get("/api/organizer/live").json()["zones"][0]
        assert client.post("/api/organizer/simulate", json={"scenario": "x"}).status_code == 422
    else:
        assert client.get("/api/organizer/live").status_code == 401


def test_harta_desenata_are_toate_locurile(client):
    places = client.get("/api/places").json()
    at = {p["slug"]: (p["map_xy"][0] * 10, p["map_xy"][1] * 6.4) for p in places}  # în pixelii desenului, 1000 × 640
    assert all(30 <= x <= 970 and 30 <= y <= 610 for x, y in at.values())
    slugs = list(at)
    for i, a in enumerate(slugs):
        for b in slugs[:i]:
            assert math.dist(at[a], at[b]) >= 50, (a, b)  # pe telefon rămân la 38 px, iar pinii au 32


def store_has_roles():
    from app.core import auth
    return hasattr(auth, "require_role")
