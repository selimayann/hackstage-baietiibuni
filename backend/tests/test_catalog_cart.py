from conftest import pay, tok


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_events_and_filters(client):
    events = client.get("/api/events").json()
    assert len(events) >= 10
    assert all(e["min_price"] > 0 for e in events)
    techno = client.get("/api/events", params={"tag": "techno"}).json()
    assert 0 < len(techno) < len(events)
    assert client.get("/api/events", params={"from": "14 iulie"}).status_code == 400
    assert client.get("/api/events/nu-exista").status_code == 404


def test_transparent_price(client):
    event = client.get("/api/events/valuri-festival-2027").json()
    p = next(p for p in event["products"] if p["sku"] == "VF27-DAY")
    assert p["price_total"] == p["base_price"] + sum(f["amount"] for f in p["fees"])
    assert p["price_total"] == round(p["price_total"])  # preț rotund, fără zecimale surpriză


def test_cart_selection_coupon_and_hold(client, cart):
    assert client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-DAY", "qty": 1}).status_code == 400
    r = client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-DAY", "qty": 2, "selection": {"day": "2027-07-16"}})
    assert r.status_code == 200
    c = r.json()
    assert c["hold_expires_at"] and c["can_extend"]
    assert c["totals"]["grand_total"] == sum(i["line_total"] for i in c["items"])
    assert client.post(f"/api/cart/{cart}/coupon", json={"code": "NUEXISTA"}).status_code == 400
    assert client.post(f"/api/cart/{cart}/coupon", json={"code": "GRUP15"}).status_code == 400  # sub 4 bucăți
    c = client.post(f"/api/cart/{cart}/coupon", json={"code": "vara10"}).json()
    assert c["totals"]["discount"] > 0
    assert client.post(f"/api/cart/{cart}/extend").status_code == 200
    assert client.post(f"/api/cart/{cart}/extend").status_code == 409


def test_checkout_tickets_and_checkin(client, cart):
    before = next(p for p in client.get("/api/events/valuri-festival-2027").json()["products"] if p["sku"] == "VF27-GA3")
    client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-GA3", "qty": 2})
    assert pay(client, cart, accept_terms=False).status_code == 400
    bad = {"email": "nu-e-email", "first_name": "A", "last_name": "B", "phone": "0712345678"}
    assert pay(client, cart, contact=bad).status_code == 422
    r = pay(client, cart)
    assert r.status_code == 200, r.text
    order = r.json()
    assert order["number"].startswith("VAL-2027-") and len(order["tickets"]) == 2
    assert client.get(f"/api/cart/{cart}").status_code == 404  # coșul dispare după plată
    after = next(p for p in client.get("/api/events/valuri-festival-2027").json()["products"] if p["sku"] == "VF27-GA3")
    if before.get("stock_left") is not None:
        assert after["stock_left"] == before["stock_left"] - 2

    code = order["tickets"][0]["code"]
    t = client.post(f"/api/tickets/{code}/personalize", json={"holder_name": "Maria  Ionescu"}, headers=tok(order)).json()
    assert t["holder_name"] == "Maria Ionescu"
    assert client.post(f"/api/tickets/{code}/checkin", headers=tok(order)).json()["status"] == "checked_in"
    assert client.post(f"/api/tickets/{code}/checkin", headers=tok(order)).status_code == 409  # nu intră de două ori
    assert client.get("/api/tickets/NUEXISTA00").status_code == 404


def test_installments(client, cart):
    c = client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-GA3", "qty": 1}).json()
    assert c["installment_options"]
    opt = c["installment_options"][0]
    r = pay(client, cart, payment_method="mock_installments", installments_count=opt["count"])
    assert r.status_code == 200, r.text
    o = r.json()
    assert len(o["installments"]["schedule"]) == opt["count"]
    assert round(sum(s["amount"] for s in o["installments"]["schedule"]), 2) == o["totals"]["grand_total"]


def test_qr_is_signed():
    from app.core import services

    assert not services.verify_qr("VALURI1.FALS000000.0123456789abcdef")
    assert not services.verify_qr("orice")
