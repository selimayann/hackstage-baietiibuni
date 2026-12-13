"""Owner: Ayan. WAVEZ 2: locația între prieteni și familie, codurile Bluetooth, reducerile de la Helios, planetele."""
from datetime import datetime, timedelta, timezone

import pytest

from fastapi.testclient import TestClient

from sqlalchemy import update

from app.core import db, demo, discounts, location, planets, points, services
from app.core.store import store
from app.main import app
from tests.conftest import make_user, pay
from tests.test_wavez import account, link, with_role, years_ago

ZONE = "scena-plajei"
ZONE_DATA = location.zone(ZONE)
GPS = {"lat": ZONE_DATA["lat"], "lng": ZONE_DATA["lng"]}       # centrul zonei
FAR = {"lat": 45.0, "lng": 25.0}             # în afara oricărei zone
SKU = "LV0710-GA"


def share(c, on=True):
    r = c.put("/api/me/location/sharing", json={"on": on})
    assert r.status_code == 200, r.text
    return r.json()


def group_of(*clients, name="Gașca"):
    code = clients[0].post("/api/groups", json={"name": name}).json()[0]["code"]
    for c in clients[1:]:
        assert c.post("/api/groups/join", json={"code": code}).status_code == 200
    return code


def person(c, user):
    return next(p for p in c.get("/api/people").json() if p["user_id"] == user["id"])


@pytest.fixture(autouse=True)
def _setari_curate():
    discounts.set_settings(enabled=True, max_percent=15, total=200, valid_hours=24, new_round=True)


# ------------------------------------------------ acordul și locul


def test_locatia_e_oprita_la_inceput_si_cere_cont(client):
    assert client.get("/api/me/location").status_code == 401
    c, _ = account()
    st = c.get("/api/me/location").json()
    assert st["sharing"] is False and st["place"] is None and st["beacons"] == []
    assert c.post("/api/me/location", json=GPS).status_code == 409


def test_locul_din_gps_cade_in_zona_lui(client):
    c, _ = account()
    share(c)
    place = c.post("/api/me/location", json={**GPS, "accuracy": 12}).json()["place"]
    assert place["zone"] == ZONE and place["zone_name"] == ZONE_DATA["name"] and place["source"] == "gps"
    assert place["exact"] is True and place["live"] is True
    assert c.post("/api/me/location", json=FAR).json()["place"]["zone"] is None


def test_sunt_aici_cu_zona_si_zona_gresita(client):
    c, _ = account()
    share(c)
    place = c.post("/api/me/location", json={"zone": ZONE}).json()["place"]
    assert place["source"] == "manual" and place["exact"] is False and place["lat"] == pytest.approx(ZONE_DATA["lat"])
    assert c.post("/api/me/location", json={"zone": "nu-exista"}).status_code == 400
    assert c.post("/api/me/location", json={}).status_code == 400
    assert c.post("/api/me/location", json={"lat": 44.3}).status_code == 400


def test_locul_tinut_minte_fara_semnal_nu_calca_unul_mai_nou(client):
    c, _ = account()
    share(c)
    c.post("/api/me/location", json={"zone": ZONE})
    old = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    place = c.post("/api/me/location", json={"zone": "faleza", "at": old}).json()["place"]
    assert place["zone"] == ZONE
    # un loc din viitor e adus la „acum”, iar unul mai vechi de o zi e ignorat
    stale = (datetime.now(timezone.utc) - timedelta(hours=30)).isoformat()
    assert c.post("/api/me/location", json={"zone": "camping", "at": stale}).json()["place"]["zone"] == ZONE


def test_oprirea_sterge_locul(client):
    c, _ = account()
    share(c)
    c.post("/api/me/location", json=GPS)
    assert share(c, False)["place"] is None
    assert share(c, True)["place"] is None


def test_locul_mai_vechi_de_o_zi_nu_se_mai_arata(client, monkeypatch):
    a, ua = account()
    b, _ = account()
    group_of(a, b)
    share(a)
    a.post("/api/me/location", json=GPS)
    assert person(b, ua)["place"]["live"] is True
    later = datetime.now(timezone.utc) + timedelta(minutes=5)
    monkeypatch.setattr(location, "_now", lambda: later)
    assert person(b, ua)["place"]["live"] is False
    monkeypatch.setattr(location, "_now", lambda: later + timedelta(hours=25))
    assert person(b, ua)["place"] is None


# ------------------------------------------------ grupuri și cine pe cine vede


def test_grupul_se_vad_doar_cei_care_impart(client):
    a, ua = account()
    b, ub = account()
    stranger, us = account()
    code = group_of(a, b)
    assert len(code) == 6
    share(a)
    a.post("/api/me/location", json=GPS)
    seen = person(b, ua)
    assert seen["relation"] == "friend" and seen["sharing"] is True and seen["place"]["zone"] == ZONE
    assert seen["groups"][0]["name"] == "Gașca" and len(seen["beacons"]) == 2
    hidden = person(a, ub)                      # b nu și-a pornit împărțirea
    assert hidden["sharing"] is False and hidden["place"] is None and hidden["beacons"] == []
    assert stranger.get("/api/people").json() == []
    assert [v["user_id"] for v in a.get("/api/me/location").json()["visible_to"]] == [ub["id"]]


