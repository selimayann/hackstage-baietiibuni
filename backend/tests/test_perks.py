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
    r = fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()        # 38 lei → 38 de puncte (1 la 1 leu)
    assert r["points_earned"] == 38 and r["points_quiet"] is False and points.balance(user["id"]) == before + 38
    monkeypatch.setattr(perks, "quiet_stand", lambda stand: True)
    r = fan.post("/api/wallet/pay", json={"sku": "burger", "qty": 1}).json()          # 38 × 1,5 = 57
    assert r["points_earned"] == 57 and r["points_quiet"] is True
    assert fan.get("/api/me/points").json()["rules"]["quiet_multiplier"] == 1.5
    assert "×1,5" in points.summary(user["id"])["history"][0]["description"]
    assert fan.post("/api/wallet/pay", json={"sku": "apa-plata", "qty": 1}).json()["points_earned"] == 12   # 8 × 1,5


def test_recompensele_costa_12_5_puncte_la_un_leu_si_nu_au_pret_in_lei():
    from app.core import wallet

    assert perks.POINTS_PER_LEU_OF_REWARD == 12.5  # cartofii de 16 lei la Taco Bell costă 200 de puncte
    for r in points._REWARDS:
        assert "price_lei" not in r and "cost_lei" not in r, r["id"]  # doar puncte, niciodată bani
        if r.get("free_sku"):
            item = wallet._BY_SKU[r["free_sku"]]
            assert item["vendor"] == r["vendor"] and not item["adults_only"], r["id"]  # fără alcool
            value = item["price"]
        elif r.get("max_lei"):
            assert any(i["vendor"] == r["vendor"] for i in wallet._BY_SKU.values()), r["id"]
            value = r["max_lei"]
        else:
            continue
        # rotunjit la o sumă frumoasă, dar la mai puțin de un leu de valoarea recompensei
        assert abs(r["cost"] - value * perks.POINTS_PER_LEU_OF_REWARD) < perks.POINTS_PER_LEU_OF_REWARD, r["id"]
    assert {x["id"]: x for x in points._REWARDS}["taco-bell-cartofi"]["cost"] == 200


def test_voucherul_din_puncte_se_aplica_singur_o_singura_data_si_organizatorul_vede_costul():
    organizer, _ = with_role("organizer")
    fan, user = account()
    points.award(user["id"], "attendance", 1000, "test")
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
    assert e["points_spent"] >= 475 and e["rules"]["lei_per_point"] == perks.STAND_LEI_PER_POINT
    assert fan.get("/api/organizer/points").status_code == 403


def test_fara_destule_puncte_recompensa_e_refuzata_si_portofelul_nu_se_atinge():
    from app.core import wallet

    fan, user = account()
    fan.post("/api/wallet/topup", json={"amount": 1000})  # bani are, puncte nu destule
    points.award(user["id"], "attendance", 100, "test")
    r = {x["id"]: x for x in fan.get("/api/rewards").json()}["hanorac-oscar"]
    assert r["cost"] == 5600 and r["available"] is False and "price_lei" not in r and "max_points" not in r
    for rid, body in (("hanorac-oscar", None), ("tricou-bp", {"points": 100}), ("taco-bell-cartofi", {"points": 100})):
        res = fan.post(f"/api/rewards/{rid}/redeem", json=body)
        assert res.status_code == 409, rid
        assert "Îți mai trebuie" in res.json()["detail"] and "doar cu puncte" in res.json()["detail"]
    assert wallet.balance(user["id"]) == 1000 and points.balance(user["id"]) == 100
    assert len(wallet.wallet(user)["transactions"]) == 1  # doar alimentarea
    assert fan.get("/api/me/vouchers").json() == []

    # cu destule puncte, merch-ul se ia doar pe puncte; `points` trimis de o aplicație veche e ignorat
    points.award(user["id"], "attendance", 1900, "test")
    s = fan.post("/api/rewards/tricou-bp/redeem", json={"points": 5}).json()
    assert s["paid"] == {"points": 1900} and s["balance"] == 100
    assert wallet.balance(user["id"]) == 1000


def test_voucherul_de_la_brand_se_aplica_la_plata_la_standul_lui():
    fan, user = account()
    points.award(user["id"], "attendance", 400, "test")
    fan.post("/api/wallet/topup", json={"amount": 200})
    listed = {x["id"]: x for x in fan.get("/api/rewards").json()}
    tb = listed["taco-bell-cartofi"]
    assert tb["vendor"] == "Taco Bell" and tb["partner"] is True and tb["available"] and tb["cost"] == 200
    assert listed["reducere-10"]["partner"] is False

    s = fan.post("/api/rewards/taco-bell-cartofi/redeem").json()
    assert s["balance"] == 200 and s["paid"] == {"points": 200}
    v = fan.get("/api/me/vouchers").json()[0]
    assert v["usable"] and v["vendor"] == "Taco Bell" and v["free_sku"] == "tb-cartofi"

    # cartofii de la alt stand nu sunt acoperiți; la Taco Bell, o porție din două e gratuită
    assert fan.post("/api/wallet/pay", json={"sku": "cartofisserie-cartofi", "qty": 1}).json()["voucher"] is None
    r = fan.post("/api/wallet/pay", json={"sku": "tb-cartofi", "qty": 2}).json()
    assert r["voucher"] == "Cartofi prăjiți la Taco Bell" and r["saved"] == 16 and r["charged"] == 16
    assert fan.get("/api/me/vouchers").json()[0]["usable"] is False

    # procent cu plafon la un brand: −25% la KFC, cel mult 10 lei
    points.award(user["id"], "attendance", 125, "test")
    assert fan.post("/api/rewards/kfc-25/redeem").status_code == 200
    r = fan.post("/api/wallet/pay", json={"sku": "kfc-pui", "qty": 2}).json()          # 72 lei, 25% = 18 → plafon 10
    assert r["voucher"] == "−25% la KFC" and r["saved"] == 10 and r["charged"] == 62
