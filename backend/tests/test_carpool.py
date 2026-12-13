"""Owner: Ayan. Drumul cu mașina: verificarea șoferului, cursele, rezervările cu cod de urcare, certificarea, vârfurile."""
import base64
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core import carpool, db, docstore, ratelimit
from app.core.store import store
from app.main import app

TODAY = date.today()
CAR = {"plate": "B 123 ABC", "make": "Dacia Logan", "color": "alb", "seats": 5,
       "rca_until": (TODAY + timedelta(days=90)).isoformat(), "itp_until": (TODAY + timedelta(days=90)).isoformat()}
JPG = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff" + b"\x00" * 400).decode()
SIGNED = b"%PDF-1.7\n1 0 obj << /Type /Sig /SubFilter /ETSI.CAdES.detached /ByteRange [0 1 2 3] >> endobj\n" + b" " * 300
UNSIGNED = b"%PDF-1.7\n1 0 obj << /Type /Page >> endobj\n" + b" " * 300


def pdf(raw: bytes) -> str:
    return "data:application/pdf;base64," + base64.b64encode(raw).decode()


@pytest.fixture(autouse=True)
def _curat(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("DEMO_SEED", "1")
    for collection in (carpool.DRIVERS, carpool.RIDES, carpool.BOOKINGS, carpool.REPORTS, carpool.PEAKS, carpool.WAITS):
        for key in docstore.keys(collection):
            docstore.delete(collection, key)


def account(first="Ana", last="Pop", role=None, born="1990-01-01"):
    c = TestClient(app)
    email = f"{uuid.uuid4().hex[:10]}@exemplu.ro"
    r = c.post("/api/auth/register", json={"email": email, "password": "parola123", "first_name": first, "last_name": last})
    assert r.status_code == 200, r.text
    user = c.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]}).json()["user"]
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == user["id"]).values(role=role or "fan", birth_date=born))
    return c, c.get("/api/auth/me").json()["user"]


def verify(c, case="curat", **extra):
    return c.post("/api/carpool/driver/verify", json={"vehicle": CAR, "declared": True, "demo_case": case, **extra})


def soon(hours=30) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def ride(c, **extra):
    body = {"kind": "carpool", "direction": "to", "place": "bucuresti", "departs_at": soon(), "seats": 3, "price": 30}
    return c.post("/api/carpool/rides", json={**body, **extra})


def topup(c, amount=500):
    assert c.post("/api/wallet/topup", json={"amount": amount}).status_code == 200


def balance(c) -> float:
    return c.get("/api/wallet").json()["balance"]


def facts(user, **history):
    f = carpool._demo_facts(user, "curat", TODAY)
    f["history"].update(history)
    return f


def test_optiunile_sunt_publice_si_tariful_certificat_e_sub_ride_hailing():
    body = TestClient(app).get("/api/carpool").json()
    assert body["simulated"] is True and len(body["demo_cases"]) == 4
    for p in body["places"]:
        assert p["certified_price"] < p["hail_estimate"]          # un loc costă mai puțin decât o cursă întreagă
        assert p["group_max"] < p["hail_estimate"]                # nici grupul nu plătește cât pe ride-hailing
        assert p["carpool_suggested"] <= p["carpool_max"] < p["certified_price"] or p["km"] < 20


def test_verificarea_trece_si_pasagerii_vad_doar_insignele():
    c, _ = account()
    r = verify(c)
    assert r.status_code == 200, r.text
    d = r.json()["driver"]
    assert d["state"] == "verified" and r.json()["reasons"] == [] and all(x["ok"] for x in d["checks"])
    assert ride(c).status_code == 200
    seen = TestClient(app).get("/api/carpool/rides").json()[0]
    assert seen["driver"]["name"] == "Ana P." and len(seen["driver"]["badges"]) == 8 and seen["plate"] is None
    assert seen["driver"]["tag"] == "driver" and seen["driver"]["pro_badges"] == []
    stored = docstore.get(carpool.DRIVERS, str(c.get("/api/auth/me").json()["user"]["id"]))
    assert "sanctions" not in str(stored) and "why" not in str(stored)   # nu păstrăm nici sancțiuni, nici motive