def test_grupuri_cod_gresit_iesire_si_limite(client):
    a, ua = account()
    b, ub = account()
    assert a.post("/api/groups", json={"name": "x"}).status_code == 400
    assert b.post("/api/groups/join", json={"code": "ZZZZZZ"}).status_code == 400
    code = group_of(a, b)
    assert len(b.post("/api/groups/join", json={"code": code.lower()}).json()) == 1   # a doua oară nu se dublează
    g = b.get("/api/groups").json()[0]
    assert g["is_owner"] is False and [m["user_id"] for m in g["members"]] == [ua["id"], ub["id"]]
    assert a.delete(f"/api/groups/{g['id']}/members/me").json() == []
    assert b.get("/api/groups").json()[0]["is_owner"] is True                       # grupul trece la cel rămas
    assert a.get("/api/people").json() == []
    assert a.delete(f"/api/groups/{g['id']}/members/me").status_code == 404
    assert b.delete(f"/api/groups/{g['id']}/members/me").json() == []
    assert a.post("/api/groups/join", json={"code": code}).status_code == 400       # grupul gol a fost șters
    for i in range(location.MAX_GROUPS):
        assert a.post("/api/groups", json={"name": f"Grup {i}"}).status_code == 200
    assert a.post("/api/groups", json={"name": "Încă unul"}).status_code == 409


def test_punctul_de_intalnire_il_vad_toti_si_anunta_grupul(client):
    a, _ = account()
    b, _ = account()
    stranger, _ = account()
    group_of(a, b)
    gid = a.get("/api/groups").json()[0]["id"]
    r = a.put(f"/api/groups/{gid}/meeting-point", json={"zone": ZONE, "note": "La  steagul roșu"})
    assert r.status_code == 200, r.text
    meet = b.get("/api/groups").json()[0]["meeting_point"]
    assert meet["zone_name"] == ZONE_DATA["name"] and meet["note"] == "La steagul roșu" and meet["lat"]
    assert any(n["kind"] == "family" and ZONE_DATA["name"] in n["title"] for n in b.get("/api/me/notifications").json())
    assert stranger.put(f"/api/groups/{gid}/meeting-point", json={"zone": ZONE}).status_code == 404
    assert a.put(f"/api/groups/{gid}/meeting-point", json={}).status_code == 400
    assert b.delete(f"/api/groups/{gid}/meeting-point").json()[0]["meeting_point"] is None


def test_parintele_vede_copilul_doar_cu_acordul_lui_si_e_anuntat(client):
    parent, up = account()
    child, uc = account(birth_date=years_ago(15))
    link(parent, child)
    seen = person(parent, uc)
    assert seen["relation"] == "family" and seen["family_role"] == "child" and seen["place"] is None
    share(child)
    child.post("/api/me/location", json=GPS)
    assert person(parent, uc)["place"]["zone"] == ZONE
    assert person(child, up)["family_role"] == "parent"
    share(child, False)
    assert person(parent, uc)["place"] is None
    titles = [n["title"] for n in parent.get("/api/me/notifications").json() if n["kind"] == "family"]
    assert any("își împarte locația" in t for t in titles) and any("a oprit" in t for t in titles)
    child.post("/api/groups", json={"name": "Colegii"})
    assert any("Colegii" in n["title"] for n in parent.get("/api/me/notifications").json())


# ------------------------------------------------ fără semnal: coduri Bluetooth, plăci, poartă


def test_alt_telefon_aude_codul_si_ii_da_locul(client):
    lost, ul = account()      # fără internet: doar emite codul
    friend, _ = account()
    passer, _ = account()     # un străin cu internet, care trece pe lângă
    group_of(lost, friend)
    code = share(lost)["beacons"][0]
    assert len(code) == 16
    r = passer.post("/api/location/sightings", json={"codes": [code, "0" * 16, "nu-e-cod"], **GPS})
    assert r.status_code == 204 and r.content == b""
    place = person(friend, ul)["place"]
    assert place["source"] == "relay" and place["zone"] == ZONE
    assert passer.get("/api/people").json() == []          # cel care a auzit codul nu află al cui e
    assert client.post("/api/location/sightings", json={"codes": [code]}).status_code == 401


def test_mai_multi_martori_dau_un_loc_mai_precis(client):
    lost, ul = account()
    friend, _ = account()
    near, _ = account()       # aude semnalul tare: e la un metru
    far, _ = account()        # aude semnalul slab, la ~60 m distanță de primul
    group_of(lost, friend)
    code = share(lost)["beacons"][0]
    other = {"lat": GPS["lat"] + 0.00054, "lng": GPS["lng"]}           # ~60 m spre nord
    near.post("/api/location/sightings", json={"codes": [code], "rssi": [-58], **GPS, "accuracy": 5})
    far.post("/api/location/sightings", json={"codes": [code], "rssi": [-88], **other, "accuracy": 5})
    place = person(friend, ul)["place"]
    assert place["source"] == "relay" and "2 telefoane" in place["label"]
    d_near = location._meters(place["lat"], place["lng"], GPS["lat"], GPS["lng"])
    d_far = location._meters(place["lat"], place["lng"], other["lat"], other["lng"])
    assert d_near < 5 < 55 < d_far                                      # trage spre martorul care aude tare
    assert location.rssi_meters(-59) == 1.0 and location.rssi_meters(None) == 10.0


