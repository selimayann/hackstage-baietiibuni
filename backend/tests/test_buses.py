"""Drum: autobuzele spre NIBIRU (Robert, #276). Prețuri, rezervări, QR la șofer, autobuze pe hartă."""
from datetime import datetime, timedelta

import pytest

from app.buses import bookings, live, schedule as sc
from app.core import docstore
from tests.test_wavez import account, with_role

TZ = sc.TZ


@pytest.fixture(autouse=True)
def at_noon(monkeypatch):
    """„Acum” = o zi fixă, la 12:00, ca plecările să fie mereu în viitor."""
    noon = datetime(2027, 7, 16, 12, 0, tzinfo=TZ)
    monkeypatch.setattr(sc, "now", lambda: noon)
    for col in (bookings.COL, bookings.EXTRA):
        for k in docstore.keys(col):
            docstore.delete(col, k)
    live._real.clear()
    live._driving.clear()
    return noon


def test_pretul_dupa_distanta_rezervat_dublu_in_picioare_jumatate():
    assert sc.price("nord", "mamaia", "free") == 35 and sc.price("nord", "mamaia", "reserved") == 70
    assert sc.price("nord", "eforie-sud", "standing") == 8           # 15 / 2, rotunjit
    assert sc.standing_allowed("nord", "eforie-sud") and not sc.standing_allowed("nord", "mamaia")


def test_plecari_la_30_de_minute_si_mai_multe_autobuze_la_orele_aglomerate():
    runs = [sc.build_run(r) for r in sc.runs_for("sud", "to", datetime(2027, 7, 16).date())]
    times = [r["departs_at"][11:16] for r in runs]
    assert times[:3] == ["06:00", "06:30", "07:00"]
    assert next(r for r in runs if r["departs_at"][11:16] == "18:00")["buses"] == 2
    back = {sc.build_run(r)["departs_at"][11:16]: sc.build_run(r)["buses"] for r in sc.runs_for("sud", "back", datetime(2027, 7, 16).date())}
    assert back["00:30"] == 3 and back["00:15"] == 3 and back["23:45"] == 2   # după concerte, la 15 minute


def test_rezervare_loc_numerotat_qr_si_scanare_la_sofer(at_noon):
    fan, user = account(first_name="Ioana")
    rid = sc.run_id("nord", "to", at_noon.date(), 17 * 60)
    r = fan.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "eforie-nord", "kind": "reserved",
                                        "run_id": rid, "bus": 1, "seat": 14})
    assert r.status_code == 200, r.text
    b = r.json()
    assert (b["bus"], b["seat"], b["price"], b["at"][11:16]) == (1, 14, 40, "17:40")
    other, _ = account()
    taken = other.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "mamaia", "kind": "reserved",
                                              "run_id": rid, "bus": 1, "seat": 14})
    assert taken.status_code == 400 and "tocmai a fost luat" in taken.json()["detail"]
    assert [1, 14] in fan.get(f"/api/bus/runs/{rid}").json()["taken"]

    driver, _ = with_role("organizer")
    assert driver.post("/api/bus/driver/start", json={"run_id": rid}).status_code == 200
    ok = driver.post("/api/bus/driver/scan", json={"token": b["qr"]}).json()
    assert ok["ok"] and "locul 14" in ok["reason"]
    again = driver.post("/api/bus/driver/scan", json={"token": b["qr"]}).json()
    assert not again["ok"] and "deja folosit" in again["reason"]
    assert not driver.post("/api/bus/driver/scan", json={"token": b["qr"][:-1] + "0"}).json()["ok"]  # semnătură greșită
    assert fan.post("/api/bus/driver/start", json={"run_id": rid}).status_code == 403            # fanul nu e șofer


def test_termen_de_o_ora_in_picioare_doar_aproape_si_nerezervat_pe_orice_cursa(at_noon):
    fan, _ = account()
    soon = sc.run_id("nord", "to", at_noon.date(), 11 * 60 + 30)   # la Eforie Sud ajunge la 12:20: prea curând
    r = fan.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "eforie-sud", "kind": "reserved", "run_id": soon})
    assert r.status_code == 400 and "o oră" in r.json()["detail"]
    later = sc.run_id("nord", "to", at_noon.date(), 18 * 60)
    far = fan.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "mamaia", "kind": "standing", "run_id": later})
    assert far.status_code == 400 and "30 de minute" in far.json()["detail"]
    stand = fan.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "eforie-sud", "kind": "standing", "run_id": later})
    assert stand.status_code == 200 and stand.json()["price"] == 8
    free = fan.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "constanta", "kind": "free", "day": "2027-07-16"})
    assert free.status_code == 200 and free.json()["run_id"] is None and free.json()["price"] == 28

    driver, _ = with_role("organizer")
    driver.post("/api/bus/driver/start", json={"run_id": sc.run_id("nord", "to", at_noon.date(), 19 * 60)})
    assert driver.post("/api/bus/driver/scan", json={"token": free.json()["qr"]}).json()["ok"]        # orice cursă a zilei
    wrong = driver.post("/api/bus/driver/scan", json={"token": stand.json()["qr"]}).json()
    assert not wrong["ok"] and "nu pentru cursa asta" in wrong["reason"]


