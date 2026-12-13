"""Owner: Ayan. Autobuzele, partea din nucleu (#276): produsul cu preț pe stație și fel de loc, biletul cu cursă și
loc, locul numerotat luat o singură dată, urcarea cu QR, pozițiile, rolul de șofer și limitele."""
import json
import time
from datetime import timedelta

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.core import auth, bus, db, demo, services, ticketkeys
from app.core.errors import Conflict, CoreError, Invalid, NotFound
from app.core.store import Store, store
from app.main import app
from tests.conftest import pay
from tests.test_market import PLAIN_SKU, buy
from tests.test_ticketkeys import live_qr, phone
from tests.test_wavez import account, link, uid, with_role

SKU, DAY = "test-bus-nord", "2027-07-10"
PRODUCT = {
    "sku": SKU, "name": "Autobuz linia Nord (test)", "kind": "transport", "base_price": 7, "stock": 1000,
    "needs_selection": "bus", "line": "nord", "seats": 20, "standing_max": 2,
    "prices": {
        "mamaia": {"seat": 60, "free": 30},                        # departe: fără locuri în picioare
        "eforie-sud": {"seat": 30, "free": 14, "standing": 7},
    },
}


@pytest.fixture(scope="module", autouse=True)
def bus_product(tmp_path_factory):
    """buses.json e al lui Robert și poate lipsi din repo: testele își pun produsul lor, prin același încărcător."""
    path = tmp_path_factory.mktemp("date") / "buses.json"
    path.write_text(json.dumps({"lines": [{"id": "nord"}], "products": [PRODUCT]}), encoding="utf-8")
    if SKU not in store.products:
        assert store.load_buses(path) == 1
    return path


def run_id() -> str:
    return f"nord-{uid()}"


def sel(kind, run=None, stop="eforie-sud", seat=None, **extra):
    out = {"date": DAY, "stop": stop, "kind": kind, **extra}
    if run:
        out.update(run=run, time="01:30")
    if seat:
        out["seat"] = seat
    return out


def add(client, selection, qty=1, cart=None):
    cart = cart or client.post("/api/cart").json()["id"]
    return cart, client.post(f"/api/cart/{cart}/items", json={"sku": SKU, "qty": qty, "selection": selection})


def buy_bus(client, selection, qty=1):
    cart, r = add(client, selection, qty)
    assert r.status_code == 200, r.text
    r = pay(client, cart)
    assert r.status_code == 200, r.text
    return r.json()


def test_buses_json_poate_lipsi_iar_un_produs_gresit_opreste_pornirea(tmp_path, bus_product):
    fresh = Store()
    assert fresh.load_buses(tmp_path / "buses.json") == 0                # fișierul lipsește: nicio eroare
    (tmp_path / "buses.json").write_text(json.dumps([{"id": "nord"}]), encoding="utf-8")
    assert fresh.load_buses(tmp_path / "buses.json") == 0                # nucleul citește doar cheia „products”
    assert fresh.load_buses(bus_product) == 1 and fresh.products[SKU]["event_slug"] is None
    for wrong in ({"prices": {}}, {"prices": {"mamaia": {"vip": 5}}}, {"needs_selection": "slot"}, {"kind": "ticket"}):
        (tmp_path / "buses.json").write_text(json.dumps({"products": [{**PRODUCT, **wrong}]}), encoding="utf-8")
        with pytest.raises(ValueError):
            Store().load_buses(tmp_path / "buses.json")


def test_pretul_vine_din_statia_de_urcare_si_felul_locului(client):
    shown = services.get_product(SKU)
    assert shown["base_price"] == 7 and shown["needs_selection"] == "bus" and shown["kind"] == "transport"
    table = bus.price_table(SKU)
    assert set(table) == {"mamaia", "eforie-sud"} and "standing" not in table["mamaia"]
    assert table["eforie-sud"]["standing"]["base_price"] == 7 and table["mamaia"]["seat"]["base_price"] == 60
    run = run_id()
    cart, r = add(client, sel("seat", run, stop="mamaia", seat="4"))
    assert r.status_code == 200, r.text
    line = r.json()["items"][0]
    assert line["unit_base"] == 60 and line["line_total"] == table["mamaia"]["seat"]["price_total"]
    assert line["selection"] == {"date": DAY, "time": "01:30", "run": run, "stop": "mamaia", "kind": "seat", "seat": "4"}
    _, r = add(client, sel("free"), qty=3, cart=cart)                    # orice cursă din zi: fără cursă și fără loc
    free = r.json()["items"][1]
    assert free["unit_base"] == 14 and free["selection"] == {"date": DAY, "stop": "eforie-sud", "kind": "free"}
    assert r.json()["totals"]["subtotal_base"] == 60 + 3 * 14
    with pytest.raises(NotFound):
        bus.price_table(PLAIN_SKU)