def test_demo_locul_de_departe_ajunge_pe_harta_festivalului(client, monkeypatch):
    monkeypatch.setenv("WAVEZ_DEMO_RELOCATE", "1")
    monkeypatch.setattr(location, "_anchor", None)
    a, ua = account()
    b, ub = account()
    group_of(a, b)
    share(a)
    share(b)
    buc = {"lat": 44.4400, "lng": 26.0500}                                # București, departe de orice zonă
    a.post("/api/me/location", json=buc)
    b.post("/api/me/location", json={"lat": buc["lat"] + 0.00045, "lng": buc["lng"]})   # ~50 m spre nord
    pa, pb = person(b, ua)["place"], person(a, ub)["place"]
    assert pa["zone"] == location.RELOCATE_TARGET
    assert 40 < location._meters(pa["lat"], pa["lng"], pb["lat"], pb["lng"]) < 60   # aceeași distanță între ei
    monkeypatch.setenv("WAVEZ_DEMO_RELOCATE", "0")
    monkeypatch.setattr(location, "_anchor", None)
    assert location.relocate(buc["lat"], buc["lng"]) == (buc["lat"], buc["lng"])     # oprit: locul rămâne


def test_demo_conturile_din_drum_au_zona_lor_si_il_aduc_pe_cel_auzit(client, monkeypatch):
    monkeypatch.setenv("WAVEZ_DEMO_RELOCATE", "1")
    lost, ul = account()
    hearer, uh = account()
    group_of(lost, hearer)
    monkeypatch.setattr(location, "DEMO_ZONES", {uh["email"].lower(): "faleza"})
    monkeypatch.setattr(location, "_demo_ids", {})
    code = share(lost)["beacons"][0]
    share(hearer)
    buc = {"lat": 44.4400, "lng": 26.0500}
    hearer.post("/api/me/location", json=buc)
    assert person(lost, uh)["place"]["zone"] == "faleza"                # zona fixă a contului de demo
    hearer.post("/api/location/sightings", json={"codes": [code], "rssi": [-60], **buc})
    place = person(hearer, ul)["place"]
    assert place["zone"] == "faleza" and place["source"] == "relay"     # cel auzit apare lângă cel care l-a auzit


def test_codul_nu_merge_fara_acord_si_nici_pe_propriul_cont(client):
    a, ua = account()
    b, _ = account()
    code_off = location.beacon_code(ua["id"])
    assert location.sightings(0, [code_off], **GPS) == 0     # a nu își împarte locația
    mine = share(b)["beacons"][0]
    b.post("/api/location/sightings", json={"codes": [mine], **GPS})
    assert b.get("/api/me/location").json()["place"] is None


def test_telefonul_care_aude_isi_foloseste_locul_proaspat(client):
    lost, ul = account()
    hearer, _ = account()
    group_of(lost, hearer)
    code = share(lost)["beacons"][0]
    assert hearer.post("/api/location/sightings", json={"codes": [code]}).status_code == 204
    assert person(hearer, ul)["place"] is None             # cel care aude nu are niciun loc: nimic de dat
    share(hearer)
    hearer.post("/api/me/location", json={"zone": "faleza"})
    hearer.post("/api/location/sightings", json={"codes": [code]})
    assert person(hearer, ul)["place"]["zone"] == "faleza"


def test_gps_ul_proaspat_bate_ce_a_auzit_alt_telefon(client):
    a, ua = account()
    b, _ = account()
    group_of(a, b)
    code = share(a)["beacons"][0]
    a.post("/api/me/location", json=GPS)
    b.post("/api/location/sightings", json={"codes": [code], "zone": "camping"})
    assert person(b, ua)["place"]["zone"] == ZONE


def test_placa_din_zona_si_poarta_marcheaza_locul(client, monkeypatch):
    monkeypatch.setenv("GATE_API_KEY", "cheie-de-test")
    fan, uf = account()
    friend, _ = account()
    group_of(fan, friend)
    name = f"Fan{uf['id']}"
    assert fan.post("/api/me/wristband", json={"display_name": name}).status_code == 200
    key = {"apikey": "cheie-de-test"}
    body = {"fan_name": name, "zone": ZONE}
    assert client.post("/rest/v1/zone_sightings", json=body).status_code == 401
    assert client.post("/rest/v1/zone_sightings", json=body, headers=key).status_code == 201
    assert person(friend, uf)["place"] is None             # fără acord, nici brățara nu spune unde e
    share(fan)
    assert client.post("/rest/v1/zone_sightings", json=body, headers=key).status_code == 201
    place = person(friend, uf)["place"]
    assert place["source"] == "beacon" and place["zone"] == ZONE and "brățara" in place["label"]
    assert client.post("/rest/v1/zone_sightings", json={**body, "zone": "nu-exista"}, headers=key).status_code == 400
    gate = {"fan_name": name, "event": "intrat", "gate": "Poarta 1"}
    assert client.post("/rest/v1/gate_events", json=gate, headers=key).status_code == 201
    place = person(friend, uf)["place"]
    assert place["source"] == "gate" and place["zone"] == "intrarea-nord" and place["label"] == "Poarta 1: a intrat"


