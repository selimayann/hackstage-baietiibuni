"""Datele supraviețuiesc repornirii: un Store nou, pe aceeași bază, vede comanda, biletele și stocul."""
from conftest import pay, tok


def test_state_survives_restart(client, cart):
    from app.core.store import Store, store

    client.post(f"/api/cart/{cart}/items", json={"sku": "VF27-VIP3", "qty": 1})
    order = pay(client, cart).json()
    code = order["tickets"][0]["code"]
    assert client.post(f"/api/tickets/{code}/checkin", headers=tok(order)).status_code == 200
    open_cart = client.post("/api/cart").json()["id"]
    client.post(f"/api/cart/{open_cart}/items", json={"sku": "VF27-GA3", "qty": 3})

    fresh = Store(store.engine)  # ca la o repornire a serverului
    fresh.load()
    fresh.restore()
    assert fresh.orders[order["number"]]["totals"] == store.orders[order["number"]]["totals"]
    assert fresh.tickets[code]["status"] == "checked_in"
    assert fresh.stock["VF27-VIP3"] == store.stock["VF27-VIP3"]
    assert fresh.order_seq == store.order_seq
    assert fresh.orders[order["number"]]["access_token"] == order["access_token"]
    assert fresh.carts[open_cart]["items"][0]["qty"] == 3
    assert cart not in fresh.carts  # coșul plătit a fost șters și din bază
