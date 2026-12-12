"""Problemele găsite la verificarea de securitate (issue-urile #24–#27): fiecare are testul ei."""
from conftest import CONTACT, make_user, pay, tok


def _order(client, sku="VF27-GA3", qty=1, **extra):
    cart = client.post("/api/cart").json()["id"]
    client.post(f"/api/cart/{cart}/items", json={"sku": sku, "qty": qty})
    r = pay(client, cart, **extra)
    assert r.status_code == 200, r.text
    return r.json()


# ---- #24: comenzile nu se mai văd ghicind numărul


def test_order_needs_token_or_owner(client):
    order = _order(client)
    n = order["number"]
    assert len(order["access_token"]) >= 24
    assert client.get(f"/api/orders/{n}").status_code == 404  # doar numărul nu ajunge
    assert client.get(f"/api/orders/{n}", headers={"X-Order-Token": "ghicit"}).status_code == 404
    r = client.get(f"/api/orders/{n}", headers=tok(order))
    assert r.status_code == 200 and r.json()["contact"]["email"] == CONTACT["email"]
    # același răspuns pentru o comandă care nu există și pentru una la care nu ai acces
    assert client.get("/api/orders/VAL-2027-999999").json() == client.get(f"/api/orders/{n}").json()


def test_owner_account_sees_order_without_token(client):
    make_user(client, "proprietar@exemplu.ro")
    order = _order(client)
    assert client.get(f"/api/orders/{order['number']}").status_code == 200  # contul care a cumpărat
    client.post("/api/auth/logout")
    make_user(client, "strain@exemplu.ro")
    assert client.get(f"/api/orders/{order['number']}").status_code == 404  # alt cont


# ---- #25: biletul îl schimbă doar cumpărătorul


def test_ticket_changes_need_owner(client):
    order = _order(client)
    code = order["tickets"][0]["code"]
    seen = client.get(f"/api/tickets/{code}").json()  # cu linkul de partajare îl vezi...
    assert seen["status"] == "valid" and not seen["can_manage"] and not seen["can_personalize"]
    # ...dar nu îl poți schimba
    assert client.post(f"/api/tickets/{code}/personalize", json={"holder_name": "Hoț Bilet"}).status_code == 403
    assert client.post(f"/api/tickets/{code}/checkin").status_code == 403
    assert client.get(f"/api/tickets/{code}").json()["status"] == "valid"

    mine = client.get(f"/api/tickets/{code}", headers=tok(order)).json()
    assert mine["can_manage"] and mine["can_personalize"]
    assert client.post(f"/api/tickets/{code}/checkin", headers=tok(order)).json()["status"] == "checked_in"


def test_token_of_another_order_does_not_work(client):
    a, b = _order(client), _order(client)
    code = a["tickets"][0]["code"]
    assert client.post(f"/api/tickets/{code}/checkin", headers=tok(b)).status_code == 403


def test_staff_checkin_needs_key_and_signed_qr(client, monkeypatch):
    order = _order(client, qty=2)
    t1, t2 = order["tickets"]
    body = {"qr_payload": t1["qr_payload"]}
    # fără STAFF_KEY configurat, check-in-ul la poartă e oprit
    assert client.post(f"/api/tickets/{t1['code']}/checkin", json=body, headers={"X-Staff-Key": "orice"}).status_code == 403
    monkeypatch.setenv("STAFF_KEY", "cheia-portii")
    assert client.post(f"/api/tickets/{t1['code']}/checkin", json=body, headers={"X-Staff-Key": "gresita"}).status_code == 403
    key = {"X-Staff-Key": "cheia-portii"}
    fake = {"qr_payload": f"VALURI1.{t1['code']}.0123456789abcdef"}
    assert client.post(f"/api/tickets/{t1['code']}/checkin", json=fake, headers=key).status_code == 400  # semnătură falsă
    assert client.post(f"/api/tickets/{t2['code']}/checkin", json=body, headers=key).status_code == 400  # QR-ul altui bilet
    assert client.post(f"/api/tickets/{t1['code']}/checkin", json=body, headers=key).json()["status"] == "checked_in"
    assert client.post(f"/api/tickets/{t1['code']}/checkin", json=body, headers=key).status_code == 409


# ---- #26: un cont făcut cu emailul altcuiva nu îi preia comenzile


def test_demo_account_does_not_take_over_guest_orders(client):
    victim = _order(client, contact={**CONTACT, "email": "victima@exemplu.ro"})
    make_user(client, "victima@exemplu.ro")  # în demo, codul e pe ecran: oricine poate face asta
    assert client.get("/api/me/orders").json() == []
    assert client.get(f"/api/orders/{victim['number']}").status_code == 404


def test_code_is_not_returned_unless_demo_is_on(client, monkeypatch):
    from app.core import auth

    sent = {}
    monkeypatch.setenv("OTP_DEMO", "0")
    monkeypatch.setattr(auth, "_deliver_code", lambda email, code: sent.update({email: code}))
    order = _order(client, contact={**CONTACT, "email": "real@exemplu.ro"})
    r = client.post("/api/auth/register", json={"email": "real@exemplu.ro", "password": "parola123", "first_name": "A", "last_name": "B"})
    assert r.json()["demo_code"] is None  # codul nu ajunge în browser
    assert client.post("/api/auth/verify", json={"email": "real@exemplu.ro", "code": sent["real@exemplu.ro"]}).status_code == 200
    # emailul a fost confirmat pe bune, deci comenzile de vizitator cu acest email se leagă de cont
    assert [o["number"] for o in client.get("/api/me/orders").json()] == [order["number"]]