def test_zirka_gaseste_omul_dupa_prenume(client):
    a, ua = account(first_name="Ștefan")
    b, ub = account()
    group_of(a, b)
    assert [p["user_id"] for p in location.find_person(ub["id"], "stefan")] == [ua["id"]]
    assert location.find_person(ub["id"], "Necunoscut") == []
    assert location.find_person(ua["id"], "stefan") == []      # nu te găsești pe tine


def test_conturile_de_demo_au_grup_si_locuri_simulate(client, monkeypatch):
    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-1")
    demo.seed()
    demo.seed()                                              # a doua pornire nu dublează nimic

    def login(name):
        c = TestClient(app)
        assert c.post("/api/auth/login", json={"email": f"{name}@wavez.demo", "password": "parola-de-test-1"}).status_code == 200
        return c

    ioana, mama, andrei = login("ioana"), login("mama"), login("andrei")
    groups = ioana.get("/api/groups").json()
    assert [g["name"] for g in groups] == ["Gașca de la mare"] and groups[0]["meeting_point"]["zone"] == "faleza"
    lena = next(p for p in ioana.get("/api/people").json() if p["first_name"] == "Lena")
    assert lena["place"]["label"] == "cont de demo: loc simulat" and lena["place"]["planet"] == "valuri"
    assert ioana.get("/api/me/location").json()["sharing"] is False       # Ioana o pornește în fața juriului
    kid = mama.get("/api/people").json()[0]
    assert kid["first_name"] == "Andrei" and kid["place"]["zone"]
    andrei.put("/api/me/location/sharing", json={"on": False})            # copilul oprește: demo-ul nu i-o repornește
    demo.refresh_places(force=True)
    assert mama.get("/api/people").json()[0]["place"] is None


def test_conturile_de_demo_pe_pagina_de_intrare(client, monkeypatch):
    monkeypatch.delenv("DEMO_SEED", raising=False)
    assert client.get("/api/demo/accounts").json() == {"enabled": False, "accounts": []}
    assert client.post("/api/demo/login", json={"email": "mama@wavez.demo"}).status_code == 404   # demo oprit
    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-1")
    demo.seed()
    got = client.get("/api/demo/accounts").json()
    assert got["enabled"] is True and "parola" not in str(got)
    assert [a["kind"] for a in got["accounts"]] == ["parent", "child", "adult", "artist", "organizer"]
    assert "Lena" not in str(got)   # contul Lenei există, dar nu e pe pagina de intrare
    c = TestClient(app)
    me = c.post("/api/demo/login", json={"email": " Andrei@wavez.demo "}).json()["user"]
    assert me["first_name"] == "Andrei" and me["is_minor"] is True and c.get("/api/auth/me").status_code == 200
    assert TestClient(app).post("/api/demo/login", json={"email": "nimeni@wavez.demo"}).status_code == 404
    # un cont obișnuit nu se deschide fără parolă
    u = make_user(TestClient(app), "obisnuit@exemplu.ro")
    assert TestClient(app).post("/api/demo/login", json={"email": u["email"]}).status_code == 404


def test_simulatorul_de_demo_nu_calca_locul_ales_de_om_sau_dat_de_bratara(client, monkeypatch):
    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-1")
    monkeypatch.setenv("GATE_API_KEY", "cheie-de-test")
    demo.seed()
    demo.seed()      # a doua pornire nu strică nimic
    lena, mama, andrei = TestClient(app), TestClient(app), TestClient(app)
    for c, name in ((lena, "lena"), (mama, "mama"), (andrei, "andrei")):
        assert c.post("/api/auth/login", json={"email": f"{name}@wavez.demo", "password": "parola-de-test-1"}).status_code == 200
    andrei.put("/api/me/location/sharing", json={"on": True})   # un test de mai sus a oprit-o
    assert andrei.get("/api/me/wristband").json()["rfid_uid"] == "A1B2C3D4"       # cipurile din firmware (#183)
    assert mama.get("/api/me/wristband").json()["rfid_uid"] == "11223344"
    demo.refresh_places(force=True)
    simulated = lena.get("/api/me/location").json()["place"]
    assert simulated["label"] == demo.DEMO_PLACE_LABEL
    other = next(z for z in demo.DEMO_ROUTES["lena@wavez.demo"] if z != simulated["zone"])
    assert lena.post("/api/me/location", json={"zone": other}).status_code == 200       # „Sunt aici”
    assert client.post("/rest/v1/zone_sightings", json={"fan_name": "Andrei", "zone": "curtea-cu-nuci"},
                       headers={"apikey": "cheie-de-test"}).status_code == 201           # brățara lui Andrei
    demo.refresh_places(force=True)
    place = lena.get("/api/me/location").json()["place"]
    assert place["zone"] == other and place["label"] is None
    kid = mama.get("/api/people").json()[0]["place"]
    assert kid["zone"] == "curtea-cu-nuci" and kid["source"] == "beacon"
    later = datetime.now(timezone.utc) + timedelta(minutes=45)                           # locul real s-a învechit
    monkeypatch.setattr(location, "_now", lambda: later)
    monkeypatch.setattr(demo, "datetime", type("D", (), {"now": staticmethod(lambda tz=None: later), "fromisoformat": staticmethod(datetime.fromisoformat)}))
    demo.refresh_places(force=True)
    assert lena.get("/api/me/location").json()["place"]["label"] == demo.DEMO_PLACE_LABEL


