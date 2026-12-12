"""Owner: Ayan. Zona părinților: limita zilei, ziua copilului, „vino la mine” și cererea de ajutor."""
import uuid

import pytest
from sqlalchemy import update

from app.core import auth, db, family, location, wallet
from app.core.store import store
from tests.conftest import make_user


def _login(client, email):
    r = client.post("/api/auth/login", json={"email": email, "password": "parola123"})
    assert r.status_code == 200, r.text


@pytest.fixture
def pair(client):
    """Un părinte și un copil minor, legați, cu 100 de lei în portofelul copilului."""
    tag = uuid.uuid4().hex[:8]   # baza e aceeași pentru toate testele: conturi noi la fiecare
    parent = make_user(client, f"parinte-{tag}@exemplu.ro")
    code = client.post("/api/family/invite").json()["code"]
    child = make_user(client, f"copil-{tag}@exemplu.ro")
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == child["id"]).values(birth_date="2011-08-20"))
    assert client.post("/api/family/join", json={"code": code}).status_code == 200
    _login(client, parent["email"])
    assert client.post("/api/wallet/topup", json={"amount": 100, "for_user_id": child["id"]}).status_code == 200
    return parent, child


def _notes(client):
    return [n["title"] for n in client.get("/api/me/notifications").json()]


def _cheap():
    return min((m for m in wallet.menu() if not m["adults_only"]), key=lambda m: m["price"])


def test_limita_zilei_opreste_plata_si_anunta_parintele(client, pair):
    parent, child = pair
    item = _cheap()
    r = client.put(f"/api/family/{child['id']}/limit", json={"daily_limit": 10})
    assert r.status_code == 200, r.text
    kid = next(m for m in r.json() if m["user_id"] == child["id"])
    assert kid["daily_limit"] == 10 and kid["spent_today"] == 0 and kid["sos"] is None

    qty = int(10 // item["price"]) + 1   # trece de limită
    _login(client, child["email"])
    r = client.post("/api/wallet/pay", json={"sku": item["sku"], "qty": qty})
    assert r.status_code == 409 and "limita" in r.text
    assert client.get("/api/wallet").json()["balance"] == 100   # nu s-a luat nimic
    assert client.get("/api/family/me/safety").json()["daily_limit"] == 10

    _login(client, parent["email"])
    assert any("a atins limita" in t for t in _notes(client))
    day = client.get(f"/api/family/{child['id']}/day").json()
    assert [e["kind"] for e in day["events"]] == ["refused", "topup"]
    assert item["name"] not in str(day)   # părintele vede suma, nu produsul

    # fără limită, plata trece și apare în ziua copilului, tot fără produs
    assert client.put(f"/api/family/{child['id']}/limit", json={"daily_limit": None}).status_code == 200
    _login(client, child["email"])
    assert client.post("/api/wallet/pay", json={"sku": item["sku"], "qty": 1}).status_code == 200
    _login(client, parent["email"])
    day = client.get(f"/api/family/{child['id']}/day").json()
    assert day["events"][0]["kind"] == "purchase" and day["spent_today"] == item["price"]
    assert item["name"] not in str(day)


def test_limita_se_aplica_si_la_plata_cu_bratara(client, pair, monkeypatch):
    parent, child = pair
    monkeypatch.setenv("GATE_API_KEY", "cheie-test")
    item = _cheap()
    family.set_wristband(child["id"], "Copil Test", rfid_uid="DEADBEEF")
    client.put(f"/api/family/{child['id']}/limit", json={"daily_limit": 10})
    body = {"rfid_uid": "DEADBEEF", "sku": item["sku"], "qty": int(10 // item["price"]) + 1, "stand": "Standul de test"}
    r = client.post("/api/wallet/band-pay", json=body, headers={"apikey": "cheie-test"})
    assert r.status_code == 200 and r.json() == {"ok": False, "name": None, "balance": None, "total": None,
                                                 "reason": "Limita zilei atinsă"}


def test_alcoolul_refuzat_apare_in_ziua_copilului(client, pair):
    parent, child = pair
    beer = next(m for m in wallet.menu() if m["adults_only"])
    _login(client, child["email"])
    assert client.post("/api/wallet/pay", json={"sku": beer["sku"], "qty": 1}).status_code == 403
    _login(client, parent["email"])
    assert any("a încercat să cumpere" in t for t in _notes(client))
    day = client.get(f"/api/family/{child['id']}/day").json()
    assert day["events"][0]["kind"] == "refused" and "18+" in day["events"][0]["title"]


def test_doar_parintele_copilului(client, pair):
    parent, child = pair
    make_user(client, f"strain-{uuid.uuid4().hex[:8]}@exemplu.ro")
    cid = child["id"]
    assert client.get(f"/api/family/{cid}/day").status_code == 403
    assert client.put(f"/api/family/{cid}/limit", json={"daily_limit": 50}).status_code == 403
    assert client.post(f"/api/family/{cid}/call", json={}).status_code == 403
    assert client.post(f"/api/family/{cid}/sos/ack").status_code == 403
    assert client.delete(f"/api/family/{cid}/sos").status_code == 403
    assert client.post("/api/family/sos", json={}).status_code == 409   # fără părinte legat
    _login(client, parent["email"])
    assert client.put(f"/api/family/{cid}/limit", json={"daily_limit": 5}).status_code == 400   # sub minim


def test_cererea_de_ajutor_ajunge_la_parinte_cu_locul(client, pair):
    parent, child = pair
    zone = location.zones()[0]
    _login(client, child["email"])
    kid = auth.get_user(child["id"])
    location.set_sharing(kid, True)
    location.set_place(child["id"], zone["slug"])
    r = client.post("/api/family/sos", json={"note": "m-am pierdut de prieteni"})
    assert r.status_code == 200 and r.json()["zone"] == zone["slug"]
    assert client.get("/api/family/me/safety").json()["sos"]["zone"] == zone["slug"]

    _login(client, parent["email"])
    assert any("are nevoie de tine" in t for t in _notes(client))
    kid = next(m for m in client.get("/api/family").json() if m["user_id"] == child["id"])
    assert kid["sos"]["note"] == "m-am pierdut de prieteni" and kid["sos"]["ack_by"] is None
    assert client.post(f"/api/family/{child['id']}/sos/ack").json()["ack_by"] == parent["first_name"]

    _login(client, child["email"])
    assert any("vine la tine" in t for t in _notes(client))
    assert client.delete(f"/api/family/{child['id']}/sos").status_code == 200   # „sunt bine”
    assert client.get("/api/family/me/safety").json()["sos"] is None
    _login(client, parent["email"])
    assert any("e bine" in t for t in _notes(client))


def test_vino_la_mine(client, pair):
    parent, child = pair
    zone = location.zones()[0]
    r = client.post(f"/api/family/{child['id']}/call", json={"zone": zone["slug"], "note": "plecăm în 10 minute"})
    assert r.status_code == 200 and r.json()["zone_name"] == zone["name"]
    assert client.post(f"/api/family/{child['id']}/call", json={"zone": "nu-exista"}).status_code == 400

    _login(client, child["email"])
    assert any("te cheamă" in t for t in _notes(client))
    mom = next(m for m in client.get("/api/family").json() if m["relation"] == "parent")
    assert mom["call"]["zone"] == zone["slug"]
    assert client.post(f"/api/family/{parent['id']}/call/answer").status_code == 200
    assert next(m for m in client.get("/api/family").json() if m["relation"] == "parent")["call"] is None
    _login(client, parent["email"])
    assert any("vine spre tine" in t for t in _notes(client))