@pytest.mark.parametrize("selection, text", [
    (None, "stația de urcare"),
    ({"date": DAY, "stop": "vama-veche", "kind": "free"}, "stația de urcare"),
    ({"date": DAY, "stop": "mamaia", "kind": "vip"}, "felul locului"),
    ({"date": DAY, "stop": "mamaia", "kind": "standing", "run": "r1", "time": "01:30"}, "în picioare"),
    ({"date": "10 iulie", "stop": "mamaia", "kind": "free"}, "ziua"),
    ({"date": DAY, "stop": "mamaia", "kind": "seat", "seat": "4"}, "cursa"),
    ({"date": DAY, "stop": "mamaia", "kind": "seat", "run": "r1", "seat": "4"}, "ora"),
    ({"date": DAY, "stop": "mamaia", "kind": "seat", "run": "r1", "time": "01:30"}, "între 1 și 20"),
    ({"date": DAY, "stop": "mamaia", "kind": "seat", "run": "r1", "time": "01:30", "seat": "21"}, "între 1 și 20"),
])
def test_ce_s_a_ales_e_verificat(client, selection, text):
    _, r = add(client, selection)
    assert r.status_code == 400 and text in r.json()["detail"], r.text


def test_un_loc_numerotat_se_ia_o_singura_data(client):
    run = run_id()
    cart, r = add(client, sel("seat", run, seat="7"))
    assert r.status_code == 200, r.text
    uid_ = r.json()["items"][0]["uid"]
    # un loc e pentru un singur om: nici două bucăți, nici același loc adăugat a doua oară
    assert client.patch(f"/api/cart/{cart}/items/{uid_}", json={"qty": 2}).status_code == 400
    assert add(client, sel("seat", run, seat="7"), cart=cart)[1].status_code == 400
    assert bus.occupancy(run) == {"run_id": run, "seats_taken": [], "seats_held": ["7"], "standing": 0, "standing_held": 0}
    # altcineva nu-l poate lua cât e ținut în coș, dar poate lua locul de alături
    other = TestClient(app)
    _, r = add(other, sel("seat", run, seat="7"))
    assert r.status_code == 409 and "Locul 7" in r.json()["detail"]
    other_cart, r = add(other, sel("seat", run, seat="8"))
    assert r.status_code == 200, r.text
    order = pay(client, cart).json()
    ticket = order["tickets"][0]
    assert ticket["run_id"] == run and ticket["seat"] == "7" and ticket["valid_on"] == f"{DAY} 01:30"
    assert ticket["qr_payload"].startswith("VALURI1.") and ticket["product_name"] == PRODUCT["name"]
    assert bus.occupancy(run)["seats_taken"] == ["7"] and bus.occupancy(run)["seats_held"] == ["8"]
    assert add(other, sel("seat", run, seat="7"))[1].status_code == 409          # plătit: rămâne luat
    assert add(other, sel("seat", run_id(), seat="7"))[1].status_code == 200     # același loc, altă cursă
    # cursa și locul ajung în tabelul de bilete și în tabelul de locuri
    with store.engine.connect() as conn:
        row = conn.execute(select(db.tickets.c.run_id, db.tickets.c.seat).where(db.tickets.c.code == ticket["code"])).one()
        taken = conn.execute(select(db.bus_seats.c.ticket_code).where(db.bus_seats.c.run_id == run)).scalars().all()
    assert tuple(row) == (run, "7") and taken == [ticket["code"]]
    assert pay(other, other_cart).status_code == 200


def test_doua_plati_pe_acelasi_loc_baza_o_opreste_pe_a_doua(client):
    run = run_id()
    cart, r = add(client, sel("seat", run, seat="3"))
    assert r.status_code == 200, r.text
    bus.claim_seats(run, ["3"])           # între timp, locul a fost luat din alt proces (sau dat de șofer pe loc)
    with pytest.raises(Conflict):
        bus.claim_seats(run, ["2", "3"])  # toate sau niciunul
    assert bus.seats_paid(run) == {"3"}
    before = len(store.orders)
    r = pay(client, cart)
    assert r.status_code == 409 and "Locul 3" in r.json()["detail"]
    assert len(store.orders) == before and client.get(f"/api/cart/{cart}").json()["items"]     # nimic plătit, coșul rămâne
    assert bus.release_seats(run, ["3"]) == 1 and pay(client, cart).status_code == 200