# ------------------------------------------------ plata la stand cu brățara


def test_plata_la_stand_cu_bratara(client, monkeypatch):
    monkeypatch.setenv("GATE_API_KEY", "cheie-de-test")
    monkeypatch.setenv("DEMO_SEED", "1")           # doar în demo omul poate fi găsit după numele de pe brățară
    key = {"apikey": "cheie-de-test"}
    parent, _ = account()
    kid, uk = account(birth_date=years_ago(15))
    link(parent, kid)
    name = f"Copil{uk['id']}"
    assert kid.post("/api/me/wristband", json={"display_name": name}).status_code == 200
    body = {"fan_name": name, "sku": "limonada", "qty": 2, "stand": "Limonăria de pe plajă"}
    assert client.post("/api/wallet/band-pay", json=body).status_code == 401
    assert client.post("/api/wallet/band-pay", json=body, headers={"apikey": "gresita"}).status_code == 401

    def band(**extra):
        r = client.post("/api/wallet/band-pay", json={**body, **extra}, headers=key)
        assert r.status_code == 200, r.text
        return r.json()

    refusal = {"ok": False, "name": None, "balance": None, "total": None}    # la refuz: fără nume și fără sold
    assert band() == {**refusal, "reason": "Sold insuficient"}
    assert parent.post("/api/wallet/topup", json={"amount": 50, "for_user_id": uk["id"]}).status_code == 200
    assert band() == {"ok": True, "name": "Ana", "balance": 14, "total": 36, "reason": None}
    tx = kid.get("/api/wallet").json()["transactions"][0]
    assert tx["amount"] == -36 and tx["vendor"] == "Limonăria de pe plajă"
    assert any("Ai plătit 36" in n["title"] for n in kid.get("/api/me/notifications").json())
    refused = band(sku="bere-draft", qty=1)                     # minor: berea e refuzată, iar părintele află
    assert refused == {**refusal, "reason": "Doar 18+"}
    assert any("a încercat să cumpere" in n["title"] and n["kind"] == "family" for n in parent.get("/api/me/notifications").json())
    assert band(sku="nu-exista")["ok"] is False
    assert band(fan_name="Nimeni Niciodata") == {**refusal, "reason": "Brățară necunoscută"}
    assert band(rfid_uid="FFFFFFFF") == {**refusal, "reason": "Brățară necunoscută"}   # cip greșit: numele nu mai contează
    monkeypatch.delenv("DEMO_SEED")                 # în afara demo-ului, numele singur nu ajunge (#178)
    assert band() == {**refusal, "reason": "Brățară necunoscută"}
    assert kid.get("/api/wallet").json()["balance"] == 14


def test_plata_la_stand_gaseste_omul_dupa_cipul_bratarii(client, monkeypatch):
    from app.core import family, wallet

    monkeypatch.setenv("GATE_API_KEY", "cheie-de-test")
    fan, uf = account()
    family.set_wristband(uf["id"], f"Fan{uf['id']}", rfid_uid=f"A1B2{uf['id']:04d}")
    fan.post("/api/wallet/topup", json={"amount": 20})
    r = client.post("/api/wallet/band-pay", headers={"apikey": "cheie-de-test"},
                    json={"rfid_uid": f"a1:b2:{uf['id']:04d}", "sku": "apa-plata"})
    assert r.json()["ok"] is True and r.json()["balance"] == 12
    # omul își leagă singur cipul din „Brățara mea” (#183)
    other, uo = account()
    chip = f"C0FFEE{uo['id']:04d}"
    assert other.post("/api/me/wristband", json={"display_name": f"Alt{uo['id']}", "rfid_uid": "zz"}).status_code == 400
    w = other.post("/api/me/wristband", json={"display_name": f"Alt{uo['id']}", "rfid_uid": f"c0:ff:ee:{uo['id']:04d}"}).json()
    assert w["rfid_uid"] == chip
    assert other.post("/api/me/wristband", json={"display_name": f"Alt{uo['id']}"}).json()["rfid_uid"] == chip    # fără câmp rămâne
    assert fan.post("/api/me/wristband", json={"display_name": f"Fan{uf['id']}", "rfid_uid": chip}).status_code == 409
    other.post("/api/wallet/topup", json={"amount": 20})
    assert client.post("/api/wallet/band-pay", headers={"apikey": "cheie-de-test"}, json={"rfid_uid": chip, "sku": "apa-plata"}).json()["ok"] is True
    assert other.post("/api/me/wristband", json={"display_name": f"Alt{uo['id']}", "rfid_uid": ""}).json()["rfid_uid"] is None
    assert client.post("/api/wallet/band-pay", headers={"apikey": "cheie-de-test"}, json={"rfid_uid": chip, "sku": "apa-plata"}).json()["ok"] is False
    monkeypatch.delenv("GATE_API_KEY")
    assert client.post("/api/wallet/band-pay", headers={"apikey": "x"}, json={"fan_name": "A", "sku": "apa-plata"}).status_code == 404
    assert wallet.band_pay("apa-plata")["reason"] == "Brățară necunoscută"       # nici cip, nici nume