def test_anulare_gratuita_cu_doua_ore_inainte_si_suplimentare(at_noon):
    fan, _ = account()
    rid = sc.run_id("sud", "to", at_noon.date(), 20 * 60)
    b = fan.post("/api/bus/book", json={"line": "sud", "direction": "to", "stop": "olimp", "kind": "reserved", "run_id": rid}).json()
    assert fan.delete(f"/api/me/bus/{b['code']}").json()["status"] == "cancelled"
    assert fan.get("/api/me/bus").json() == []
    # 80% din locurile cu loc ocupate → încă un autobuz
    r = bookings.run(rid)
    cfg = sc.data()["bus"]
    per_bus = cfg["reserved_seats"]
    total = r["buses"] * (per_bus + cfg["standing"])
    for i in range(int(0.8 * total) + 1):
        reserved = i < r["buses"] * per_bus
        docstore.put(bookings.COL, f"T{i}", {"code": f"T{i}", "user_id": 0, "run_id": rid, "kind": "reserved" if reserved else "standing",
                                             "bus": 1 + i // per_bus if reserved else None, "seat": 1 + i % per_bus if reserved else None,
                                             "status": "paid", "line": "sud", "direction": "to", "service_date": r["service_date"]})
    bookings._maybe_supplement(r)
    assert bookings.run(rid)["buses"] == r["buses"] + 1


def test_pe_harta_sunt_mereu_autobuze_si_soferul_real_le_inlocuieste(at_noon):
    assert len(live.buses()) >= 4
    driver, user = with_role("organizer")
    rid = sc.run_id("nord", "to", at_noon.date(), 11 * 60 + 30)
    driver.post("/api/bus/driver/start", json={"run_id": rid})
    driver.post("/api/bus/driver/position", json={"lat": 44.05, "lng": 28.64})
    mine = [b for b in driver.get("/api/bus/live").json()["buses"] if b["run_id"] == rid and b["bus"] == 1]
    assert mine and mine[0]["live"] and mine[0]["lat"] == 44.05
    assert driver.post("/api/bus/driver/position", json={"lat": 47.0, "lng": 26.0}).status_code == 400   # departe de litoral


def test_un_cont_nu_poate_lua_toate_biletele_nerezervate(at_noon):
    fan, _ = account()
    body = {"line": "sud", "direction": "back", "stop": "mangalia", "kind": "free", "day": "2027-07-16"}
    assert all(fan.post("/api/bus/book", json=body).status_code == 200 for _ in range(bookings.MAX_PER_RUN))
    r = fan.post("/api/bus/book", json=body)
    assert r.status_code == 400 and "nerezervate" in r.json()["detail"]


