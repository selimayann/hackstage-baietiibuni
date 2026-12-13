"""Owner: Ayan. Conturile de șofer ținute de organizator, intrarea cu link și schița autobuzului."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core import db, docstore, ratelimit, staff
from app.core.store import store
from app.main import app


@pytest.fixture(autouse=True)
def _curat():
    for collection in (staff.DRIVERS, staff.LINKS):
        for key in docstore.keys(collection):
            docstore.delete(collection, key)
    with store.engine.begin() as conn:     # șoferii rămași de la alte teste nu trebuie să apară în listă
        conn.execute(update(db.users).where(db.users.c.role == "driver").values(role="fan"))


def account(role="fan", first="Ana", last="Pop"):
    c = TestClient(app)
    email = f"{uuid.uuid4().hex[:10]}@exemplu.ro"
    r = c.post("/api/auth/register", json={"email": email, "password": "parola123", "first_name": first, "last_name": last})
    user = c.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]}).json()["user"]
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == user["id"]).values(role=role))
    return c, c.get("/api/auth/me").json()["user"]


def new_driver(org, **extra):
    body = {"first_name": "Mihai", "last_name": "Dobre", "email": f"{uuid.uuid4().hex[:8]}@transport.ro", "phone": "0722 000 111",
            "note": "Linia Nord, tura de noapte"}
    return org.post("/api/organizer/drivers", json={**body, **extra})


def enter(token):
    c = TestClient(app)
    return c, c.post("/api/auth/driver-link", json={"token": token})


def test_doar_organizatorul_tine_conturile_de_soferi():
    fan, _ = account()
    assert fan.get("/api/organizer/drivers").status_code == 403
    assert new_driver(fan).status_code == 403
    assert TestClient(app).get("/api/organizer/drivers").status_code == 401


def test_cont_nou_link_de_o_singura_folosire_si_modul_sofer():
    org, _ = account("organizer")
    r = new_driver(org)
    assert r.status_code == 200, r.text
    d, link = r.json()["driver"], r.json()["link"]
    assert d["active"] and d["managed"] and d["note"] == "Linia Nord, tura de noapte" and d["last_login"] is None and d["link_expires"]
    assert len(link["token"]) >= 24 and link["token"] not in str(docstore.find(staff.LINKS))   # codul în clar nu se păstrează
    assert new_driver(org, email=d["email"]).status_code == 409           # același email
    assert new_driver(org, first_name="M").status_code == 400
    driver, entered = enter(link["token"])
    assert entered.status_code == 200 and entered.json()["user"]["role"] == "driver"
    assert driver.get("/api/bus/driver").status_code == 200              # „Modul șofer” al lui Robert îl primește
    assert enter(link["token"])[1].status_code == 401                    # o singură folosire
    assert enter("x" * 30)[1].status_code == 401
    seen = org.get("/api/organizer/drivers").json()[0]
    assert seen["last_login"] and seen["link_expires"] is None
    # parola nu o știe nimeni: cu email și parolă nu se intră
    assert TestClient(app).post("/api/auth/login", json={"email": d["email"], "password": "parola123"}).status_code == 401


def test_link_nou_il_anuleaza_pe_cel_vechi_si_linkul_expira():
    org, _ = account("organizer")
    r = new_driver(org).json()
    uid, old = r["driver"]["id"], r["link"]["token"]
    fresh = org.post(f"/api/organizer/drivers/{uid}/link").json()["token"]
    assert enter(old)[1].status_code == 401
    key = staff._sha(fresh)
    docstore.put(staff.LINKS, key, {**docstore.get(staff.LINKS, key),
                                    "expires_at": (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()})
    assert enter(fresh)[1].status_code == 401                            # expirat
    assert enter(org.post(f"/api/organizer/drivers/{uid}/link").json()["token"])[1].status_code == 200


def test_modificare_dezactivare_si_activare():
    org, _ = account("organizer")
    r = new_driver(org).json()
    uid = r["driver"]["id"]
    driver, _ = enter(r["link"]["token"])
    changed = org.patch(f"/api/organizer/drivers/{uid}", json={"last_name": "Dobrescu", "note": "Linia Sud", "phone": ""})
    assert changed.status_code == 200 and changed.json()["last_name"] == "Dobrescu" and changed.json()["first_name"] == "Mihai"
    assert changed.json()["note"] == "Linia Sud" and changed.json()["phone"] is None
    assert org.patch(f"/api/organizer/drivers/{uid}", json={"phone": "abc"}).status_code == 400
    off = org.patch(f"/api/organizer/drivers/{uid}", json={"active": False}).json()
    assert off["active"] is False and off["last_login"]                  # rămâne în listă, cu ultima intrare
    assert driver.get("/api/auth/me").json()["user"] is None             # scos din aplicație pe loc
    assert org.post(f"/api/organizer/drivers/{uid}/link").status_code == 409
    assert org.patch(f"/api/organizer/drivers/{uid}", json={"active": True}).json()["active"] is True
    again, entered = enter(org.post(f"/api/organizer/drivers/{uid}/link").json()["token"])
    assert entered.status_code == 200 and again.get("/api/bus/driver").status_code == 200
    assert org.patch("/api/organizer/drivers/999999", json={"note": "x"}).status_code == 404


def test_stergere_contul_facut_de_aici_dispare_cel_de_dinainte_pierde_doar_rolul():
    org, _ = account("organizer")
    r = new_driver(org).json()
    uid = r["driver"]["id"]
    driver, _ = enter(r["link"]["token"])
    gone = org.delete(f"/api/organizer/drivers/{uid}").json()
    assert gone["deleted"] is True and gone["drivers"] == []
    assert driver.get("/api/auth/me").json()["user"] is None
    with store.engine.connect() as conn:
        assert conn.execute(db.users.select().where(db.users.c.id == uid)).first() is None
    # un cont care exista dinainte (cu rolul pus altfel) apare în listă, dar la ștergere rămâne cont de fan
    old, user = account("driver", "Dan", "Vechi")
    assert [d["managed"] for d in org.get("/api/organizer/drivers").json()] == [False]
    kept = org.delete(f"/api/organizer/drivers/{user['id']}").json()
    assert kept["deleted"] is False and kept["drivers"] == []
    with store.engine.connect() as conn:
        assert conn.execute(db.users.select().where(db.users.c.id == user["id"])).mappings().first()["role"] == "fan"


def test_soferul_isi_seteaza_autobuzul_si_vede_schita(monkeypatch):
    org, _ = account("organizer")
    r = new_driver(org).json()
    driver, entered = enter(r["link"]["token"])
    me = entered.json()["user"]
    fan, _ = account()
    assert fan.get("/api/me/driver/bus").status_code == 403
    empty = driver.get("/api/me/driver/bus").json()
    assert empty["run"] is None and len(empty["seats"]) == 45 and empty["settings"]["custom"] is False   # autobuzul din orar
    assert driver.put("/api/me/driver/bus", json={"seats": 3}).status_code == 400
    small = driver.put("/api/me/driver/bus", json={"seats": 30, "standing": 10}).json()
    assert len(small["seats"]) == 30 and small["settings"] == {**small["settings"], "seats": 30, "standing": 10, "custom": True}
    assert [s["zone"] for s in small["seats"]].count("numbered") == 20
    assert org.get("/api/organizer/drivers").json()[0]["seats"] == 30    # organizatorul vede autobuzul lui

    def b(kind, status="paid", seat=None, bus=1, name="Ioana", **extra):
        return {"kind": kind, "status": status, "seat": seat, "bus": bus if seat else None, "first_name": name,
                "stop_name": "Constanța", **extra}

    run = {"id": "nord-to-2027-07-16-2200", "line_name": "Linia Nord", "direction": "to", "departs_at": "2027-07-16T22:00:00",
           "arrives_at": "2027-07-16T23:15:00", "buses": 2}
    booked = [b("reserved", "used", 3, name="Ana"), b("reserved", "paid", 7, name="Dan"), b("reserved", "paid", 5, bus=2, name="Alt autobuz"),
              b("reserved", "paid", 38, name="Peste"), b("standing", "used", used_by=me["id"]), b("standing")]
    free = [b("free", "used", used_by=me["id"]) for _ in range(4)]
    monkeypatch.setattr(staff, "_driving", lambda user: {"run": run, "booked": booked, "free": free})
    v = driver.get("/api/me/driver/bus").json()
    by = {s["n"]: s for s in v["seats"]}
    assert by[3] == {"n": 3, "zone": "numbered", "state": "boarded", "name": "Ana", "stop": "Constanța"}
    assert by[7]["state"] == "expected" and by[7]["name"] == "Dan" and by[5]["state"] == "free"       # locul 5 e pe autobuzul 2
    assert [n for n, s in by.items() if s["state"] == "open-taken"] == [21, 22, 23, 24]               # 4 nerezervați, ca număr
    assert v["buses"] == 2 and v["on_board"] == 6 and v["expected"] == 3 and len(v["warnings"]) == 1 and "38" in v["warnings"][0]
    assert v["levels"]["numbered"]["taken"] == 3 and v["levels"]["open"] == {"taken": 4, "total": 10, "percent": 40, "key": "liber", "label": "Liber"}
    assert v["levels"]["standing"]["key"] == "liber" and v["levels"]["all"]["total"] == 40
    assert driver.get("/api/me/driver/bus?bus=2").json()["seats"][4]["name"] == "Alt autobuz"
    assert [staff._level(t, 10)["key"] for t in (4, 5, 8, 10, 12)] == ["liber", "se-umple", "aproape-plin", "plin", "plin"]
    ratelimit.reset()
    assert org.patch(f"/api/organizer/drivers/{me['id']}", json={"seats": 52}).json()["seats"] == 52