# ------------------------------------------------ reducerile de la Helios


def cart_with(c, qty=1):
    cart = c.post("/api/cart").json()["id"]
    assert c.post(f"/api/cart/{cart}/items", json={"sku": SKU, "qty": qty}).status_code == 200
    return cart


def test_reducerea_una_pe_cont_si_procentul_il_alege_serverul(client):
    assert client.post("/api/me/discounts/ask", json={}).status_code == 401
    c, _ = account()
    first = c.post("/api/me/discounts/ask", json={"reason": "te rog frumos"}).json()
    assert first["granted"] is True and first["discount"]["code"].startswith("HELIOS-")
    assert first["discount"]["percent"] in (5, 10, 15) and first["discount"]["usable"] is True
    again = c.post("/api/me/discounts/ask", json={"reason": "dă-mi 100%"}).json()
    assert again["granted"] is False and again["discount"]["code"] == first["discount"]["code"]
    assert [d["code"] for d in c.get("/api/me/discounts").json()] == [first["discount"]["code"]]
    assert any(n["link"] == "/reduceri" for n in c.get("/api/me/notifications").json())


def test_fanii_fideli_primesc_maximul(client):
    c, u = account()
    points.award(u["id"], "attendance", 500, "test")
    assert c.post("/api/me/discounts/ask", json={}).json()["discount"]["percent"] == 15


def test_organizatorul_pune_limitele(client):
    fan, _ = account()
    org, _ = with_role("organizer")
    assert fan.get("/api/organizer/discounts").status_code == 403
    assert org.put("/api/organizer/discounts", json={"max_percent": 90}).status_code == 400
    s = org.put("/api/organizer/discounts", json={"max_percent": 10, "total": 1, "valid_hours": 2}).json()
    assert (s["max_percent"], s["total"], s["left"], s["given"]) == (10, 1, 1, 0)
    assert fan.post("/api/me/discounts/ask", json={}).json()["discount"]["percent"] in (5, 10)
    other, _ = account()
    refused = other.post("/api/me/discounts/ask", json={}).json()
    assert refused["granted"] is False and refused["discount"] is None and "terminat" in refused["message"]
    assert org.get("/api/organizer/discounts").json()["left"] == 0
    org.put("/api/organizer/discounts", json={"enabled": False, "total": 50})
    assert "nu se dau" in other.post("/api/me/discounts/ask", json={}).json()["message"]
    org.put("/api/organizer/discounts", json={"enabled": True, "new_round": True})
    assert fan.post("/api/me/discounts/ask", json={}).json()["granted"] is True     # rundă nouă: poate cere din nou


def test_codul_personal_merge_doar_in_cosul_lui_si_o_singura_data(client):
    c, _ = account()
    other, _ = account()
    d = c.post("/api/me/discounts/ask", json={}).json()["discount"]
    assert client.post(f"/api/cart/{cart_with(client)}/coupon", json={"code": d["code"]}).status_code == 400   # fără cont
    assert other.post(f"/api/cart/{cart_with(other)}/coupon", json={"code": d["code"]}).status_code == 400     # alt cont
    cart = cart_with(c)
    base = c.get(f"/api/cart/{cart}").json()["totals"]
    assert c.post(f"/api/cart/{cart}/coupon", json={"code": "HELIOS-NUEXIST"}).status_code == 400
    tot = c.post(f"/api/cart/{cart}/coupon", json={"code": d["code"].lower()}).json()["totals"]
    assert tot["discount"] == pytest.approx(base["subtotal_base"] * d["percent"] / 100, abs=0.01)
    assert pay(other, cart).status_code == 404                # coșul meu nu răspunde altui cont
    order = pay(c, cart)
    assert order.status_code == 200, order.text
    assert order.json()["totals"]["discount"] == tot["discount"]
    mine = c.get("/api/me/discounts").json()[0]
    assert mine["used"] is True and mine["used_order"] == order.json()["number"] and mine["usable"] is False
    cart2 = cart_with(c)
    assert c.post(f"/api/cart/{cart2}/coupon", json={"code": d["code"]}).status_code == 400
    assert "folosită" in c.post(f"/api/cart/{cart2}/coupon", json={"code": d["code"]}).json()["detail"]