@pytest.mark.parametrize("case,key", [("alcool", "alcohol"), ("suspendat", "status"), ("incepator", "experience")])
def test_verificarea_pica_si_soferul_nu_poate_publica(case, key):
    c, _ = account()
    body = verify(c, case).json()
    assert body["driver"]["state"] == "refused" and len(body["reasons"]) == 1
    assert [x["key"] for x in body["driver"]["checks"] if not x["ok"]] == [key]
    assert ride(c).status_code == 403


def test_documentele_reale_semnatura_numele_si_vechimea_istoricului(monkeypatch):
    c, user = account()
    body = {"vehicle": CAR, "declared": True, "licence": JPG, "history": pdf(SIGNED)}
    assert c.post("/api/carpool/driver/verify", json=body).status_code == 409        # fără AI nu ghicim
    monkeypatch.setattr(carpool, "_read_documents", lambda *a: facts(user))
    assert c.post("/api/carpool/driver/verify", json=body).json()["driver"]["state"] == "verified"
    r = c.post("/api/carpool/driver/verify", json={**body, "history": pdf(UNSIGNED)}).json()       # o scanare, nu originalul
    assert r["driver"]["state"] == "refused" and "semnătură" in r["reasons"][0]
    ratelimit.reset()   # verificarea are cel mult 4 cereri pe minut
    old = (TODAY - timedelta(days=45)).isoformat()
    monkeypatch.setattr(carpool, "_read_documents", lambda *a: facts(user, issued_on=old))
    assert [x["key"] for x in c.post("/api/carpool/driver/verify", json=body).json()["driver"]["checks"] if not x["ok"]] == ["history"]
    monkeypatch.setattr(carpool, "_read_documents", lambda *a: facts(user, holder_name="Ionescu Dan"))
    assert [x["key"] for x in c.post("/api/carpool/driver/verify", json=body).json()["driver"]["checks"] if not x["ok"]] == ["identity"]
    two = [{"date": (TODAY - timedelta(days=200)).isoformat(), "kind": "viteza_mare", "suspension_days": 90}] * 2
    monkeypatch.setattr(carpool, "_read_documents", lambda *a: facts(user, sanctions=two))
    assert [x["key"] for x in c.post("/api/carpool/driver/verify", json=body).json()["driver"]["checks"] if not x["ok"]] == ["record"]
    assert c.post("/api/carpool/driver/verify", json={**body, "licence": "data:text/plain;base64,AAAA"}).status_code == 400


def test_reguli_minor_declaratie_masina_si_documente_de_test_doar_in_demo(monkeypatch):
    kid, _ = account(born=(TODAY - timedelta(days=16 * 365)).isoformat())
    assert verify(kid).status_code == 403
    c, _ = account()
    assert verify(c, declared=False).status_code == 400
    assert c.post("/api/carpool/driver/verify", json={"vehicle": {**CAR, "plate": "123"}, "declared": True, "demo_case": "curat"}).status_code == 400
    expired = {**CAR, "rca_until": (TODAY - timedelta(days=3)).isoformat()}
    r = c.post("/api/carpool/driver/verify", json={"vehicle": expired, "declared": True, "demo_case": "curat"}).json()
    assert [x["key"] for x in r["driver"]["checks"] if not x["ok"]] == ["vehicle"]
    ratelimit.reset()
    monkeypatch.setenv("DEMO_SEED", "0")
    assert verify(c).status_code == 403


def test_carpooling_pretul_e_plafonat_si_cel_mult_doua_curse_pe_zi():
    c, _ = account()
    verify(c)
    assert ride(c, price=200).status_code == 400            # 255 km × 0,20 = 51 lei cel mult
    assert ride(c, seats=5).status_code == 400              # mașina are 5 locuri cu tot cu șofer
    assert ride(c, kind="certified").status_code == 403     # doar șoferii certificați
    assert ride(c).status_code == 200 and ride(c, direction="from").status_code == 200
    assert ride(c).status_code == 409


