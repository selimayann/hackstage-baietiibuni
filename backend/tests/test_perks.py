"""Puncte la standuri și vouchere care se aplică singure (core/perks.py)."""
import pytest

from app.core import perks, points
from tests.test_wavez import account, with_role


@pytest.fixture(autouse=True)
def calm(monkeypatch):
    monkeypatch.setattr(perks, "quiet_stand", lambda stand: False)


def test_platile_la_stand_dau_puncte_duble_in_zona_libera(monkeypatch):
    fan, user = account()
    fan.post("/api/wallet/topup", json={"amount": 200})
    before = points.balance(user["id"])
    r = fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()        # 38 lei → 7 puncte
    assert r["points_earned"] == 7 and points.balance(user["id"]) == before + 7
    monkeypatch.setattr(perks, "quiet_stand", lambda stand: True)
    r = fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()
    assert r["points_earned"] == 14
    assert "puncte duble" in points.summary(user["id"])["history"][0]["description"]
    assert fan.post("/api/wallet/pay", json={"sku": "apa-plata", "qty": 1}).json()["points_earned"] == 2   # 8 lei = 1, dublu

def test_voucherul_din_puncte_se_aplica_singur_o_singura_data_si_organizatorul_vede_costul():
    organizer, _ = with_role("organizer")
    fan, user = account()
    points.award(user["id"], "attendance", 400, "test")
    fan.post("/api/wallet/topup", json={"amount": 200})

    r = fan.post("/api/rewards/limonada-gratuita/redeem")
    assert r.status_code == 200, r.text
    v = fan.get("/api/me/vouchers").json()[0]
    assert v["usable"] and v["vendor"] == "Limonăria" and v["free_sku"] == "limonada"
    assert "Se aplică singur" in fan.get("/api/me/notifications").json()[0]["body"]

    # la alt stand nu se aplică
    assert fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()["voucher"] is None
    # două limonade: una e gratuită
    r = fan.post("/api/wallet/pay", json={"sku": "limonada", "qty": 2}).json()
    assert r["voucher"] == "Limonadă din partea casei" and r["charged"] == 18 and r["saved"] == 18
    # a doua oară, nu
    assert fan.post("/api/wallet/pay", json={"sku": "limonada", "qty": 1}).json()["charged"] == 18
    assert fan.get("/api/me/vouchers").json()[0]["usable"] is False

    # procent cu plafon: −10% la merch, cel mult 20 lei
    fan.post("/api/wallet/topup", json={"amount": 500})
    assert fan.post("/api/rewards/reducere-10/redeem").status_code == 200
    r = fan.post("/api/wallet/pay", json={"sku": "tricou", "qty": 3}).json()          # 270 lei, 10% = 27 → plafon 20
    assert r["saved"] == 20 and r["charged"] == 250

    e = organizer.get("/api/organizer/points").json()
    assert e["vouchers_used"] >= 2 and e["given_back"] >= 38
    assert e["stand_revenue"] > 0 and 0 < e["given_back_percent"] < 100
    assert e["points_spent"] >= 320 and e["rules"]["lei_per_point"] == 5
    assert fan.get("/api/organizer/points").status_code == 403
