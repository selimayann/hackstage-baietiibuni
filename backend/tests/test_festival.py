"""Owner: Onete. Aglomerația simulată: avertizarea vine cu 30 de minute înainte, nu după."""
import math

import pytest

from app.festival import store
from tests.test_wavez import with_role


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


def test_vizitatorii_nu_vad_estimarea(client, at):
    live = client.get("/api/live").json()
    assert len(live["zones"]) == 6 and "forecast_density" not in live["zones"][0]


def test_doar_organizatorul_porneste_scenarii_si_primeste_notificarea(client, at):
    body = {"scenario": "surge"}
    assert client.get("/api/organizer/live").status_code == 401
    assert client.post("/api/organizer/simulate", json=body).status_code == 401
    fan, _ = with_role("fan")
    assert fan.get("/api/organizer/live").status_code == 403
    assert fan.post("/api/organizer/simulate", json=body).status_code == 403

    organizer, _ = with_role("organizer")
    assert organizer.post("/api/organizer/simulate", json={"scenario": "x"}).status_code == 422
    assert organizer.post("/api/organizer/simulate", json=body).status_code == 200
    for _ in range(20):
        at(1)
        status = organizer.get("/api/organizer/live").json()
    assert "forecast_level" in status["zones"][0] and status["alerts"][0]["severity"] == "critical"
    notes = [n for n in organizer.get("/api/me/notifications").json() if "fața scenei" in n["title"]]
    assert len(notes) == 1 and notes[0]["kind"] == "safety" and notes[0]["link"] == "/organizator"


def test_harta_desenata_are_toate_locurile(client):
    places = client.get("/api/places").json()
    at = {p["slug"]: (p["map_xy"][0] * 10, p["map_xy"][1] * 6.4) for p in places}  # în pixelii desenului, 1000 × 640
    assert all(15 <= x <= 985 and 15 <= y <= 625 for x, y in at.values())
    slugs = list(at)
    for i, a in enumerate(slugs):
        for b in slugs[:i]:
            # standurile apar de la zoom 1,7 în sus; la zoom maxim, două vecine rămân la cel puțin 24 px
            assert math.dist(at[a], at[b]) * 4.2 * 0.76 >= 24, (a, b)


def test_autobuzul_se_cumpara_prin_cos_si_scade_locurile(client, cart):
    trips = client.get("/api/transport/trips", params={"date": "2027-07-16", "from": "Constanța"}).json()
    assert [t["departs_at"][11:16] for t in trips] == ["10:00", "14:30", "16:45"]
    trip = next(t for t in trips if t["seats_left"] >= 4)
    assert trip["arrives_at"] > trip["departs_at"] and trip["product"]["kind"] == "transport"

    def add(qty):
        return client.post(f"/api/cart/{cart}/items", json={"sku": trip["product"]["sku"], "qty": qty, "selection": trip["selection"]})

    r = add(3)
    assert r.status_code == 200 and r.json()["items"][0]["line_total"] == 3 * trip["product"]["price_total"]
    after = client.get("/api/transport/trips", params={"date": "2027-07-16"}).json()
    assert next(t for t in after if t["id"] == trip["id"])["seats_left"] == trip["seats_left"] - 3
    assert len(after) == 12
    r = client.post(f"/api/cart/{cart}/items", json={"sku": trip["product"]["sku"], "qty": 1, "selection": {"date": "2027-07-16", "time": "11:11"}})
    assert r.status_code == 400  # oră fără cursă


def test_nu_se_vand_mai_multe_locuri_decat_are_cursa(client, cart):
    trips = client.get("/api/transport/trips", params={"date": "2027-07-13"}).json()
    trip = min((t for t in trips if 0 < t["seats_left"] < 20), key=lambda t: t["seats_left"])
    body = {"sku": trip["product"]["sku"], "qty": trip["seats_left"] + 1, "selection": trip["selection"]}
    assert client.post(f"/api/cart/{cart}/items", json=body).status_code == 409


def test_cazarea_verificata_spune_ce_s_a_verificat(client):
    places = client.get("/api/lodging").json()
    assert len(places) == 6 and places[0]["verified"] and not places[-1]["verified"]
    assert all(len(p["verified_checks"]) >= 4 for p in places if p["verified"])


def test_zonele_au_raza_si_aglomeratia_din_live(client, at):
    at(10)
    zones = client.get("/api/zones").json()
    assert len(zones) == 6 and all(z["planet"] == "valuri" and z["radius_m"] > 0 for z in zones)
    assert client.get("/api/zones?planet=valuri").json() == zones
    store.simulate("surge")
    at(60)
    level = {z["slug"]: z["level"] for z in client.get("/api/zones").json()}
    assert level == {z["slug"]: z["level"] for z in client.get("/api/live").json()["zones"]}
    assert level["fata-scenei"] == "danger"
    assert client.get("/api/zones?planet=nu-exista").json() == []


def test_un_punct_gps_cade_intr_o_singura_zona():
    zones = store._all_zones()
    assert len({z["slug"] for z in zones}) == len(zones)
    for i, a in enumerate(zones):
        assert 0 <= a["x"] <= 100 and 0 <= a["y"] <= 100
        for b in zones[i + 1:]:
            if a["planet"] == b["planet"]:
                east = (a["lng"] - b["lng"]) * 111_195 * math.cos(math.radians(a["lat"]))
                assert math.hypot((a["lat"] - b["lat"]) * 111_195, east) >= a["radius_m"] + b["radius_m"], (a["slug"], b["slug"])


@pytest.mark.parametrize("planet", ["zenit", "brumar", "amurg", "crivat"])
def test_celelalte_planete_au_zonele_lor(client, planet):
    zones = client.get(f"/api/zones?planet={planet}").json()
    assert len(zones) >= 3 and all(z["slug"].startswith(f"{planet}-") for z in zones)
    assert not {z["slug"] for z in zones} & {z["slug"] for z in client.get("/api/live").json()["zones"]}


def test_fiecare_eveniment_are_pagina_locatiei(client):
    for slug in {e["location_slug"] for e in client.get("/api/events").json()}:
        assert client.get(f"/api/locations/{slug}").status_code == 200, slug