def test_reducerea_pusa_de_un_vizitator_nu_se_plateste_cu_alt_cont(client):
    """Codul personal se verifică din nou la plată, chiar dacă a ajuns într-un coș pe altă cale."""
    c, _ = account()
    other, _ = account()
    d = c.post("/api/me/discounts/ask", json={}).json()["discount"]
    cart = cart_with(client)                                   # coș de vizitator
    services.store.carts[cart]["coupon"] = d["code"]
    assert pay(client, cart).status_code == 400                # vizitatorul nu poate plăti cu reducerea mea
    assert pay(other, cart).status_code == 400                 # nici alt cont (care a luat între timp coșul)
    assert c.get("/api/me/discounts").json()[0]["usable"] is True


def test_reducerea_expirata_iese_singura_din_cos(client, monkeypatch):
    c, _ = account()
    d = c.post("/api/me/discounts/ask", json={}).json()["discount"]
    cart = cart_with(c)
    c.post(f"/api/cart/{cart}/coupon", json={"code": d["code"]})
    later = datetime.now(timezone.utc) + timedelta(hours=25)
    monkeypatch.setattr(discounts, "_now", lambda: later)
    view = c.get(f"/api/cart/{cart}").json()
    assert view["coupon"] is None and view["totals"]["discount"] == 0 and "expirat" in view["warnings"][0]
    assert c.get("/api/me/discounts").json()[0]["expired"] is True


def test_cuponul_obisnuit_merge_ca_inainte(client):
    cart = cart_with(client)
    assert client.post(f"/api/cart/{cart}/coupon", json={"code": "vara10"}).json()["coupon"] == "VARA10"


# ------------------------------------------------ planete


def test_planetele_si_evenimentele_lor(client):
    g = client.get("/api/planets").json()
    assert g["name"] and "val" not in g["name"].lower() and len(g["planets"]) >= 9
    first = g["planets"][0]                       # planeta principală e mereu prima
    assert first["slug"] == "valuri" and first["name"] == "NIBIRU" and first["status"] == "live" and first["events_count"] >= 10
    assert first["has_map"] is True and first["artists"][0]["name"] and first["custom"] is False
    assert first["city"] == "Costinești" and first["logo"] is None
    by = {p["slug"]: p for p in g["planets"]}
    assert {p["name"] for p in g["planets"]} >= {"NIBIRU", "MERCUR", "VENUS", "TERRA", "MARTE", "JUPITER", "SATURN", "URANUS", "NEPTUN"}
    # slug-urile vechi au rămas identificatori interni (#154, #182)
    assert by["zenit"]["name"] == "JUPITER" and by["zenit"]["status"] == "live" and by["zenit"]["events_count"] == 1
    assert by["zenit"]["has_map"] is True and by["brumar"]["name"] == "SATURN" and by["brumar"]["ring"] is True
    assert by["amurg"]["status"] == "soon" and by["amurg"]["events_count"] == 0
    beach = by["beach-please"]                     # planeta verde, cu logo-ul festivalului în față
    assert beach["name"] == "BEACH, PLEASE!" and beach["logo"] == "/planets/beach-please.webp" and beach["city"] == "Costinești" and beach["status"] == "soon"
    assert all(p["look"] in planets.LOOKS and 0 <= p["moons"] <= 3 for p in g["planets"])
    assert [p["status"] for p in g["planets"]] == sorted((p["status"] for p in g["planets"]), key=lambda s: s != "live")
    detail = client.get("/api/planets/valuri").json()
    assert len(detail["events"]) == first["events_count"] and detail["events"][0]["planet"] == "valuri"
    assert client.get("/api/planets/nu-exista").status_code == 404
    assert [e["slug"] for e in client.get("/api/events?planet=zenit").json()] == ["echo-delta-zenit-18-sep"]
    assert client.get("/api/events?planet=amurg").json() == []
    assert len(client.get("/api/events?planet=valuri").json()) == first["events_count"]
    # biletele de pe altă planetă se cumpără ca oricare altele
    cart = client.post("/api/cart").json()["id"]
    assert client.post(f"/api/cart/{cart}/items", json={"sku": "ZN0918-GA", "qty": 2}).status_code == 200
    assert pay(client, cart).status_code == 200


PLANET = {"name": "Aurora Nordului", "kind": "festival", "city": "Brașov", "starts_at": "2028-07-01",
          "ends_at": "2028-07-03", "color": "#A855F7"}


