"""#210: o zonă se umple → oferta ajunge la cei din ea → reducerea se aplică singură la standul din zona liberă."""
import pytest
from sqlalchemy import delete, insert, select

from app.core import crowdflow, db, discounts
from app.core.store import store
from tests.test_wavez import account, with_role


@pytest.fixture(autouse=True)
def fresh():
    crowdflow._last_sent.clear()
    crowdflow._held.clear()
    # Testele de aici numără oamenii dintr-o zonă, deci pornesc cu harta goală. Conturile de demo create de alte
    # teste își împart locul și se mută la 10 minute prin zone: când unul nimerea în „fata-scenei”, oferta
    # ajungea la 2 oameni în loc de 1 și testul pica doar în unele rulări. La sfârșit, locurile se pun la loc.
    with store.engine.begin() as conn:
        kept = [dict(r) for r in conn.execute(select(db.locations)).mappings()]
        conn.execute(delete(db.locations))
    yield
    with store.engine.begin() as conn:
        conn.execute(delete(db.locations))
        if kept:
            conn.execute(insert(db.locations), kept)


def zone(slug, name, density, forecast, level="ok", flevel="ok"):
    return {"slug": slug, "name": name, "density": density, "forecast_density": forecast,
            "level": level, "forecast_level": flevel}


SURGE = {"zones": [
    zone("fata-scenei", "Fața scenei", 0.78, 0.97, "busy", "danger"),
    zone("faleza", "Faleza Valurilor", 0.20, 0.22),
    zone("curtea-cu-nuci", "Curtea cu Nuci", 0.35, 0.40),
    zone("scena-plajei", "Scena Plajei", 0.70, 0.85, "busy", "crowded"),
]}


def test_reducerea_creste_cu_aglomeratia_si_merge_spre_cea_mai_goala_zona_cu_stand():
    assert crowdflow.percent_for(0.80, 30) == 10
    assert crowdflow.percent_for(0.90, 30) == 20
    assert crowdflow.percent_for(1.20, 30) == 30           # plafonul organizatorului
    p = crowdflow.plan(SURGE["zones"], 30)
    assert [(x["from"]["slug"], x["to"]["slug"], x["stand"], x["percent"]) for x in p] == [
        ("fata-scenei", "faleza", "Limonăria", 25),
        ("scena-plajei", "faleza", "Limonăria", 15),
    ]
    assert crowdflow.plan([zone("faleza", "Faleza", 0.5, 0.5)], 30) == []      # nimic aglomerat


def test_de_la_zona_plina_la_standul_liber_cap_coada():
    organizer, _ = with_role("organizer")
    fan, user = account(first_name="Lena")
    assert fan.put("/api/me/location/sharing", json={"on": True}).status_code == 200
    assert fan.post("/api/me/location", json={"zone": "fata-scenei"}).status_code == 200

    sent = crowdflow.tick(SURGE)
    assert sent[0]["from"] == "fata-scenei" and sent[0]["sent"] == 1 and sent[0]["stand"] == "Limonăria"
    assert crowdflow.tick(SURGE) == []                     # aceeași zonă nu primește alt val de oferte 10 minute

    note = fan.get("/api/me/notifications").json()[0]
    assert note["title"] == "E plin la Fața scenei" and "Limonăria" in note["body"] and "−15%" in note["body"]
    assert note["link"] == "/harta?place=faleza"

    # la Limonăria (Faleza), reducerea se aplică singură: limonada de 18 lei costă 15,30
    assert fan.post("/api/wallet/topup", json={"amount": 100}).status_code == 200
    r = fan.post("/api/wallet/pay", json={"sku": "limonada", "qty": 1})
    assert r.status_code == 200, r.text
    assert r.json()["discount_percent"] == 15 and r.json()["charged"] == 15.3
    assert r.json()["balance"] == 84.7
    # a doua oară nu mai e reducere: oferta e folosită
    assert fan.post("/api/wallet/pay", json={"sku": "limonada", "qty": 1}).json()["discount_percent"] == 0

    s = organizer.get("/api/organizer/discounts").json()
    assert s["crowd_sent"] >= 1 and s["crowd_used"] >= 1
    assert s["crowd_revenue"] >= 15.3 and s["crowd_sales"] >= 1