def test_prin_cosul_comun_locul_biletul_si_scanarea(at_noon):
    """#276: rezervarea trece prin coșul lui Ayan; biletul e un bilet obișnuit, cu cursă și loc."""
    from tests.conftest import pay

    fan, _ = account(first_name="Ioana")
    rid = sc.run_id("nord", "to", at_noon.date(), 17 * 60)
    sel = {"date": "2027-07-16", "time": "17:40", "run": rid, "stop": "eforie-nord", "kind": "seat", "seat": "5"}
    cart = fan.post("/api/cart").json()["id"]
    assert fan.post(f"/api/cart/{cart}/items", json={"sku": "bus-nord", "qty": 1, "selection": {**sel, "time": "17:41"}}).status_code == 400
    r = fan.post(f"/api/cart/{cart}/items", json={"sku": "bus-nord", "qty": 1, "selection": sel})
    assert r.status_code == 200, r.text
    order = pay(fan, cart).json()
    t = order["tickets"][0]

    mine = fan.get("/api/me/bus").json()
    assert [(b["source"], b["seat"], b["run_id"], b["at"][11:16]) for b in mine] == [("cart", 5, rid, "17:40")]
    assert [1, 5] in fan.get(f"/api/bus/runs/{rid}").json()["taken"]

    other, _ = account()
    cart2 = other.post("/api/cart").json()["id"]
    assert other.post(f"/api/cart/{cart2}/items", json={"sku": "bus-nord", "qty": 1, "selection": sel}).status_code == 409

    driver, _ = with_role("driver")
    driver.post("/api/bus/driver/start", json={"run_id": rid})
    ok = driver.post("/api/bus/driver/scan", json={"token": t["qr_payload"]}).json()
    assert ok["ok"] and "locul 5" in ok["reason"], ok
    state = driver.get("/api/bus/driver").json()
    assert [(p["seat"], p["status"]) for p in state["passengers"] if p.get("source") == "cart"] == [(5, "used")]
    assert state["occupancy"][0]["reserved"] == 1 and state["occupancy"][0]["reserved_total"] == 20
    schita = driver.get("/api/me/driver/bus").json()   # schița lui Ayan citește și biletele din coș
    assert schita["seats"][4]["state"] == "boarded" and schita["on_board"] == 1
    assert not driver.post("/api/bus/driver/scan", json={"token": t["qr_payload"]}).json()["ok"]


def test_rezervarea_prin_cos_se_inchide_cu_o_ora_inainte(at_noon):
    fan, _ = account()
    soon = sc.run_id("nord", "to", at_noon.date(), 11 * 60 + 30)
    cart = fan.post("/api/cart").json()["id"]
    r = fan.post(f"/api/cart/{cart}/items", json={"sku": "bus-nord", "qty": 1, "selection": {
        "date": "2027-07-16", "time": "12:20", "run": soon, "stop": "eforie-sud", "kind": "standing"}})
    assert r.status_code == 409 and "o oră" in r.json()["detail"]


def test_coșul_nu_vinde_locul_unei_rezervari_vechi_iar_cosurile_neplatite_nu_cer_autobuze(at_noon):
    fan, _ = account()
    rid = sc.run_id("nord", "to", at_noon.date(), 17 * 60)
    old = fan.post("/api/bus/book", json={"line": "nord", "direction": "to", "stop": "eforie-nord", "kind": "reserved",
                                          "run_id": rid, "bus": 1, "seat": 9})
    assert old.status_code == 200
    other, _ = account()
    cart = other.post("/api/cart").json()["id"]
    r = other.post(f"/api/cart/{cart}/items", json={"sku": "bus-nord", "qty": 1, "selection": {
        "date": "2027-07-16", "time": "17:40", "run": rid, "stop": "eforie-nord", "kind": "seat", "seat": "9"}})
    assert r.status_code == 409 and "Locul 9" in r.json()["detail"]
    before = bookings.run(rid)["buses"]
    for s in range(1, 20):   # aproape tot autobuzul ținut în coșuri, neplătit
        c = other.post("/api/cart").json()["id"]
        other.post(f"/api/cart/{c}/items", json={"sku": "bus-nord", "qty": 1, "selection": {
            "date": "2027-07-16", "time": "17:40", "run": rid, "stop": "eforie-nord", "kind": "seat", "seat": str(s + 10)}})
    assert bookings.run(rid)["buses"] == before


def test_prin_cos_limita_pe_cont_6_locuri_pe_plecare(at_noon):
    """#313: aceeași limită pe cont ca la rezervarea veche, și prin coș."""
    fan, _ = account()
    rid = sc.run_id("sud", "to", at_noon.date(), 18 * 60)
    cart = fan.post("/api/cart").json()["id"]
    def add(seat):
        return fan.post(f"/api/cart/{cart}/items", json={"sku": "bus-sud", "qty": 1, "selection": {
            "date": "2027-07-16", "time": "18:33", "run": rid, "stop": "neptun", "kind": "seat", "seat": str(seat)}})
    assert all(add(s).status_code == 200 for s in range(1, 7))
    r = add(7)
    assert r.status_code == 409 and "cel mult 6" in r.json()["detail"]
    other, _ = account()            # alt cont nu e afectat
    c2 = other.post("/api/cart").json()["id"]
    assert other.post(f"/api/cart/{c2}/items", json={"sku": "bus-sud", "qty": 1, "selection": {
        "date": "2027-07-16", "time": "18:33", "run": rid, "stop": "neptun", "kind": "seat", "seat": "8"}}).status_code == 200