def test_rezervare_cod_de_urcare_bani_la_sofer_si_nota():
    driver, _ = account("Dan", "Pavel")
    verify(driver)
    rid = ride(driver).json()["id"]
    fan, _ = account("Ioana", "Marin")
    assert fan.post(f"/api/carpool/rides/{rid}/book", json={"seats": 2}).status_code == 409    # portofel gol
    topup(fan)
    assert driver.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).status_code == 400  # e cursa lui
    mine = fan.post(f"/api/carpool/rides/{rid}/book", json={"seats": 2})
    assert mine.status_code == 200, mine.text
    b = mine.json()["bookings"][0]
    assert b["status"] == "confirmed" and b["total"] == 60 and len(b["pin"]) == 4 and b["ride"]["plate"] == "B123ABC"
    assert balance(fan) == 440 and balance(driver) == 0                 # banii stau până la urcare
    assert fan.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).status_code == 409    # are deja loc
    assert TestClient(app).get("/api/carpool/rides").json()[0]["seats_left"] == 1
    assert driver.post(f"/api/carpool/rides/{rid}/board", json={"pin": "x"}).status_code == 400
    assert fan.post(f"/api/carpool/rides/{rid}/board", json={"pin": b["pin"]}).status_code == 404   # doar șoferul
    assert fan.post(f"/api/carpool/bookings/{b['id']}/rate", json={"stars": 5}).status_code == 409   # încă n-a urcat
    done = driver.post(f"/api/carpool/rides/{rid}/board", json={"pin": b["pin"]})
    assert done.status_code == 200 and done.json()["rides"][0]["bookings"][0]["status"] == "boarded"
    assert balance(driver) == 60
    assert fan.post(f"/api/carpool/bookings/{b['id']}/rate", json={"stars": 5, "comment": "Condus calm"}).status_code == 200
    assert fan.post(f"/api/carpool/bookings/{b['id']}/rate", json={"stars": 1}).status_code == 409
    d = TestClient(app).get("/api/carpool/rides").json()[0]["driver"]
    assert d["rating"] == 5 and d["ratings"] == 1 and d["rides_done"] == 1


def test_cerere_cu_acord_refuz_si_anulari():
    driver, _ = account()
    verify(driver)
    rid = ride(driver, instant=False).json()["id"]
    a, _ = account("Ioana", "Marin")
    b, _ = account("Lena", "Fischer")
    topup(a), topup(b)
    ba = a.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).json()["bookings"][0]
    bb = b.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).json()["bookings"][0]
    assert ba["status"] == "pending" and ba["pin"] is None and ba["ride"]["plate"] is None
    assert a.post(f"/api/carpool/bookings/{ba['id']}/decide", json={"accept": True}).status_code == 404
    assert driver.post(f"/api/carpool/bookings/{ba['id']}/decide", json={"accept": False}).status_code == 200
    assert balance(a) == 500                                             # refuzat: toți banii înapoi
    assert driver.post(f"/api/carpool/bookings/{bb['id']}/decide", json={"accept": True}).status_code == 200
    assert b.get("/api/me/carpool").json()["bookings"][0]["pin"]
    assert b.delete(f"/api/carpool/bookings/{bb['id']}").status_code == 200   # cu peste 24 de ore înainte
    assert balance(b) == 500 and balance(driver) == 0
    # renunțare târzie: jumătate înapoi, jumătate la șofer
    late = ride(driver, departs_at=soon(3), direction="from").json()["id"]
    bl = b.post(f"/api/carpool/rides/{late}/book", json={"seats": 2}).json()["bookings"][0]
    assert b.delete(f"/api/carpool/bookings/{bl['id']}").status_code == 200
    assert balance(b) == 470 and balance(driver) == 30
    # șoferul anulează: toți banii înapoi
    a.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1})
    assert driver.delete(f"/api/carpool/rides/{rid}").status_code == 200 and balance(a) == 500
    assert all(r["id"] != rid for r in TestClient(app).get("/api/carpool/rides").json())