def test_in_picioare_cel_mult_cat_spune_produsul(client):
    run = run_id()
    assert add(client, sel("standing", run), qty=3)[1].status_code == 409
    cart, r = add(client, sel("standing", run), qty=2)
    assert r.status_code == 200 and r.json()["items"][0]["unit_base"] == 7
    other = TestClient(app)
    _, r = add(other, sel("standing", run))
    assert r.status_code == 409 and "în picioare" in r.json()["detail"]
    order = pay(client, cart).json()
    assert [(t["run_id"], t["seat"]) for t in order["tickets"]] == [(run, None), (run, None)]
    assert bus.occupancy(run)["standing"] == 2 and add(other, sel("standing", run))[1].status_code == 409
    assert add(other, sel("standing", run_id()))[1].status_code == 200       # altă cursă are locurile ei


def test_regulile_lui_robert_se_aplica_la_adaugare_si_la_plata(client, monkeypatch):
    seen = []

    def check_availability(sku, qty, selection):
        seen.append((sku, qty, selection["kind"]))
        if selection["stop"] == "mamaia":
            raise Conflict("Rezervarea se închide cu o oră înainte de plecare.")

    monkeypatch.setattr(bus, "_hook", lambda: check_availability)
    _, r = add(client, sel("free", stop="mamaia"))
    assert r.status_code == 409 and r.json()["detail"] == "Rezervarea se închide cu o oră înainte de plecare."
    cart, r = add(client, sel("free"), qty=2)
    assert r.status_code == 200 and pay(client, cart).status_code == 200
    assert seen == [(SKU, 1, "free"), (SKU, 2, "free"), (SKU, 2, "free")]


def test_urcarea_cu_qr_pe_cursa_biletului():
    owner, user = account()
    run = run_id()
    ticket = buy_bus(owner, sel("seat", run, seat="5"))["tickets"][0]
    code, qr = ticket["code"], ticket["qr_payload"]
    info = bus.ticket(code)
    assert (info["run_id"], info["seat"], info["kind"], info["stop"], info["date"], info["time"], info["line"]) == (
        run, "5", "seat", "eforie-sud", DAY, "01:30", "nord")
    assert info["owner_id"] == user["id"] and [t["code"] for t in bus.tickets_of(user["id"])] == [code]
    with pytest.raises(Invalid):
        bus.board(qr[:-1] + ("0" if qr[-1] != "0" else "1"), run, DAY)        # semnătură greșită
    with pytest.raises(Conflict, match="altă cursă"):
        bus.board(qr, run_id(), DAY)
    assert bus.ticket(code)["status"] == "valid"
    done = bus.board(qr, run, DAY)
    assert done["status"] == "checked_in" and done["seat"] == "5" and done["checked_in_at"]
    with pytest.raises(Conflict, match="deja folosit"):
        bus.board(qr, run, DAY)
    # un bilet de concert nu urcă în autobuz și nu e consumat de încercare
    concert = buy(owner)["tickets"][0]
    with pytest.raises(Invalid, match="nu e de autobuz"):
        bus.board(concert["qr_payload"], run, DAY)
    assert owner.get(f"/api/tickets/{concert['code']}").json()["status"] == "valid"
    with pytest.raises(Invalid):
        bus.ticket(concert["code"])