def test_la_alt_stand_nu_se_aplica_si_organizatorul_poate_opri_ofertele():
    organizer, _ = with_role("organizer")
    fan, _ = account()
    fan.put("/api/me/location/sharing", json={"on": True})
    fan.post("/api/me/location", json={"zone": "fata-scenei"})
    discounts.set_settings(new_round=True)
    crowdflow.tick(SURGE)
    fan.post("/api/wallet/topup", json={"amount": 100})
    assert fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()["discount_percent"] == 0   # alt stand

    assert organizer.put("/api/organizer/discounts", json={"crowd_enabled": False}).status_code == 200
    crowdflow._last_sent.clear()
    assert crowdflow.tick(SURGE) == []
    organizer.put("/api/organizer/discounts", json={"crowd_enabled": True})


# ------------------------------------------------ campaniile organizatorului


def test_organizatorul_vede_cati_primesc_trimite_acum_si_programeaza():
    from datetime import datetime, timedelta, timezone

    organizer, _ = with_role("organizer")
    fan, _ = account(first_name="Ioana")
    fan.put("/api/me/location/sharing", json={"on": True})
    fan.post("/api/me/location", json={"zone": "fata-scenei"})
    stranger, _ = account()
    assert stranger.get("/api/organizer/crowd").status_code == 403

    over = organizer.get("/api/organizer/crowd").json()
    assert next(z for z in over["zones"] if z["slug"] == "fata-scenei")["audience"] >= 1
    assert over["inside"] >= 1 and "suggestions" in over
    assert organizer.get("/api/organizer/crowd/preview", params={"audience": "zone", "from_zone": "fata-scenei"}).json()["count"] >= 1

    # acum: Ioana primește oferta, cu mesajul organizatorului
    r = organizer.post("/api/organizer/crowd/campaigns", json={
        "audience": "zone", "from_zone": "fata-scenei", "to_zone": "curtea-cu-nuci", "percent": 10, "minutes": 20,
        "message": "Concertul s-a terminat."})
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["status"] == "sent" and c["sent"] >= 1 and c["stand"] == "Barul Dunelor"
    note = fan.get("/api/me/notifications").json()[0]
    assert note["body"].startswith("Concertul s-a terminat.") and "Barul Dunelor" in note["body"]

    # programat peste o oră: nu pleacă încă, apoi ora vine și pleacă singur
    later = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    r = organizer.post("/api/organizer/crowd/campaigns", json={
        "audience": "inside", "to_zone": "faleza", "percent": 15, "minutes": 30, "send_at": later})
    planned = r.json()
    assert planned["status"] == "scheduled" and planned["sent"] == 0
    assert crowdflow.run_due() == 0
    row = crowdflow.docstore.get(crowdflow.CAMPAIGNS, planned["id"])
    row["send_at"] = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()
    crowdflow.docstore.put(crowdflow.CAMPAIGNS, planned["id"], row)
    assert crowdflow.run_due() == 1
    done = next(x for x in organizer.get("/api/organizer/crowd").json()["campaigns"] if x["id"] == planned["id"])
    assert done["status"] == "sent" and done["sent"] >= 1
    assert "Limonăria" in fan.get("/api/me/notifications").json()[0]["body"]   # a doua ofertă, din altă campanie


def test_campania_programata_se_poate_anula_si_datele_gresite_sunt_refuzate():
    organizer, _ = with_role("organizer")
    later = "2099-01-01T20:00:00"
    c = organizer.post("/api/organizer/crowd/campaigns", json={
        "audience": "outside", "to_zone": "intrarea-nord", "percent": 10, "send_at": later}).json()
    assert c["status"] == "scheduled"
    assert organizer.delete(f"/api/organizer/crowd/campaigns/{c['id']}").json()["status"] == "cancelled"
    assert organizer.delete(f"/api/organizer/crowd/campaigns/{c['id']}").status_code == 409

    bad = [{"audience": "zone", "to_zone": "faleza", "percent": 10},                          # fără zona de plecare
           {"audience": "inside", "to_zone": "camping", "percent": 10},                        # camping n-are stand
           {"audience": "zone", "from_zone": "faleza", "to_zone": "faleza", "percent": 10}]    # aceeași zonă
    for b in bad:
        assert organizer.post("/api/organizer/crowd/campaigns", json=b).status_code == 400, b