def test_minorul_nu_rezerva_singur_si_sesizarea_ajunge_la_organizator():
    driver, _ = account()
    verify(driver)
    rid = ride(driver).json()["id"]
    kid, _ = account(born=(TODAY - timedelta(days=15 * 365)).isoformat())
    topup(kid)
    assert kid.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).status_code == 403
    fan, _ = account("Ioana", "Marin")
    topup(fan)
    b = fan.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).json()["bookings"][0]
    assert fan.post(f"/api/carpool/bookings/{b['id']}/report", json={"reason": "scurt"}).status_code == 400
    assert fan.post(f"/api/carpool/bookings/{b['id']}/report", json={"reason": "Șoferul a cerut bani în plus la urcare."}).status_code == 200
    org, _ = account(role="organizer")
    assert fan.get("/api/carpool/admin").status_code == 403
    seen = org.get("/api/carpool/admin").json()
    assert len(seen["reports"]) == 1 and seen["drivers"][0]["plate"] == "B123ABC" and "why" not in str(seen)


def test_trei_note_mici_opresc_soferul():
    driver, _ = account()
    verify(driver)
    for i in range(3):
        rid = ride(driver, departs_at=soon(30 + 24 * i)).json()["id"]
        fan, _ = account(f"Fan{i}", "Test")
        topup(fan)
        b = fan.post(f"/api/carpool/rides/{rid}/book", json={"seats": 1}).json()["bookings"][0]
        driver.post(f"/api/carpool/rides/{rid}/board", json={"pin": b["pin"]})
        assert fan.post(f"/api/carpool/bookings/{b['id']}/rate", json={"stars": 2}).status_code == 200
    assert driver.get("/api/me/carpool").json()["driver"]["state"] == "suspended"
    assert ride(driver, departs_at=soon(200)).status_code == 403
    assert TestClient(app).get("/api/carpool/rides").json() == []      # cursele lui nu mai apar


OK3 = {"approve": True, "identity": True, "car": True, "contract": True}


def dossier(c, case="complet", **extra):
    body = {"car_year": TODAY.year - 4, "itp_on": (TODAY - timedelta(days=30)).isoformat(), "demo_case": case}
    return c.post("/api/carpool/driver/certified", json={**body, **extra})


def certified_driver(first="Mihai", last="Dobre"):
    driver, user = account(first, last, born="1986-11-02")
    org, _ = account(role="organizer")
    verify(driver)
    assert dossier(driver).json()["driver"]["pro"]["status"] == "pending"
    r = org.post(f"/api/carpool/admin/drivers/{user['id']}/certify", json=OK3)
    assert r.status_code == 200, r.text
    return driver, user, org