def test_biletul_fara_loc_urca_pe_orice_cursa_din_ziua_lui_iar_cel_activat_doar_cu_codul_viu():
    ticketkeys._last_alert.clear()
    owner, _ = account()
    first, second = buy_bus(owner, sel("free"), qty=2)["tickets"]
    assert first["run_id"] is None and first["seat"] is None and first["valid_on"] == DAY
    assert bus.free_tickets(DAY, SKU) >= 2 and bus.free_tickets("2027-07-11", SKU) == 0
    with pytest.raises(Conflict, match="valabil pe"):
        bus.board(first["qr_payload"], run_id(), "2027-07-11")
    with pytest.raises(Conflict, match="altă linie"):
        bus.board(first["qr_payload"], run_id(), DAY, line="sud")
    assert bus.board(first["qr_payload"], run_id(), DAY, line="nord")["status"] == "checked_in"
    # al doilea e activat pe telefon: QR-ul fix (o captură) e refuzat, cel viu urcă
    key, pub = phone()
    assert owner.post(f"/api/tickets/{second['code']}/device-key", json={"public_key": pub}).status_code == 200
    with pytest.raises(Invalid, match="codul viu"):
        bus.board(second["qr_payload"], run_id(), DAY)
    with pytest.raises(Invalid, match="expirat"):
        bus.board(live_qr(key, second["code"], int(time.time()) - 120), run_id(), DAY)
    assert bus.board(live_qr(key, second["code"]), run_id(), DAY)["status"] == "checked_in"


def test_parintele_rezerva_locul_copilului_iar_copilul_urca_cu_qr_ul_lui():
    """Din pagina Familie: părintele pune în coș locul pentru copil (`for_user_id`), plătește (simulat), iar biletul
    trece singur la copil. Copilul îl vede cu QR, îl activează pe telefonul lui și urcă; telefonul părintelui nu."""
    ticketkeys._last_alert.clear()
    parent, parent_user = account(first_name="Maria")
    child, child_user = account(first_name="Andrei", birth_date="2011-08-20")
    stranger, stranger_user = account()
    link(parent, child)
    run = run_id()

    # doar pentru copiii legați de cont, și doar cu cont
    cart = parent.post("/api/cart").json()["id"]
    body = {"sku": SKU, "qty": 1, "selection": sel("seat", run, seat="9")}
    assert parent.post(f"/api/cart/{cart}/items", json={**body, "for_user_id": stranger_user["id"]}).status_code == 403
    guest = TestClient(app)
    guest_cart = guest.post("/api/cart").json()["id"]
    assert guest.post(f"/api/cart/{guest_cart}/items", json={**body, "for_user_id": child_user["id"]}).status_code == 403

    r = parent.post(f"/api/cart/{cart}/items", json={**body, "for_user_id": child_user["id"]})
    assert r.status_code == 200, r.text
    line = r.json()["items"][0]
    assert (line["for_user_id"], line["for_name"]) == (child_user["id"], "Andrei")
    order = pay(parent, cart).json()
    ticket = order["tickets"][0]
    assert order["items"][0]["for_name"] == "Andrei"
    assert ticket["assigned_to"] == child_user["id"] and ticket["holder_name"] == "Andrei Pop" and ticket["seat"] == "9"

    # copilul îl vede cu QR (în „Primite de la familie” și la autobuzele lui) și e anunțat; cumpărător rămâne părintele
    given = child.get("/api/me/tickets").json()
    assert [(t["code"], t["can_manage"]) for t in given] == [(ticket["code"], False)]
    assert given[0]["qr_payload"].startswith("VALURI1.") and given[0]["run_id"] == run
    assert ticket["code"] in [t["code"] for t in bus.tickets_of(child_user["id"])]
    assert any(n["link"] == f"/bilet/{ticket['code']}" for n in child.get("/api/me/notifications").json())
    assert bus.ticket(ticket["code"])["owner_id"] == parent_user["id"]

    # biletul dat copilului îl activează doar copilul: QR-ul de urcare e al lui
    parent_key, parent_pub = phone()
    assert parent.post(f"/api/tickets/{ticket['code']}/device-key", json={"public_key": parent_pub}).status_code == 403
    assert stranger.post(f"/api/tickets/{ticket['code']}/device-key", json={"public_key": parent_pub}).status_code == 403
    key, pub = phone()
    assert child.post(f"/api/tickets/{ticket['code']}/device-key", json={"public_key": pub}).status_code == 200
    with pytest.raises(Invalid, match="codul viu"):
        bus.board(ticket["qr_payload"], run, DAY)                                  # QR-ul fix (o captură) nu mai urcă
    with pytest.raises(Invalid, match="telefonul proprietarului"):
        bus.board(live_qr(parent_key, ticket["code"]), run, DAY)                   # nici codul semnat de alt telefon
    assert bus.board(live_qr(key, ticket["code"]), run, DAY)["status"] == "checked_in"