def test_demo_is_off_by_default(monkeypatch):
    from app.core import auth

    monkeypatch.delenv("OTP_DEMO", raising=False)
    assert not auth.demo_mode()


# ---- #27: limita de request-uri nu se ocolește cu antete false


def _bad_login(client, headers):
    return client.post("/api/auth/login", json={"email": "x@exemplu.ro", "password": "gresita123"}, headers=headers).status_code


def test_rate_limit_ignores_spoofed_headers(client, monkeypatch):
    monkeypatch.delenv("TRUSTED_IP_HEADER", raising=False)
    codes = [_bad_login(client, {"X-Real-IP": f"10.0.0.{i}", "X-Forwarded-For": f"10.1.0.{i}", "CF-Connecting-IP": f"10.2.0.{i}"}) for i in range(12)]
    assert codes[:10] == [401] * 10 and codes[10:] == [429, 429]


def test_rate_limit_uses_only_the_trusted_header(client, monkeypatch):
    monkeypatch.setenv("TRUSTED_IP_HEADER", "x-real-ip")
    # proxy-ul nostru pune X-Real-IP; X-Forwarded-For de la client nu contează
    codes = [_bad_login(client, {"X-Real-IP": "203.0.113.7", "X-Forwarded-For": f"10.1.0.{i}"}) for i in range(11)]
    assert codes[-1] == 429
    assert _bad_login(client, {"X-Real-IP": "203.0.113.8"}) == 401  # alt client real, altă limită


def test_forwarded_for_uses_the_entry_added_by_our_proxy(client, monkeypatch):
    monkeypatch.setenv("TRUSTED_IP_HEADER", "x-forwarded-for")
    monkeypatch.setenv("TRUSTED_PROXY_HOPS", "1")
    # clientul pune ce vrea la început; ultima intrare e cea adăugată de proxy
    codes = [_bad_login(client, {"X-Forwarded-For": f"10.9.9.{i}, 203.0.113.9"}) for i in range(11)]
    assert codes[-1] == 429


# ------------------------------------------------ coșul unui cont răspunde doar acelui cont (#160)


def test_cosul_unui_cont_nu_poate_fi_citit_schimbat_sau_platit_de_altcineva(client):
    from tests.test_wavez import account

    owner, _ = account()
    other, _ = account()
    cart = owner.post("/api/cart").json()["id"]
    item = owner.post(f"/api/cart/{cart}/items", json={"sku": "LV0710-GA", "qty": 1}).json()["items"][0]["uid"]
    for who in (client, other):                      # un vizitator și un alt cont
        assert who.get(f"/api/cart/{cart}").status_code == 404
        assert who.post(f"/api/cart/{cart}/items", json={"sku": "LV0710-GA", "qty": 1}).status_code == 404
        assert who.patch(f"/api/cart/{cart}/items/{item}", json={"qty": 5}).status_code == 404
        assert who.delete(f"/api/cart/{cart}/items/{item}").status_code == 404
        assert who.post(f"/api/cart/{cart}/coupon", json={"code": "VARA10"}).status_code == 404
        assert who.delete(f"/api/cart/{cart}/coupon").status_code == 404
        assert who.post(f"/api/cart/{cart}/extend").status_code == 404
        assert pay(who, cart).status_code == 404
    view = owner.get(f"/api/cart/{cart}").json()
    assert [(i["uid"], i["qty"]) for i in view["items"]] == [(item, 1)] and view["coupon"] is None
    assert pay(owner, cart).status_code == 200


def test_cosul_unui_vizitator_devine_al_contului_la_prima_actiune(client):
    from tests.test_wavez import account

    cart = client.post("/api/cart").json()["id"]
    assert client.post(f"/api/cart/{cart}/items", json={"sku": "LV0710-GA", "qty": 1}).status_code == 200
    assert client.get(f"/api/cart/{cart}").status_code == 200           # vizitatorul își vede coșul, ca până acum
    buyer, _ = account()                                                 # intră în cont cu același coș
    assert buyer.get(f"/api/cart/{cart}").status_code == 200
    assert client.get(f"/api/cart/{cart}").status_code == 404           # de acum e doar al contului
    other, _ = account()
    assert other.get(f"/api/cart/{cart}").status_code == 404
    assert pay(buyer, cart).status_code == 200


def test_cosul_ramane_al_contului_si_dupa_repornire(client):
    from app.core.store import Store, store
    from tests.test_wavez import account

    owner, _ = account()
    other, _ = account()
    cart = owner.post("/api/cart").json()["id"]
    owner.post(f"/api/cart/{cart}/items", json={"sku": "LV0710-GA", "qty": 1})
    fresh = Store(store.engine)
    fresh.load()
    fresh.restore()
    assert fresh.carts[cart]["user_id"] == store.carts[cart]["user_id"] is not None
    assert other.get(f"/api/cart/{cart}").status_code == 404