def test_dosarul_de_sofer_certificat_si_etichetele():
    driver, user = account("Mihai", "Dobre", born="1986-11-02")
    org, _ = account(role="organizer")
    certify = f"/api/carpool/admin/drivers/{user['id']}/certify"
    assert dossier(driver).status_code == 409                    # întâi eticheta de șofer verificat
    assert org.post(certify, json=OK3).status_code == 404
    verify(driver)
    assert driver.get("/api/me/carpool").json()["driver"]["tag"] == "driver"
    assert org.post(certify, json=OK3).status_code == 409        # fără dosar nu se certifică
    for case, key in (("cazier", "cazier"), ("atestat", "atestat")):
        r = dossier(driver, case).json()
        assert r["driver"]["pro"]["status"] == "refused" and len(r["reasons"]) == 1
        assert [c["key"] for c in r["driver"]["pro"]["checks"] if not c["ok"]] == [key]
    ratelimit.reset()
    old_car = dossier(driver, car_year=TODAY.year - 20).json()   # mașină de 20 de ani
    assert [c["key"] for c in old_car["driver"]["pro"]["checks"] if not c["ok"]] == ["car"]
    old_itp = dossier(driver, itp_on=(TODAY - timedelta(days=300)).isoformat()).json()
    assert [c["key"] for c in old_itp["driver"]["pro"]["checks"] if not c["ok"]] == ["car"]
    ratelimit.reset()
    good = dossier(driver).json()
    assert good["driver"]["pro"]["status"] == "pending" and len(good["driver"]["pro"]["checks"]) == 6 and good["reasons"] == []
    assert good["driver"]["tag"] == "driver"                      # până nu-l vede organizatorul, rămâne șofer verificat
    assert driver.post(certify, json=OK3).status_code == 403
    assert org.post(certify, json={"approve": True, "identity": True}).status_code == 400    # toate cele trei
    seen = org.post(certify, json=OK3).json()["drivers"][0]
    assert seen["certified"] is True and seen["tag"] == "certified" and seen["pro_status"] == "approved"
    assert "why" not in str(docstore.get(carpool.DRIVERS, str(user["id"])))
    me = driver.get("/api/me/carpool").json()["driver"]
    assert me["tag"] == "certified" and me["pro"]["status"] == "approved"
    # sub 21 de ani nu trece, oricâte acte ar avea
    young, _ = account("Vlad", "Tudor", born=(TODAY - timedelta(days=19 * 365)).isoformat())
    verify(young)
    assert [c["key"] for c in dossier(young).json()["driver"]["pro"]["checks"] if not c["ok"]] == ["age"]


def test_dosarul_cu_documente_reale(monkeypatch):
    driver, user = account("Mihai", "Dobre", born="1986-11-02")
    verify(driver)
    files = {k: JPG for k in ("atestat", "cazier", "copie")} | {"aviz": pdf(UNSIGNED)}
    body = {**files, "car_year": TODAY.year - 2, "itp_on": TODAY.isoformat()}
    assert driver.post("/api/carpool/driver/certified", json=body).status_code == 409      # fără AI nu ghicim
    facts = carpool._demo_pro(user, "complet", "B123ABC", TODAY)
    monkeypatch.setattr(carpool, "_read_pro", lambda files: facts)
    assert driver.post("/api/carpool/driver/certified", json=body).json()["driver"]["pro"]["status"] == "pending"
    facts["copie"]["plate"] = "CJ 99 XYZ"                         # copia conformă e pentru altă mașină
    r = driver.post("/api/carpool/driver/certified", json=body).json()
    assert [c["key"] for c in r["driver"]["pro"]["checks"] if not c["ok"]] == ["copie"]
    ratelimit.reset()
    assert driver.post("/api/carpool/driver/certified", json={**body, "cazier": None}).status_code == 400


def test_certificat_tarif_fix_grup_plafonat_loc_de_parcare_si_varf():
    driver, user, org = certified_driver()
    certify = f"/api/carpool/admin/drivers/{user['id']}/certify"
    first = ride(driver, kind="certified", direction="from", place="gara-costinesti", seats=4, price=999).json()
    assert first["price"] == 7 and first["instant"] is True and first["spot"] == "C1" and first["driver"]["tag"] == "certified"
    assert len(first["driver"]["pro_badges"]) == 7
    assert ride(driver, kind="certified", place="mangalia", seats=5).status_code == 400    # cel mult 4 pasageri
    second = ride(driver, kind="certified", direction="from", place="constanta", seats=4).json()
    assert second["spot"] == "C2" and second["price"] == 33 and second["group_max"] == 80   # 0,85 × (4 + 2,9 × 31)
    group, _ = account("Ioana", "Marin")
    topup(group)
    b = group.post(f"/api/carpool/rides/{second['id']}/book", json={"seats": 4}).json()["bookings"][0]
    assert b["total"] == 80 and b["ride"]["spot"] == "C2"       # 4 × 33 = 132, dar grupul plătește cel mult 80
    # vârf simulat: șoferul certificat e anunțat o singură dată
    before = len(driver.get("/api/me/notifications").json())
    assert driver.post("/api/carpool/admin/peaks", json={"kind": "exit", "minutes": 90}).status_code == 403
    seen = org.post("/api/carpool/admin/peaks", json={"kind": "exit", "minutes": 90})
    assert seen.status_code == 200 and seen.json()["peaks"][0]["source"] == "simulat"
    notes = driver.get("/api/me/notifications").json()
    assert len(notes) == before + 1 and "Vârf de plecări" in notes[0]["title"]
    carpool._announce_due(force=True)
    assert len(driver.get("/api/me/notifications").json()) == before + 1
    assert driver.get("/api/me/carpool").json()["peaks"][0]["kind"] == "exit"
    # certificarea retrasă: nu mai publică la tarif fix și eticheta redevine „șofer verificat”
    assert org.post(certify, json={"approve": False}).status_code == 200
    assert ride(driver, kind="certified", place="mangalia").status_code == 403
    assert driver.get("/api/me/carpool").json()["driver"]["tag"] == "driver"


