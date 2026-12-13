"""Owner: Onete. Aglomerația simulată: avertizarea vine cu 30 de minute înainte, nu după."""
import math

import pytest

from app.content import store as content
from app.core import db, discounts
from app.core.errors import CoreError
from app.core.store import store as core
from app.festival import gates, stands, store
from tests.test_wavez import with_role


@pytest.fixture
def at(monkeypatch):
    clock = {"s": 100_000.0}
    monkeypatch.setattr(store, "_clock", lambda: clock["s"])
    for state in (store._phases, store._active, store._notified, gates._cache):
        state.clear()

    def forward(minutes):
        clock["s"] += minutes * 60 / store.SPEED
    yield forward
    for state in (store._phases, store._active, store._notified, gates._cache):
        state.clear()


def zone(status, slug):
    return next(z for z in status["zones"] if z["slug"] == slug)


def test_normal_e_linistit(at):
    for _ in range(240):
        at(1)
        s = store.organizer_status()
        assert s["alerts"] == [] and s["offers"] == []


def test_surge_avertizeaza_cu_30_de_minute_inainte(at, monkeypatch):
    sent = []
    monkeypatch.setattr(store, "_notify", sent.append)
    monkeypatch.setattr(store, "OFFER_MAX", 0)  # aici măsurăm doar estimarea, fără ce facem noi ca să oprim creșterea
    at(10)
    store.simulate("surge")
    warned = danger = None
    for m in range(1, 70):
        at(1)
        s = store.organizer_status()
        if warned is None and any(a["zone_slug"] == "fata-scenei" for a in s["alerts"]):
            warned = m
            assert s["alerts"][0]["severity"] == "critical"  # înaintea cozii de la poartă
            assert zone(s, "fata-scenei")["level"] in ("ok", "busy")
        if zone(s, "fata-scenei")["level"] == "danger" and danger is None:
            danger = m
    assert warned and danger and 24 <= danger - warned <= 36, (warned, danger)
    assert sorted(a["id"] for a in sent) == ["crowd-fata-scenei", "gate-poarta-vest"]  # câte o singură notificare


def surge(at, minutes):
    """Pornește „surge” și întoarce starea din fiecare minut."""
    at(10)
    store.simulate("surge")
    return [(at(1), store.organizer_status())[1] for _ in range(minutes)]


def gate(status, slug="poarta-vest"):
    return next(g for g in status["gates"] if g["slug"] == slug)


def test_coada_de_la_poarta_se_anunta_inainte_sa_se_faca(at):
    history = surge(at, 60)
    warned = next(i for i, s in enumerate(history) if any(a["id"] == "gate-poarta-vest" for a in s["alerts"]))
    queued = next(i for i, s in enumerate(history) if gate(s)["wait_minutes"] >= gates.QUEUE)
    assert queued - warned >= 10, (warned, queued)
    alert = next(a for a in history[warned]["alerts"] if a["id"] == "gate-poarta-vest")
    assert "autobuze ajung la" in alert["body"] and "Deschide încă" in alert["body"] and "Poarta de acces 2 e liberă" in alert["body"]
    assert gate(history[warned])["better"] == "poarta-sud"
    assert all(gate(s, "poarta-sud")["wait_minutes"] < gates.FREE for s in history)  # nu mutăm coada dincolo
    assert max(gate(s)["wait_minutes"] for s in history) <= 25
    # autobuzul sosit deodată nu se prelungește în viitor, ca și cum ar tot veni
    assert max(gate(s)["forecast_minutes"] for s in history) <= 35
    assert not any(a["id"].startswith("gate-") for a in history[-1]["alerts"])


def test_vizitatorii_afla_de_coada_si_de_poarta_libera(client, at):
    surge(at, 4)
    live = client.get("/api/live").json()
    alert = next(a for a in live["alerts"] if a["zone_slug"] == "poarta-vest")
    assert alert["title"] == "La Poarta de acces 1 se face coadă în 15 minute" and "Poarta de acces 2 e liberă" in alert["body"]
    assert "Poarta 1" in gate(live)["aliases"] and "queue" not in gate(live)
    assert "offers" not in live and "to_enter" not in live


