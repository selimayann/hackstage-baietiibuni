"""Owner: Ayan. WAVEZ: presale, revânzare și biletul dat copilului."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core import points, presale, resale, services
from app.core.errors import Forbidden
from app.core.store import Store, store
from app.main import app
from tests.conftest import CONTACT, pay
from tests.test_wavez import account, link

EVENT = "luna-valcu-lansare-14-aug"   # evenimentul cu presale din events.json
SKU = "LV0814-GA"
ARTIST = "luna-valcu"
PLAIN_SKU = "LV0710-GA"               # bilet obișnuit, fără presale, 59 lei + taxe


def at(when: str):
    return lambda: datetime.fromisoformat(when)


@pytest.fixture
def in_presale(monkeypatch):
    monkeypatch.setattr(presale, "now", at("2026-12-10T12:00:00+02:00"))


def subscribe(client):
    tier = client.get(f"/api/artists/{ARTIST}/tiers").json()[0]["id"]
    r = client.post(f"/api/artists/{ARTIST}/subscribe", json={"tier_id": tier})
    assert r.status_code == 200, r.text


def add(client, sku=SKU, qty=1, cart=None):
    cart = cart or client.post("/api/cart").json()["id"]
    return cart, client.post(f"/api/cart/{cart}/items", json={"sku": sku, "qty": qty})


def buy(client, sku=PLAIN_SKU, qty=1, **extra):
    """Cumpără `qty` bilete cu contul din `client`. Întoarce comanda."""
    cart, r = add(client, sku, qty)
    assert r.status_code == 200, r.text
    r = pay(client, cart, **extra)
    assert r.status_code == 200, r.text
    return r.json()


# ------------------------------------------------ presale


def test_presale_starile_ferestrei(monkeypatch):
    c = TestClient(app)
    for when, state in (("2026-11-30T12:00:00+02:00", "upcoming"), ("2026-12-10T12:00:00+02:00", "presale"),
                        ("2026-12-20T10:00:00+02:00", "public")):
        monkeypatch.setattr(presale, "now", at(when))
        p = c.get(f"/api/events/{EVENT}/presale").json()
        assert p["state"] == state, when
        assert p["max_per_account"] == 2
    assert EVENT in [p["event_slug"] for p in c.get("/api/presales").json()]
    assert c.get("/api/events/luna-valcu-faleza-10-iul/presale").status_code == 404   # eveniment fără presale
    assert c.get("/api/events/nu-exista/presale").status_code == 404


def test_presale_inainte_de_start_nu_cumpara_nimeni(monkeypatch):
    monkeypatch.setattr(presale, "now", at("2026-11-30T12:00:00+02:00"))
    fan, _ = account()
    subscribe(fan)
    _, r = add(fan)
    assert r.status_code == 403
    assert "Presale-ul începe pe 1 decembrie, ora 10:00" in r.json()["detail"]


def test_presale_fara_cont_sau_fara_acces_cosul_refuza(in_presale):
    cart, r = add(TestClient(app))
    assert r.status_code == 403
    assert "în presale până pe 20 decembrie" in r.json()["detail"]
    assert "Intră în cont" in r.json()["detail"]

    fan, _ = account()
    p = fan.get(f"/api/events/{EVENT}/presale").json()
    assert p["eligible"] is False and "500 de puncte" in p["reason"]
    _, r = add(fan)
    assert r.status_code == 403 and "Abonează-te" in r.json()["detail"]
    # un bilet fără presale se adaugă în continuare, și fără cont
    assert add(TestClient(app), PLAIN_SKU)[1].status_code == 200


def test_presale_abonatul_cumpara_cel_mult_doua_bilete(in_presale):
    fan, _ = account()
    subscribe(fan)
    p = fan.get(f"/api/events/{EVENT}/presale").json()
    assert p["eligible"] is True and "abonat la Irina Rimes" in p["reason"]

    cart, r = add(fan, qty=3)
    assert r.status_code == 403 and "cel mult 2 bilete" in r.json()["detail"]
    cart, r = add(fan, qty=1, cart=cart)
    assert r.status_code == 200
    line = r.json()["items"][0]["uid"]
    assert fan.patch(f"/api/cart/{cart}/items/{line}", json={"qty": 3}).status_code == 403   # nici din cantitate
    assert fan.patch(f"/api/cart/{cart}/items/{line}", json={"qty": 2}).status_code == 200
    assert add(fan, "LV0814-FRONT", 1, cart)[1].status_code == 403                           # limita e pe eveniment
    assert pay(fan, cart).status_code == 200

    p = fan.get(f"/api/events/{EVENT}/presale").json()
    assert p["bought"] == 2 and p["eligible"] is False and "deja" in p["reason"]
    _, r = add(fan)
    assert r.status_code == 403 and "Ai cumpărat deja 2" in r.json()["detail"]


def test_presale_nivelul_maree_da_acces(in_presale):
    fan, user = account()
    assert add(fan)[1].status_code == 403
    points.award(user["id"], "attendance", 500, "test")
    p = fan.get(f"/api/events/{EVENT}/presale").json()
    assert p["eligible"] is True and "500 de puncte" in p["reason"] and "nivel" not in p["reason"]
    assert add(fan)[1].status_code == 200


def test_presale_se_verifica_din_nou_la_plata(in_presale):
    """Cine umple coșul cu un cont cu acces nu-l poate plăti fără cont sau cu alt cont."""
    fan, _ = account()
    subscribe(fan)
    cart, r = add(fan, qty=2)
    assert r.status_code == 200
    other, user = account()
    assert pay(TestClient(app), cart).status_code == 404     # coșul unui cont nu răspunde altcuiva (#160)
    assert pay(other, cart).status_code == 404
    for payer in (None, user["id"]):                         # și dacă ar trece de rută, plata verifică din nou presale-ul
        with pytest.raises(Forbidden):
            services.checkout(cart, CONTACT, True, "mock_card", user_id=payer)
    assert pay(fan, cart).status_code == 200


def test_dupa_presale_cumpara_oricine(monkeypatch):
    monkeypatch.setattr(presale, "now", at("2026-12-21T12:00:00+02:00"))
    c = TestClient(app)
    cart, r = add(c, qty=4)
    assert r.status_code == 200
    assert pay(c, cart).status_code == 200
    assert c.get(f"/api/events/{EVENT}/presale").json()["eligible"] is True


# ------------------------------------------------ revânzare


def test_revanzare_pretul_e_plafonat_la_cat_ai_platit():
    seller, _ = account(first_name="Sorin")
    order = buy(seller)
    code, paid = order["tickets"][0]["code"], order["totals"]["grand_total"]

    r = seller.post("/api/resale", json={"ticket_code": code, "price": paid + 1})
    assert r.status_code == 422 and "cât ai plătit" in r.json()["detail"]
    r = seller.post("/api/resale", json={"ticket_code": code, "price": paid})
    assert r.status_code == 200, r.text
    listing = r.json()
    assert listing["max_price"] == paid and listing["face_value"] == paid and listing["mine"] is True
    assert listing["seller_first_name"] == "Sorin" and listing["ticket_code"] == code
    assert seller.post("/api/resale", json={"ticket_code": code, "price": 10}).status_code == 409   # deja la revânzare

    public = TestClient(app).get("/api/resale", params={"event": "luna-valcu-faleza-10-iul"}).json()
    mine = next(l for l in public if l["id"] == listing["id"])
    assert mine["mine"] is False and mine["ticket_code"] is None                                    # codul rămâne secret
    assert all(l["id"] != listing["id"] for l in TestClient(app).get("/api/resale", params={"event": "alt-eveniment"}).json())


def test_revanzare_cuponul_coboara_plafonul():
    seller, _ = account()
    cart, r = add(seller, PLAIN_SKU, 2)
    assert r.status_code == 200
    r = seller.post(f"/api/cart/{cart}/coupon", json={"code": "VARA10"})
    assert r.status_code == 200, r.text
    order = pay(seller, cart).json()
    assert order["totals"]["discount"] > 0
    code = order["tickets"][0]["code"]
    full = order["items"][0]["line_total"] / 2
    r = seller.post("/api/resale", json={"ticket_code": code, "price": full})
    assert r.status_code == 422                       # a plătit mai puțin decât prețul de listă
    cap = round(order["totals"]["grand_total"] / 2, 2)
    r = seller.post("/api/resale", json={"ticket_code": code, "price": cap})
    assert r.status_code == 200 and r.json()["face_value"] == full and r.json()["max_price"] == cap


def test_revanzare_doar_cumparatorul_si_doar_bilet_valabil():
    seller, _ = account()
    stranger, _ = account()
    order = buy(seller, qty=2)
    first, second = (t["code"] for t in order["tickets"])
    assert TestClient(app).post("/api/resale", json={"ticket_code": first, "price": 10}).status_code == 401
    assert stranger.post("/api/resale", json={"ticket_code": first, "price": 10}).status_code == 403
    assert stranger.post("/api/resale", json={"ticket_code": "NUEXISTA00", "price": 10}).status_code == 404
    assert seller.post(f"/api/tickets/{second}/checkin").status_code == 200
    assert seller.post("/api/resale", json={"ticket_code": second, "price": 10}).status_code == 409   # folosit
    assert seller.post("/api/resale", json={"ticket_code": first, "price": 0.5}).status_code == 422   # sub un leu


def test_revanzare_cumparatorul_primeste_bilet_nou_si_vanzatorul_banii():
    seller, seller_user = account(first_name="Sorin")
    buyer, buyer_user = account(first_name="Bianca")
    order = buy(seller)
    old = order["tickets"][0]["code"]
    listing = seller.post("/api/resale", json={"ticket_code": old, "price": 40}).json()

    assert TestClient(app).post(f"/api/resale/{listing['id']}/buy").status_code == 401
    assert seller.post(f"/api/resale/{listing['id']}/buy").status_code == 409            # propriul anunț
    before = points.lifetime(buyer_user["id"])
    r = buyer.post(f"/api/resale/{listing['id']}/buy")
    assert r.status_code == 200, r.text
    new_order = r.json()
    new = new_order["tickets"][0]

    assert new["code"] != old and new["status"] == "valid" and new["holder_name"] is None
    assert new_order["number"].startswith("VAL-2027-") and new_order["totals"]["grand_total"] == 40
    assert new_order["contact"]["first_name"] == "Bianca"
    assert seller.get(f"/api/tickets/{old}").json()["status"] == "cancelled"               # QR-ul vechi nu mai intră
    assert seller.post(f"/api/tickets/{old}/checkin").status_code == 409
    assert [o["number"] for o in buyer.get("/api/me/orders").json()] == [new_order["number"]]
    assert buyer.post(f"/api/tickets/{new['code']}/checkin").status_code == 200            # cumpărătorul e noul proprietar

    assert seller.get("/api/wallet").json()["balance"] == 0                                # taxa fixă de 75 de lei acoperă cei 40
    note = seller.get("/api/me/notifications").json()[0]
    assert note["kind"] == "resale" and "Ai primit 0 lei" in note["body"] and "taxa de transfer" in note["body"]
    assert resale.transfer_fee(200) == 75 and resale.transfer_fee(40) == 40 and note["link"] == "/portofel"
    assert points.lifetime(buyer_user["id"]) == before                                     # revânzarea nu dă puncte

    assert buyer.post(f"/api/resale/{listing['id']}/buy").status_code == 409               # nu se vinde de două ori
    assert all(l["id"] != listing["id"] for l in buyer.get("/api/resale").json())
    assert seller.get("/api/me/resale").json()[0]["status"] == "sold"
    # stocul nu s-a schimbat: un bilet a ieșit, unul a intrat
    assert sum(1 for t in store.tickets.values() if t["sku"] == PLAIN_SKU and t["order"] in (order["number"], new_order["number"])
               and t["status"] != "cancelled") == 1


def test_revanzare_biletul_cumparat_din_revanzare_nu_se_scumpeste():
    seller, _ = account()
    buyer, _ = account()
    order = buy(seller)
    listing = seller.post("/api/resale", json={"ticket_code": order["tickets"][0]["code"], "price": 30}).json()
    new = buyer.post(f"/api/resale/{listing['id']}/buy").json()["tickets"][0]["code"]
    assert buyer.post("/api/resale", json={"ticket_code": new, "price": 31}).status_code == 422
    assert buyer.post("/api/resale", json={"ticket_code": new, "price": 30}).status_code == 200


def test_revanzare_retragerea_si_biletul_folosit_intre_timp():
    seller, _ = account()
    stranger, _ = account()
    order = buy(seller, qty=2)
    first, second = (t["code"] for t in order["tickets"])
    a = seller.post("/api/resale", json={"ticket_code": first, "price": 20}).json()
    b = seller.post("/api/resale", json={"ticket_code": second, "price": 20}).json()

    assert stranger.delete(f"/api/resale/{a['id']}").status_code == 403
    assert seller.delete(f"/api/resale/{a['id']}").json() == {"ok": True}
    assert stranger.post(f"/api/resale/{a['id']}/buy").status_code == 409
    assert seller.post("/api/resale", json={"ticket_code": first, "price": 25}).status_code == 200   # îl poate pune din nou

    # vânzătorul intră cu biletul cât timp e la revânzare: anunțul nu mai are ce vinde
    assert seller.post(f"/api/tickets/{second}/checkin").status_code == 200
    assert stranger.post(f"/api/resale/{b['id']}/buy").status_code == 409
    assert all(l["id"] != b["id"] for l in stranger.get("/api/resale").json())
    assert seller.get("/api/wallet").json()["balance"] == 0
    assert stranger.delete("/api/resale/nu-exista").status_code == 404


def test_revanzare_cel_mult_zece_anunturi_active(monkeypatch):
    monkeypatch.setattr(resale, "MAX_ACTIVE_PER_ACCOUNT", 2)
    seller, _ = account()
    codes = [t["code"] for t in buy(seller, qty=3)["tickets"]]
    assert [seller.post("/api/resale", json={"ticket_code": c, "price": 10}).status_code for c in codes] == [200, 200, 409]


def test_revanzare_comanda_de_vizitator_cu_tokenul_ei():
    """Biletul cumpărat fără cont se poate revinde după ce intri în cont, cu tokenul comenzii din browser."""
    guest = TestClient(app)
    cart, r = add(guest, PLAIN_SKU)
    order = guest.post(f"/api/checkout/{cart}", json={
        "contact": {**CONTACT, "email": f"{uuid.uuid4().hex[:8]}@exemplu.ro"}, "accept_terms": True, "payment_method": "mock_card"}).json()
    code = order["tickets"][0]["code"]
    seller, _ = account()
    assert seller.post("/api/resale", json={"ticket_code": code, "price": 10}).status_code == 403
    r = seller.post("/api/resale", json={"ticket_code": code, "price": 10}, headers={"X-Order-Token": order["access_token"]})
    assert r.status_code == 200, r.text


# ------------------------------------------------ biletul dat copilului


def test_parintele_da_biletul_copilului():
    parent, _ = account(first_name="Maria")
    child, child_user = account(first_name="Andrei", birth_date="2011-08-20")
    stranger, stranger_user = account()
    link(parent, child)
    code = buy(parent)["tickets"][0]["code"]

    assert TestClient(app).post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]}).status_code == 401
    assert stranger.post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]}).status_code == 403     # nu e biletul lui
    assert parent.post(f"/api/tickets/{code}/assign", json={"user_id": stranger_user["id"]}).status_code == 403   # nu e copilul lui
    assert child.get("/api/me/tickets").json() == []

    r = parent.post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]})
    assert r.status_code == 200, r.text
    assert r.json()["assigned_to"] == child_user["id"] and r.json()["holder_name"] == "Andrei Pop"

    got = child.get("/api/me/tickets").json()
    assert [t["code"] for t in got] == [code]
    assert got[0]["can_manage"] is False and got[0]["qr_payload"]
    note = child.get("/api/me/notifications").json()[0]
    assert note["kind"] == "family" and "Maria" in note["title"] and note["link"] == f"/bilet/{code}"
    assert child.post(f"/api/tickets/{code}/assign", json={"user_id": stranger_user["id"]}).status_code == 403   # copilul nu-l dă mai departe
    assert child.get("/api/me/orders").json() == []                                                           # comanda rămâne a părintelui
    assert parent.get("/api/me/orders").json()[0]["tickets"][0]["assigned_to"] == child_user["id"]


def test_biletul_dat_nu_se_revinde_pana_nu_e_luat_inapoi():
    parent, _ = account()
    child, child_user = account(birth_date="2011-08-20")
    link(parent, child)
    code = buy(parent)["tickets"][0]["code"]
    parent.post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]})
    r = parent.post("/api/resale", json={"ticket_code": code, "price": 10})
    assert r.status_code == 409 and "Familie" in r.json()["detail"]

    back = parent.post(f"/api/tickets/{code}/assign", json={"user_id": None})
    assert back.status_code == 200 and back.json()["assigned_to"] is None and back.json()["holder_name"] is None
    assert child.get("/api/me/tickets").json() == []
    assert parent.post("/api/resale", json={"ticket_code": code, "price": 10}).status_code == 200
    # iar un bilet aflat la revânzare nu se dă copilului
    assert parent.post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]}).status_code == 409


def test_la_ruperea_legaturii_biletul_se_intoarce_la_parinte():
    parent, parent_user = account()
    child, child_user = account(birth_date="2011-08-20")
    link(parent, child)
    code = buy(parent)["tickets"][0]["code"]
    parent.post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]})
    assert child.delete(f"/api/family/{parent_user['id']}").status_code == 200
    assert child.get("/api/me/tickets").json() == []
    assert parent.get(f"/api/tickets/{code}").json()["assigned_to"] is None


def test_biletul_dat_ramane_dat_dupa_repornire():
    parent, _ = account()
    child, child_user = account(birth_date="2011-08-20")
    link(parent, child)
    code = buy(parent)["tickets"][0]["code"]
    parent.post(f"/api/tickets/{code}/assign", json={"user_id": child_user["id"]})
    fresh = Store(store.engine)   # ca la o repornire a serverului: starea se citește din baza de date
    fresh.load()
    fresh.restore()
    assert fresh.tickets[code]["assigned_to"] == child_user["id"]


# ------------------------------------------------ notificări în timp real (SSE)


def test_fluxul_de_notificari_cere_cont():
    assert TestClient(app).get("/api/me/notifications/stream").status_code == 401


def test_fluxul_trimite_notificarea_noua_pe_loc():
    import asyncio
    import json

    from app.core import notifications

    _, user = account()
    _, other = account()
    notifications.notify(user["id"], "system", "Veche", "dinainte de conectare")

    async def run():
        gen = notifications.stream(user["id"], seconds=30, heartbeat=0.2)
        ready = await asyncio.wait_for(anext(gen), 3)
        assert ready.startswith("event: ready") and '"unread": 1' in ready
        assert notifications.stream_count(user["id"]) == 1
        # notificarea altui cont nu ajunge aici; a mea ajunge, deși e creată din alt fir de execuție.
        # Așteptăm scrierea (to_thread), ca testul să nu depindă de cât de repede programează CI-ul firele.
        assert await asyncio.to_thread(notifications.notify, other["id"], "system", "Nu e a mea", "x")
        assert await asyncio.to_thread(notifications.notify, user["id"], "gate", "Andrei a intrat în festival", "Poarta 1")
        got = None
        for _ in range(50):  # cel mult ~10 secunde (CI-ul e uneori lent)
            chunk = await asyncio.wait_for(anext(gen), 3)
            if chunk.startswith("event: notification"):
                got = json.loads(chunk.split("data: ", 1)[1])
                break
            assert chunk == ": ping\n\n"
        await gen.aclose()
        return got

    got = asyncio.run(run())
    assert got["notification"]["title"] == "Andrei a intrat în festival" and got["notification"]["kind"] == "gate"
    assert got["unread"] == 2
    assert notifications.stream_count(user["id"]) == 0          # la închidere nu rămâne nimic în urmă


def test_fluxul_are_limita_pe_cont(monkeypatch):
    from app.core import notifications

    c, user = account()
    monkeypatch.setattr(notifications, "MAX_STREAMS_PER_USER", 0)
    assert c.get("/api/me/notifications/stream").status_code == 429


def test_fluxul_prinde_si_notificarea_fara_semnal(monkeypatch):
    """Ca la o notificare creată în alt proces de server: fără semnal, fluxul o găsește la semnalul de viață."""
    import asyncio
    import json

    from app.core import notifications

    _, user = account()
    monkeypatch.setattr(notifications, "_wake", lambda user_ids: None)

    async def run():
        gen = notifications.stream(user["id"], seconds=30, heartbeat=0.1)
        await asyncio.wait_for(anext(gen), 3)
        await asyncio.to_thread(notifications.notify, user["id"], "system", "Din alt proces", "x")
        for _ in range(50):
            chunk = await asyncio.wait_for(anext(gen), 3)
            if chunk.startswith("event: notification"):
                await gen.aclose()
                return json.loads(chunk.split("data: ", 1)[1])
        await gen.aclose()

    got = asyncio.run(run())
    assert got and got["notification"]["title"] == "Din alt proces"