def test_locul_pentru_copil_nu_se_plateste_daca_legatura_s_a_rupt():
    parent, _ = account()
    child, child_user = account(birth_date="2011-08-20")
    link(parent, child)
    cart = parent.post("/api/cart").json()["id"]
    r = parent.post(f"/api/cart/{cart}/items", json={"sku": SKU, "qty": 1, "selection": sel("free"), "for_user_id": child_user["id"]})
    assert r.status_code == 200, r.text
    assert child.delete(f"/api/family/{parent.get('/api/auth/me').json()['user']['id']}").status_code == 200
    before = len(store.orders)
    r = pay(parent, cart)
    assert r.status_code == 403 and "Familie" in r.json()["detail"]
    assert len(store.orders) == before and parent.get(f"/api/cart/{cart}").json()["items"]   # nimic plătit
    # fără copil, același loc se cumpără pentru tine: linia nouă nu se amestecă cu cea pentru copil
    _, r = add(parent, sel("free"), cart=cart)
    assert [it["for_user_id"] for it in r.json()["items"]] == [child_user["id"], None]


def test_ultima_pozitie_a_fiecarei_curse():
    a, b = run_id(), run_id()
    assert bus.position(a) is None
    first = bus.set_position(a, 43.85, 28.57, heading=370, speed=42.5)
    assert first["heading"] == 10 and first["speed"] == 42.5 and first["at"].endswith("+00:00")
    bus.set_position(a, 43.86, 28.58)                       # o înlocuiește pe cea veche: fără istoric
    bus.set_position(b, 43.80, 28.60, speed=-3)
    assert bus.position(a) | {"at": ""} == {"run_id": a, "lat": 43.86, "lng": 28.58, "heading": None, "speed": None, "at": ""}
    assert bus.position(b)["speed"] == 0
    mine = [p for p in bus.positions() if p["run_id"] in (a, b)]
    assert len(mine) == 2
    with store.engine.begin() as conn:                      # cursa b n-a mai trimis nimic de 10 minute
        conn.execute(update(db.bus_positions).where(db.bus_positions.c.run_id == b)
                     .values(at=bus._now() - timedelta(minutes=10)))
    assert [p["run_id"] for p in bus.positions(max_age_seconds=60) if p["run_id"] in (a, b)] == [a]
    bus.clear_position(a)
    assert bus.position(a) is None
    for lat, lng in ((91, 28), (43, 181)):
        with pytest.raises(Invalid):
            bus.set_position(a, lat, lng)


def test_rolul_de_sofer_si_contul_de_demo(monkeypatch):
    probe = FastAPI()

    @probe.exception_handler(CoreError)
    def _err(_, exc):
        from fastapi.responses import JSONResponse

        return JSONResponse({"detail": exc.message}, status_code=exc.status)

    @probe.get("/mod-sofer")
    def _driver_only(user: dict = Depends(auth.require_role("driver"))):
        return {"role": user["role"]}

    driver, user = with_role("driver")
    assert user["role"] == "driver"
    fan, _ = account()
    for client, status in ((driver, 200), (fan, 403), (TestClient(app), 401)):
        probe_client = TestClient(probe)
        probe_client.cookies.update(client.cookies)
        r = probe_client.get("/mod-sofer")
        assert r.status_code == status, r.text
    assert "șofer" in TestClient(probe, cookies=fan.cookies).get("/mod-sofer").json()["detail"]
    # un cont nu-și poate da singur rolul
    assert fan.patch("/api/auth/me", json={"first_name": "Ana", "last_name": "Pop", "role": "driver"}).status_code in (200, 422)
    assert fan.get("/api/auth/me").json()["user"]["role"] == "fan"
    # contul de demo: același Mihai e șoferul de autobuz și șoferul NIBIRU Certified din carpooling
    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-1")
    demo.seed()
    shown = next(a for a in TestClient(app).get("/api/demo/accounts").json()["accounts"] if a["email"] == "sofer@wavez.demo")
    assert shown["kind"] == "driver" and shown["label"] == "Șofer"
    mihai = TestClient(app)
    assert mihai.post("/api/demo/login", json={"email": "sofer@wavez.demo"}).json()["user"]["role"] == "driver"
    me = mihai.get("/api/me/carpool").json()["driver"]
    assert me["certified"] is True and me["state"] == "verified"


def test_limitele_pentru_pozitie_si_scanare(client):
    for path, limit in (("/api/bus/position", 30), ("/api/bus/scan", 60)):
        codes = [client.post(path, json={}).status_code for _ in range(limit + 1)]
        assert 429 not in codes[:limit] and codes[limit] == 429, path
