"""Puncte la standuri și vouchere care se aplică singure (core/perks.py)."""
import pytest

from app.core import perks, points
from tests.test_wavez import account, with_role


@pytest.fixture(autouse=True)
def calm(monkeypatch):
    monkeypatch.setattr(perks, "quiet_stand", lambda stand: False)


def test_platile_la_stand_dau_puncte_si_de_1_5_ori_mai_multe_in_zona_libera(monkeypatch):
    fan, user = account()
    fan.post("/api/wallet/topup", json={"amount": 200})
    before = points.balance(user["id"])
    r = fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()        # 38 lei → 3 puncte
    assert r["points_earned"] == 3 and r["points_quiet"] is False and points.balance(user["id"]) == before + 3
    monkeypatch.setattr(perks, "quiet_stand", lambda stand: True)
    r = fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()          # 3,8 × 1,5 = 5,7 → 5
    assert r["points_earned"] == 5 and r["points_quiet"] is True
    assert fan.get("/api/me/points").json()["rules"]["quiet_multiplier"] == 1.5
    assert "×1,5" in points.summary(user["id"])["history"][0]["description"]
    assert fan.post("/api/wallet/pay", json={"sku": "apa-plata", "qty": 1}).json()["points_earned"] == 1   # 0,8 × 1,5 = 1,2


def test_3000_de_lei_aduc_cam_50_de_lei_in_recompense():
    assert 3000 // perks.STAND_LEI_PER_POINT / perks.POINTS_PER_LEU_OF_REWARD == 50
    for r in points._REWARDS:
        if r.get("free_sku"):
            price = next(i["price"] for i in __import__("app.core.wallet", fromlist=["_BY_SKU"])._BY_SKU.values() if i["sku"] == r["free_sku"])
            assert r["cost"] == price * perks.POINTS_PER_LEU_OF_REWARD, r["id"]
        elif r.get("max_lei"):
            assert r["cost"] == r["max_lei"] * perks.POINTS_PER_LEU_OF_REWARD, r["id"]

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
    assert e["points_spent"] >= 228 and e["rules"]["lei_per_point"] == 10
    assert fan.get("/api/organizer/points").status_code == 403


def test_merch_semnat_se_ia_cu_puncte_plus_bani_si_punctele_nu_trec_de_marja():
    from app.core import wallet

    fan, user = account()
    points.award(user["id"], "reward", 5000, "test")
    r = {x["id"]: x for x in fan.get("/api/rewards").json()}["hanorac-oscar"]
    assert r["price_lei"] == 450 and r["min_cash_lei"] == 190 and r["max_points"] == 1560  # (450 - 190) × 6
    # fără bani în portofel nu merge: restul de 190 de lei acoperă costul hanoracului
    assert fan.post("/api/rewards/hanorac-oscar/redeem").status_code == 409
    fan.post("/api/wallet/topup", json={"amount": 300})
    before = points.balance(user["id"])
    s = fan.post("/api/rewards/hanorac-oscar/redeem").json()
    assert s["paid"] == {"points": 1560, "lei": 190.0}
    assert points.balance(user["id"]) == before - 1560 and wallet.balance(user["id"]) == 110
    # cu mai puține puncte, restul e mai mare: 600 de puncte = 100 de lei, deci 150 - 100 = 50 de lei
    s = fan.post("/api/rewards/tricou-bp/redeem", json={"points": 600}).json()
    assert s["paid"] == {"points": 570, "lei": 55.0}  # plafonul marjei: (150 - 55) × 6 = 570
    assert fan.post("/api/rewards/bucket-hat-bp/redeem", json={"points": 120}).status_code == 409  # 55 lei < 70
    fan.post("/api/wallet/topup", json={"amount": 100})
    s = fan.post("/api/rewards/bucket-hat-bp/redeem", json={"points": 120}).json()
    assert s["paid"] == {"points": 120, "lei": 70.0}