def test_varfurile_din_program_si_conturile_de_demo(monkeypatch):
    start = datetime(2027, 7, 15, 12, 0, tzinfo=timezone.utc)
    peaks = carpool._program_peaks(start)
    night = [p for p in peaks if p["id"].startswith("valuri-festival-2027:2027-07-15")]
    assert {p["kind"] for p in night} == {"arrival", "exit"}
    arrival = next(p for p in night if p["kind"] == "arrival")
    assert arrival["at"].startswith("2027-07-15T15:00")     # primul concert e la 19:00, ora României
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-1")
    from app.core import demo

    demo.seed()
    rides = TestClient(app).get("/api/carpool/rides").json()
    assert {r["kind"] for r in rides} == {"carpool", "certified"} and all(r["driver"]["demo"] for r in rides)
    assert len({r["spot"] for r in rides if r["kind"] == "certified"}) >= 1
    demo.seed()
    assert len(TestClient(app).get("/api/carpool/rides").json()) == len(rides)   # nu se dublează


def test_locurile_care_pleaca_din_festival_pentru_autobuze():
    """#276: Robert suplimentează autobuzele la ieșire după câte locuri pleacă atunci cu mașinile."""
    now = datetime.now(timezone.utc)
    window = (now + timedelta(hours=29), now + timedelta(hours=31))
    assert carpool.seats_leaving(*window) == 0
    driver, _ = account("Mihai", "Dobre")
    other, _ = account("Dan", "Pavel")
    for c in (driver, other):
        assert verify(c).json()["driver"]["state"] == "verified"
    leaving = ride(driver, direction="from", departs_at=soon(30), seats=3).json()
    assert ride(driver, direction="to", departs_at=soon(30.5), seats=2).status_code == 200     # spre festival: nu se numără
    assert ride(other, direction="from", departs_at=soon(30.2), seats=4).status_code == 200
    assert ride(other, direction="from", departs_at=soon(33), seats=2).status_code == 200      # în afara ferestrei
    assert carpool.seats_leaving(*window) == 7
    assert carpool.seats_leaving(window[0].isoformat(), window[1].isoformat()) == 7           # merge și cu text ISO
    assert carpool.seats_leaving(now + timedelta(hours=32), now + timedelta(hours=34)) == 2
    assert carpool.seats_leaving(now + timedelta(hours=30.2), now + timedelta(hours=30.2)) == 0   # fereastră goală
    fan, _ = account("Ioana", "Marin")
    topup(fan)
    assert fan.post(f"/api/carpool/rides/{leaving['id']}/book", json={"seats": 2}).status_code == 200
    assert carpool.seats_leaving(*window) == 7                # locurile oferite, nu cele rămase libere
    assert other.delete(f"/api/carpool/rides/{leaving['id']}").status_code in (403, 404)       # nu e cursa lui
    assert driver.delete(f"/api/carpool/rides/{leaving['id']}").status_code == 200
    assert carpool.seats_leaving(*window) == 4                # cursa anulată nu se mai numără


