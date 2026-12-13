"""#219: asigurarea biletului (banii înapoi) și upgrade-ul la categoria superioară."""
from app.core.store import store
from tests.conftest import pay
from tests.test_market import add, buy
from tests.test_wavez import account

GA, VIP = "IS0828-GA", "IS0828-VIP"


def balance(c):
    return c.get("/api/wallet").json()["balance"]


def test_asigurarea_e_oprita_din_start_se_vede_in_total_si_da_banii_inapoi():
    c, _ = account()
    cart, r = add(c, GA, 2)
    ins, total = r.json()["insurance"], r.json()["totals"]["grand_total"]
    assert ins["available"] and not ins["selected"] and ins["amount"] == 11      # 5% din 2 × 108 lei, la leu
    on = c.put(f"/api/cart/{cart}/insurance", json={"selected": True}).json()
    assert on["totals"]["grand_total"] == total + 11
    assert [f for f in on["totals"]["fees"] if f["type"] == "insurance"][0]["amount"] == 11
    order = pay(c, cart).json()
    assert order["insured"] and all(t["insured"] and t["refundable"] for t in order["tickets"])

    code, stock, before = order["tickets"][0]["code"], store.stock[GA], balance(c)
    stranger, _ = account()
    assert stranger.post(f"/api/tickets/{code}/refund").status_code == 403
    r = c.post(f"/api/tickets/{code}/refund")
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    assert balance(c) == before + total / 2                                       # fără asigurare
    assert store.stock[GA] == stock + 1
    assert c.post(f"/api/tickets/{code}/refund").status_code == 409               # o singură dată
    assert balance(c) == before + total / 2


def test_fara_asigurare_nu_se_dau_bani_iar_autobuzul_nu_se_asigura():
    c, _ = account()
    code = buy(c, GA)["tickets"][0]["code"]
    assert c.post(f"/api/tickets/{code}/refund").status_code == 409
    empty = c.post("/api/cart").json()["id"]
    assert c.put(f"/api/cart/{empty}/insurance", json={"selected": True}).status_code == 400


def test_upgrade_la_vip_plateste_diferenta_si_pastreaza_codul():
    c, _ = account()
    cart, _r = add(c, GA)
    c.put(f"/api/cart/{cart}/insurance", json={"selected": True})
    t = pay(c, cart).json()["tickets"][0]
    up = t["upgrade"]
    assert up["to_sku"] == VIP
    ga, vip = store.stock[GA], store.stock[VIP]
    stranger, _ = account()
    assert stranger.get(f"/api/tickets/{t['code']}").json()["upgrade"] is None
    assert stranger.post(f"/api/tickets/{t['code']}/upgrade", json={"to_sku": VIP}).status_code == 403
    assert c.post(f"/api/tickets/{t['code']}/upgrade", json={"to_sku": "IS0828-GC"}).status_code == 409
    r = c.post(f"/api/tickets/{t['code']}/upgrade", json={"to_sku": VIP}).json()
    assert r["code"] == t["code"] and r["sku"] == VIP and r["upgrade"] is None
    assert (store.stock[GA], store.stock[VIP]) == (ga + 1, vip - 1)
    assert c.post(f"/api/tickets/{t['code']}/upgrade", json={"to_sku": VIP}).status_code == 409
    before = balance(c)                                                           # asigurarea dă și diferența înapoi
    c.post(f"/api/tickets/{t['code']}/refund")
    assert balance(c) == before + 108 + up["price_diff"]


def test_upgrade_nu_se_ofera_la_categoria_cea_mai_mare_sau_fara_stoc():
    c, _ = account()
    assert buy(c, VIP)["tickets"][0]["upgrade"] is None
    left, store.stock[VIP] = store.stock[VIP], 0
    try:
        assert buy(c, GA)["tickets"][0]["upgrade"]["to_sku"] == "IS0828-GC"
    finally:
        store.stock[VIP] = left