def test_oferta_indoaie_curba(at):
    history = surge(at, 45)
    first = next(s for s in history if s["offers"])
    offer = first["offers"][0]
    assert offer["from_zone"] == "fata-scenei" and offer["to_zone"] in store._food_zones() and offer["active"]
    assert offer["percent"] == min(20, discounts.settings()["max_percent"])
    assert zone(first, "fata-scenei")["density"] < store.CROWDED  # pornește înainte să fie aglomerat
    last = history[-1]
    assert last["offers"][0]["density"] < last["offers"][0]["density_without"] - 0.15
    assert all(zone(s, "fata-scenei")["level"] != "danger" for s in history)
    assert all(z["level"] in ("ok", "busy") for s in history for z in s["zones"] if z["slug"] != "fata-scenei")
    curve = last["offers"][0]["curve"]
    assert curve[0]["density"] == curve[0]["density_without"] and curve[-1]["density"] < curve[-1]["density_without"]
    for s in history:
        assert sum(o["active"] for o in s["offers"]) <= 1 and len(s["offers"]) <= store.OFFER_MAX


@pytest.mark.parametrize("start", range(0, 26, 2))  # du-te-vino-ul simulat depinde de minutul la care apeși butonul
def test_avertizarea_de_zona_nu_clipeste(at, start):
    at(start)
    lit = [any(a["id"] == "crowd-fata-scenei" for a in s["alerts"]) for s in surge(at, 60)]
    first = lit.index(True)
    assert first <= 13 and all(lit[first:first + store.CROWD_HOLD]), (first, lit)
    store.simulate("normal")  # butonul „normal” o stinge imediat
    at(1)
    assert not any(a["id"] == "crowd-fata-scenei" for a in store.organizer_status()["alerts"])


def test_fara_reduceri_pornite_nu_pleaca_nicio_oferta(at, monkeypatch):
    monkeypatch.setattr(discounts, "settings", lambda: {"enabled": False, "max_percent": 15})
    assert not any(s["offers"] for s in surge(at, 30))


def test_scanarile_si_biletele_reale_intra_in_prognoza(at):
    from datetime import datetime, timezone

    today = datetime.now(gates.TZ).date().isoformat()
    sku = next(s for s, p in core.products.items() if p.get("event_slug") == "valuri-festival-2027" and p["kind"] == "ticket")
    before, scans = gates._load_tickets_and_scans()
    order = {"number": "PORTI-1", "email": "a@b.ro", "created_at": datetime.now(timezone.utc), "grand_total": 0, "data": {}}
    with core.engine.begin() as conn:
        conn.execute(db.orders.insert().values(**order))
        for i, day in enumerate([today, f"2020-01-01 – {today}", "2020-01-01"]):  # al treilea bilet e pentru altă zi
            conn.execute(db.tickets.insert().values(code=f"PORTI-{i}", order_number="PORTI-1", sku=sku, status="valid", valid_on=day))
    try:
        assert gates._load_tickets_and_scans()[0] == before + 2
        with core.engine.begin() as conn:
            conn.execute(db.gate_events.insert().values(
                created_at=datetime.now(timezone.utc), fan_name="Test Porti", event="intrat", gate="Poarta 1"))
        left, recent = gates._load_tickets_and_scans()
        assert left == before + 1 and recent["poarta-vest"] == scans.get("poarta-vest", 0) + 1
    finally:
        with core.engine.begin() as conn:
            conn.execute(db.gate_events.delete().where(db.gate_events.c.fan_name == "Test Porti"))
            conn.execute(db.tickets.delete().where(db.tickets.c.order_number == "PORTI-1"))
            conn.execute(db.orders.delete().where(db.orders.c.number == "PORTI-1"))


def test_autobuzele_reale_se_vad_in_prognoza(at):
    at(10)
    t = store._now()
    phase = store._phase(t)
    real = {"to_enter": 0, "scans": {}, "buses": [{"minutes": 8.0, "count": 1, "people": 400}]}
    north = next(g for g in gates.measure(phase, phase, t, store.WINDOW, real) if g["slug"] == "poarta-vest")
    assert north["forecast_minutes"] >= 10 and north["buses"][0]["minutes"] == 8


def test_portile_sunt_locuri_de_pe_harta(client):
    places = {p["slug"] for p in client.get("/api/places").json()}
    assert {g["slug"] for g in gates.all_gates()} <= places and gates.find("poarta 1")["slug"] == "poarta-vest"