def test_fanul_primeste_o_noua_oferta_in_fereastra_urmatoare():
    from datetime import datetime, timedelta, timezone

    s = discounts._settings()
    now = datetime(2026, 12, 12, 21, 0, tzinfo=timezone.utc)
    a = discounts._crowd_round(s, now)
    assert discounts._crowd_round(s, now + timedelta(minutes=10)) == a
    b = discounts._crowd_round(s, now + timedelta(minutes=31))
    assert b != a and b < 0 and not (-200_000 < b <= -100_000)  # nu se atinge cu rundele campaniilor


def test_oferta_pe_un_singur_produs_se_aplica_doar_la_el():
    """#316: organizatorul alege produsul (apa la Limonăria); limonada de la același stand rămâne la preț întreg."""
    organizer, _ = with_role("organizer")
    fan, _ = account(first_name="Ana")
    fan.put("/api/me/location/sharing", json={"on": True})
    fan.post("/api/me/location", json={"zone": "fata-scenei"})
    base = {"audience": "zone", "from_zone": "fata-scenei", "to_zone": "faleza", "percent": 20, "minutes": 30}

    bad = organizer.post("/api/organizer/crowd/campaigns", json={**base, "sku": "burger"})   # nu e la Limonăria
    assert bad.status_code in (400, 422)
    c = organizer.post("/api/organizer/crowd/campaigns", json={**base, "sku": "apa-plata"}).json()
    assert c["sku"] == "apa-plata" and c["item_name"] == "Apă plată 0,5 l" and c["sent"] >= 1
    assert "la Apă plată 0,5 l" in fan.get("/api/me/notifications").json()[0]["body"]

    fan.post("/api/wallet/topup", json={"amount": 100})
    assert fan.post("/api/wallet/pay", json={"sku": "limonada", "qty": 1}).json()["discount_percent"] == 0
    r = fan.post("/api/wallet/pay", json={"sku": "apa-plata", "qty": 1}).json()
    assert r["discount_percent"] == c["percent"] and r["charged"] == round(8 * (100 - c["percent"]) / 100, 2)


def test_sugestia_pornita_nu_dispare_la_o_scadere_mica(monkeypatch):
    """#315: histereza, ca la avertizări."""
    from datetime import datetime, timedelta, timezone

    t0 = datetime(2027, 7, 16, 20, 0, tzinfo=timezone.utc)
    hold: dict = {}
    full = [zone("fata-scenei", "Fața scenei", 0.80, 0.90, "crowded", "crowded"), zone("faleza", "Faleza", 0.2, 0.2),
            zone("curtea-cu-nuci", "Curtea cu Nuci", 0.25, 0.25)]
    first = crowdflow.plan(full, 30, hold, t0)
    assert [(p["from"]["slug"], p["to"]["slug"]) for p in first] == [("fata-scenei", "faleza")]
    dip = [zone("fata-scenei", "Fața scenei", 0.78, 0.79, "busy", "busy"), zone("faleza", "Faleza", 0.3, 0.3),
           zone("curtea-cu-nuci", "Curtea cu Nuci", 0.22, 0.22)]
    # la un minut după, oferta a coborât zona puțin sub 80%: sugestia rămâne, cu aceeași țintă
    assert [(p["from"]["slug"], p["to"]["slug"]) for p in crowdflow.plan(dip, 30, hold, t0 + timedelta(minutes=1))] == [("fata-scenei", "faleza")]
    # după 3 minute, tot la 0,79 (peste 0,75): încă rămâne
    assert crowdflow.plan(dip, 30, hold, t0 + timedelta(minutes=4))
    calm = [zone("fata-scenei", "Fața scenei", 0.6, 0.6), zone("faleza", "Faleza", 0.3, 0.3)]
    assert crowdflow.plan(calm, 30, hold, t0 + timedelta(minutes=5)) == [] and hold == {}
    assert crowdflow.plan(dip, 30) == []   # fără memorie, ca înainte
