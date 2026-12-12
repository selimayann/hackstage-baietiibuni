"""#210: o zonă se umple → oferta ajunge la cei din ea → reducerea se aplică singură la standul din zona liberă."""
import pytest

from app.core import crowdflow, discounts
from tests.test_wavez import account, with_role


@pytest.fixture(autouse=True)
def fresh():
    crowdflow._last_sent.clear()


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