def test_carpooling_ca_la_blablacar_pasageri_preferinte_si_sosirea():
    ratelimit.reset()
    driver, _ = account("Dan", "Ionescu")
    verify(driver)
    r = ride(driver, seats=2, prefs=["fara_fumat", "max2_spate", "inventat"]).json()
    assert r["prefs"] == ["max2_spate", "fara_fumat"]                 # doar preferințele cunoscute, în ordinea lor
    assert r["arrives_at"] > r["departs_at"]                         # ora de sosire, din distanță
    assert ride(driver, place="constanta", seats=4, price=5).status_code == 200
    q = TestClient(app).get("/api/carpool/rides?kind=carpool&seats=3").json()
    assert [x["place"] for x in q] == ["constanta"]                  # doar cursele cu loc pentru 3
    assert any(p["id"] == "animale" for p in TestClient(app).get("/api/carpool").json()["prefs"])


def test_ride_sharing_ca_la_bolt_o_masina_impartiti_sau_asteptati():
    ratelimit.reset()
    d1, _, _ = certified_driver("Mihai", "Dobre")
    d2, _, _ = certified_driver("Radu", "Stan")
    ratelimit.reset()
    ride(d1, kind="certified", direction="from", place="constanta", seats=3, departs_at=soon(1))
    ride(d2, kind="certified", direction="from", place="constanta", seats=2, departs_at=soon(1.5))
    fan, _ = account("Ioana", "Pop")
    topup(fan)
    base = "/api/carpool/match?direction=from&place=constanta"

    m = fan.get(f"{base}&passengers=2").json()
    assert m["together"]["seats"] == 2 and m["split"] is None        # încap toți în prima mașină

    m = fan.get(f"{base}&passengers=5").json()
    assert m["together"] is None and m["split"]["cars"] == 2         # niciuna nu are 5 locuri: vă împărțiți
    assert [x["seats"] for x in m["split"]["legs"]] == [3, 2]
    assert fan.get(f"{base}&passengers=9").status_code == 400

    # așteaptă: un șofer publică o mașină cu loc pentru toți și grupul e anunțat
    four = fan.get(f"{base}&passengers=4").json()
    assert four["together"] is None and four["split"]["cars"] == 2
    w = fan.post("/api/carpool/waits", json={"direction": "from", "place": "constanta", "passengers": 4})
    assert w.status_code == 200 and w.json()["waits"][0]["status"] == "waiting"
    assert fan.post("/api/carpool/waits", json={"direction": "from", "place": "constanta", "passengers": 4}).status_code == 409
    ratelimit.reset()
    d3, _, _ = certified_driver("Ion", "Marin")
    big = ride(d3, kind="certified", direction="from", place="constanta", seats=4, departs_at=soon(2)).json()
    waits = fan.get("/api/me/carpool").json()["waits"]
    assert waits[0]["status"] == "notified" and waits[0]["ride_id"] == big["id"]
    assert any("tot grupul" in n["title"] for n in fan.get("/api/me/notifications").json())

    # împărțiți: ori toate locurile, ori niciunul
    before = balance(fan)
    legs = [{"ride_id": x["ride"]["id"], "seats": x["seats"]} for x in m["split"]["legs"]]
    assert fan.post("/api/carpool/book-group", json={"legs": [legs[0], {**legs[1], "seats": 3}]}).status_code == 409
    assert balance(fan) == before                                    # nimic plătit când o mașină nu are loc
    mine = fan.post("/api/carpool/book-group", json={"legs": legs}).json()
    assert len(mine["bookings"]) == 2 and len({b["group"] for b in mine["bookings"]}) == 1
    assert {b["pin"] is not None for b in mine["bookings"]} == {True}  # un cod de urcare pentru fiecare mașină
    assert balance(fan) == round(before - m["split"]["total"], 2)
    assert mine["waits"] == []                                        # are mașini: nu mai așteaptă