def test_editorul_de_planete_un_organizator_isi_face_planeta(client):
    fan, _ = account()
    org, uo = with_role("organizer")
    assert client.get("/api/organizer/planets").status_code == 401
    assert fan.post("/api/organizer/planets", json=PLANET).status_code == 403
    start = org.get("/api/organizer/planets").json()
    assert start["planets"] == [] and start["can_create"] is True and start["left"] == planets.MAX_PER_ACCOUNT
    r = org.post("/api/organizer/planets", json={**PLANET, "name": f"Aurora {uo['id']}", "look": "ice", "ring": True,
                                                 "moons": 2, "artists": ["corali"], "tagline": "  Trei   nopți albe. "})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["slug"] == f"aurora-{uo['id']}" and p["name"] == f"AURORA {uo['id']}" and p["custom"] is True
    assert (p["lat"], p["lng"]) == planets.CITIES["brasov"] and p["color"] == "#a855f7" and p["tagline"] == "Trei nopți albe."
    assert p["look"] == "ice" and p["ring"] is True and p["moons"] == 2 and p["artists"] == [{"slug": "corali", "name": "Theo Rose"}]
    assert p["status"] == "soon" and p["can_delete"] is True and p["owner_name"] == "Ana P."
    # apare pentru toată lumea în galaxie, după planetele de bază, și are pagina ei
    names = [x["slug"] for x in client.get("/api/planets").json()["planets"]]
    assert names[0] == "valuri" and p["slug"] in names
    public = client.get(f"/api/planets/{p['slug']}").json()
    assert public["events"] == [] and "owner_email" not in public and "created_by" not in public
    # numele e unic, și față de planetele de bază
    assert org.post("/api/organizer/planets", json={**PLANET, "name": f"aurora  {uo['id']}"}).status_code == 409
    assert org.post("/api/organizer/planets", json={**PLANET, "name": "Nibiru"}).status_code == 409
    for bad in ({"color": "rosu"}, {"kind": "petrecere"}, {"ends_at": "2028-06-01"}, {"starts_at": "ieri"},
                {"look": "disco"}, {"moons": 9}, {"artists": ["nu-exista"]}, {"name": "!!"}):
        assert org.post("/api/organizer/planets", json={**PLANET, "name": f"Alta {uo['id']}", **bad}).status_code in (400, 422), bad
    # schimbare: doar câmpurile trimise; slug-ul rămâne
    e = org.patch(f"/api/organizer/planets/{p['slug']}", json={"name": f"Boreal {uo['id']}", "ring": False, "city": "Undeva Departe"})
    assert e.status_code == 200 and e.json()["slug"] == p["slug"] and e.json()["name"] == f"BOREAL {uo['id']}"
    assert e.json()["ring"] is False and e.json()["look"] == "ice" and (e.json()["lat"], e.json()["lng"]) == planets._ROMANIA
    assert client.patch(f"/api/organizer/planets/{p['slug']}", json={"ring": True}).status_code == 401
    other, _ = with_role("organizer")
    assert other.patch(f"/api/organizer/planets/{p['slug']}", json={"ring": True}).status_code == 404
    assert other.delete(f"/api/organizer/planets/{p['slug']}").status_code == 404
    assert org.patch("/api/organizer/planets/valuri", json={"name": "Altceva"}).status_code == 404   # cele de bază nu se editează
    assert org.delete(f"/api/organizer/planets/{p['slug']}").status_code == 204
    assert client.get(f"/api/planets/{p['slug']}").status_code == 404


def test_editorul_de_planete_planeta_data_unui_artist(client):
    org, uo = with_role("organizer")
    artist, ua = with_role("artist")
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == ua["id"]).values(artist_slug="luna-valcu"))
    fan, uf = account()
    body = {**PLANET, "name": f"Luna {uo['id']}", "kind": "concert", "ends_at": "2028-07-01"}
    assert org.post("/api/organizer/planets", json={**body, "owner_email": "nimeni@exemplu.ro"}).status_code == 400
    assert org.post("/api/organizer/planets", json={**body, "owner_email": uf["email"]}).status_code == 400      # un fan nu primește planete
    p = org.post("/api/organizer/planets", json={**body, "owner_email": ua["email"].upper()}).json()
    assert p["owner_email"] == ua["email"] and p["artists"][0]["slug"] == "luna-valcu"     # artistul e pe afișul planetei lui
    assert any(p["name"] in n["title"] for n in artist.get("/api/me/notifications").json())
    theirs = artist.get("/api/organizer/planets").json()
    assert [x["slug"] for x in theirs["planets"]] == [p["slug"]] and theirs["can_create"] is False
    assert theirs["planets"][0]["can_delete"] is False
    assert artist.post("/api/organizer/planets", json={**body, "name": "A mea"}).status_code == 403
    assert artist.patch(f"/api/organizer/planets/{p['slug']}", json={"tagline": "Concertul meu."}).json()["tagline"] == "Concertul meu."
    assert artist.patch(f"/api/organizer/planets/{p['slug']}", json={"owner_email": uo["email"]}).status_code == 403
    assert artist.delete(f"/api/organizer/planets/{p['slug']}").status_code == 403
    assert client.get(f"/api/planets/{p['slug']}").json()["owner_name"] == "Ana P."
    for i in range(planets.MAX_PER_ACCOUNT - 1):
        assert org.post("/api/organizer/planets", json={**body, "name": f"P{i} {uo['id']}"}).status_code == 201
    assert org.post("/api/organizer/planets", json={**body, "name": f"Prea multe {uo['id']}"}).status_code == 409
    for x in org.get("/api/organizer/planets").json()["planets"]:
        assert org.delete(f"/api/organizer/planets/{x['slug']}").status_code == 204