def test_canicula_si_revenire(at):
    at(10)
    store.simulate("heat")
    at(2)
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
    severities = set()
    for _ in range(20):
        at(1)
        status = organizer.get("/api/organizer/live").json()
        severities |= {a["severity"] for a in status["alerts"]}
    assert "forecast_level" in status["zones"][0] and "critical" in severities
    assert status["offers"] and status["gates"][0]["buses"] is not None and status["to_enter"] >= gates.SIM_TO_ENTER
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


def test_standurile_exista_pe_harta_si_au_coada(client, at):
    data = client.get("/api/stands").json()
    places = {p["slug"]: p for p in client.get("/api/places").json()}
    assert {s["slug"] for s in data["stands"]} <= set(places)
    assert set(content.list_products()[0]["stands"]) <= {s["slug"] for s in data["stands"]}
    assert all("now" not in p for p in places.values())  # telefonul ține locurile minte, coada nu
    assert places["shaormeria-baneasa"]["description"] == "Shaorma."
    assert "now" in next(p for p in content.list_places("mancare") if p["slug"] == "shaormeria-baneasa")


@pytest.mark.parametrize("text,slug", [
    ("vreau o shaormă", "shaorma"), ("niște mici", "mici"), ("Apă plată", "apa"), ("ceva dulce", "dulciuri"), ("pneuri", None),
])
def test_produsul_din_ce_scrie_omul(text, slug):
    assert (stands.find_product(text) or {}).get("slug") == slug


def stand(slug):
    return next(s for s in stands.list_stands() if s["slug"] == slug)


def test_recomandarea_tine_cont_de_coada(at):
    at(10)
    store.simulate("surge")
    at(45)
    r = stands.recommend("apa", near="fata-scenei")
    assert r["nearest"]["slug"] == "bar-6" and r["nearest"]["level"] == "crowded"  # barul de lângă scenă
    assert r["best"]["level"] == "ok" and r["best"]["score"] + stands.WORTH <= r["nearest"]["score"]
    asked = stands.recommend("apa", near="fata-scenei", stand="bar-6")  # cine cere standul rămâne la el
    assert asked["best"]["slug"] == "bar-6" and asked["others"][0]["slug"] == r["best"]["slug"]


def test_lumea_din_zona_nu_inseamna_coada(at):
    """Două standuri din aceeași zonă plină: coada e doar la cel de la care se comandă."""
    at(60)
    quiet, popular = stand("trenta-pizza"), stand("kaf")
    assert quiet["area"] == popular["area"] == "busy"
    assert quiet["level"] == "ok" and popular["wait_minutes"] >= quiet["wait_minutes"] + stands.WORTH


def test_fara_comenzi_nu_inventam_minute(at, client):
    at(10)
    for s in client.get("/api/stands").json()["stands"]:
        assert (s["wait_minutes"] is not None) == (s["source"] == "orders")
        assert (s["level"] == "unknown") == (s["source"] == "none")
    assert stand("domino-s")["source"] == "none"  # a cerut să nu-i arătăm coada, dar rămâne în listă
    assert "domino-s" in {o["slug"] for o in stands.recommend("pizza", limit=9)["others"]}


def test_estimarea_din_comenzi_si_din_plati():
    def till(placed, done, pending):
        return {"speed": 2.0, "log": [{"placed": placed, "done": done, "pending": pending}] * 20}
    full = stands._from_orders(till(2, 2, 18))
    assert (full["wait_minutes"], full["pending"], full["level"]) == (9, 18, "busy") and full["expected"] == 9 + stands.HIDDEN
    assert stands._from_orders(till(0, 0, 0))["wait_minutes"] == 0  # stand gol: fără împărțire la zero
    assert stands._from_payments(till(0.4, 0.4, 0))["level"] == "ok" and stands._from_payments(till(3, 2, 30))["level"] == "crowded"


def test_recomandarea_refuza_ce_nu_se_poate(at):
    with pytest.raises(CoreError):
        stands.recommend("bere", minor=True)
    with pytest.raises(CoreError):
        stands.recommend("pneuri")
    with pytest.raises(CoreError):
        stands.recommend("apa", near="nicaieri")
