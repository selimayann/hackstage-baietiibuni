"""Owner: Ayan. WAVEZ: roluri și vârstă, locul comun pentru date, notificări, familie, poartă, portofel, puncte, abonamente."""
import uuid
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.pool import StaticPool

from app.core import db, demo, docstore, notifications, points, subscriptions
from app.core.store import store
from app.main import app
from tests.conftest import pay

GATE_KEY = "cheie-de-test-pentru-poarta"
ARTIST = "luna-valcu"


def uid() -> str:
    return uuid.uuid4().hex[:10]


def years_ago(n: int) -> str:
    today = date.today()
    return today.replace(year=today.year - n, day=min(today.day, 28)).isoformat()


def account(**extra):
    """Un cont nou, confirmat, cu propriul client (propriul cookie de sesiune). Întoarce (client, user)."""
    c = TestClient(app)
    email = f"{uid()}@exemplu.ro"
    r = c.post("/api/auth/register", json={
        "email": email, "password": "parola123", "first_name": extra.pop("first_name", "Ana"), "last_name": "Pop", **extra})
    assert r.status_code == 200, r.text
    r = c.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]})
    assert r.status_code == 200, r.text
    return c, r.json()["user"]


def with_role(role: str, **extra):
    c, user = account(**extra)
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == user["id"]).values(role=role))
    return c, c.get("/api/auth/me").json()["user"]


def link(parent, child):
    code = parent.post("/api/family/invite").json()["code"]
    r = child.post("/api/family/join", json={"code": code})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture
def gate(monkeypatch):
    """Trimite un eveniment exact cum îl trimite ESP32."""
    monkeypatch.setenv("GATE_API_KEY", GATE_KEY)
    c = TestClient(app)

    def send(fan_name, event, gate="Poarta 1", key=GATE_KEY):
        headers = {"apikey": key} if key else {}
        return c.post("/rest/v1/gate_events", json={"fan_name": fan_name, "event": event, "gate": gate}, headers=headers)

    return send


# ------------------------------------------------ roluri și vârstă


def test_un_cont_nou_e_fan_si_nu_isi_poate_alege_rolul():
    c = TestClient(app)
    email = f"{uid()}@exemplu.ro"
    r = c.post("/api/auth/register", json={
        "email": email, "password": "parola123", "first_name": "Ana", "last_name": "Pop", "role": "organizer", "artist_slug": ARTIST})
    user = c.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]}).json()["user"]
    assert user["role"] == "fan" and user["artist_slug"] is None
    assert user["language"] == "ro" and user["is_minor"] is False


def test_minorul_rezulta_din_data_nasterii():
    _, kid = account(birth_date=years_ago(15))
    _, adult = account(birth_date=years_ago(30))
    _, unknown = account()
    assert kid["is_minor"] is True and adult["is_minor"] is False and unknown["is_minor"] is False


def test_data_nasterii_se_pune_o_singura_data():
    c, kid = account(birth_date=years_ago(15))
    body = {"first_name": "Ana", "last_name": "Pop", "birth_date": years_ago(30)}
    assert c.patch("/api/auth/me", json=body).status_code == 400
    assert c.get("/api/auth/me").json()["user"]["is_minor"] is True
    c2, _ = account()  # fără dată: o poate pune acum
    r = c2.patch("/api/auth/me", json={"first_name": "Ana", "last_name": "Pop", "birth_date": years_ago(16), "language": "de", "country": "de"})
    assert r.status_code == 200 and r.json()["is_minor"] is True
    assert r.json()["language"] == "de" and r.json()["country"] == "DE"


def test_data_nasterii_gresita_e_refuzata():
    c = TestClient(app)
    for bad in ("2999-01-01", "ieri", "1800-01-01"):
        r = c.post("/api/auth/register", json={
            "email": f"{uid()}@exemplu.ro", "password": "parola123", "first_name": "Ana", "last_name": "Pop", "birth_date": bad})
        assert r.status_code == 422, bad


def test_rutele_pe_rol_cer_rolul_potrivit():
    assert TestClient(app).get("/api/organizer/gate").status_code == 401
    fan, _ = account()
    assert fan.get("/api/organizer/gate").status_code == 403
    organizer, user = with_role("organizer")
    assert user["role"] == "organizer"
    assert organizer.get("/api/organizer/gate").status_code == 200


def test_o_baza_veche_primeste_coloanele_noi():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email VARCHAR(254) NOT NULL UNIQUE, "
            "password_hash VARCHAR(255) NOT NULL, first_name VARCHAR(60) NOT NULL, last_name VARCHAR(60) NOT NULL, "
            "phone VARCHAR(20), verified BOOLEAN NOT NULL, created_at DATETIME NOT NULL)"))
        conn.execute(text(
            "INSERT INTO users (email, password_hash, first_name, last_name, verified, created_at) "
            "VALUES ('vechi@exemplu.ro', 'x', 'A', 'B', 1, '2026-12-12 10:00:00')"))
    db.init_db(engine)
    with engine.connect() as conn:
        assert conn.execute(text("SELECT role, language, birth_date FROM users")).one() == ("fan", "ro", None)
    assert db.migrate(engine) == []  # a doua oară nu mai are ce adăuga


def test_o_baza_veche_primeste_si_indexul_unic_pentru_punctele_zilnice():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    with engine.begin() as conn:  # tabelul de puncte, așa cum era înainte de `once_key`
        conn.execute(text(
            "CREATE TABLE points_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, "
            "reason VARCHAR(20) NOT NULL, amount INTEGER NOT NULL, description VARCHAR(200) NOT NULL, "
            "created_at DATETIME NOT NULL)"))
        conn.execute(text("INSERT INTO points_ledger (user_id, reason, amount, description, created_at) "
                          "VALUES (1, 'clip', 50, 'vechi', '2026-12-12 10:00:00'), (1, 'clip', 50, 'vechi', '2026-12-12 10:00:01')"))
    db.init_db(engine)
    row = "INSERT INTO points_ledger (user_id, reason, amount, description, created_at, once_key) VALUES (1, 'clip', 50, 'nou', '2026-12-13 10:00:00', '1:clip:2026-12-13')"
    with engine.begin() as conn:
        conn.execute(text(row))
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(text(row))
    assert db.migrate(engine) == []


def test_punctele_zilnice_nu_se_dau_de_doua_ori_nici_la_cereri_simultane(monkeypatch):
    _, user = account()
    monkeypatch.setattr(points, "_awarded_recently", lambda *a: False)   # ca două cereri care au trecut deodată de verificare
    assert points.award_once_per_day(user["id"], "clip", points.CLIP, "Clip") is True
    assert points.award_once_per_day(user["id"], "clip", points.CLIP, "Clip") is False
    assert points.award_once_per_day(user["id"], "comment", points.COMMENT, "Comentariu") is True   # alt motiv, altă cheie
    assert points.balance(user["id"]) == points.CLIP + points.COMMENT
    points.award(user["id"], "clip", 1, "fără cheie")    # punctele obișnuite nu sunt atinse
    points.award(user["id"], "clip", 1, "fără cheie")
    assert points.balance(user["id"]) == points.CLIP + points.COMMENT + 2


# ------------------------------------------------ locul comun pentru date


def test_docstore_scrie_gaseste_si_sterge():
    col = f"test.{uid()}"
    docstore.put(col, "a", {"artist_slug": "corali", "n": 1})
    docstore.put(col, "b", {"artist_slug": "corali", "n": 2})
    docstore.put(col, "c", {"artist_slug": "meduza", "n": 3})
    docstore.put(col, "a", {"artist_slug": "corali", "n": 10})  # înlocuiește
    assert docstore.get(col, "a") == {"artist_slug": "corali", "n": 10}
    assert [d["n"] for d in docstore.find(col, artist_slug="corali")] == [10, 2]
    assert len(docstore.find(col)) == 3 and docstore.keys(col) == ["a", "b", "c"]
    docstore.delete(col, "a")
    assert docstore.get(col, "a") is None and docstore.get(col, "nu-exista") is None


# ------------------------------------------------ notificări


def test_notificarile_sunt_doar_ale_contului_lor():
    a, ua = account()
    b, ub = account()
    assert notifications.notify(ua["id"], "system", "Salut", "Prima", link="/cont") is True
    notifications.notify(ua["id"], "community", "A doua", "Text")
    notifications.notify(ub["id"], "system", "Pentru B", "Text")
    mine = a.get("/api/me/notifications").json()
    assert [n["title"] for n in mine] == ["A doua", "Salut"] and not any(n["read"] for n in mine)
    assert mine[1]["link"] == "/cont" and notifications.unread_count(ua["id"]) == 2

    # B nu poate marca notificările lui A ca citite
    b.post("/api/me/notifications/read", json={"ids": [mine[0]["id"]]})
    assert notifications.unread_count(ua["id"]) == 2
    a.post("/api/me/notifications/read", json={"ids": [mine[0]["id"]]})
    assert notifications.unread_count(ua["id"]) == 1
    a.post("/api/me/notifications/read")
    assert notifications.unread_count(ua["id"]) == 0 and notifications.unread_count(ub["id"]) == 1
    assert TestClient(app).get("/api/me/notifications").status_code == 401


def test_notificare_cu_tip_gresit_sau_cont_inexistent():
    with pytest.raises(ValueError):
        notifications.notify(1, "nu-exista", "x", "y")
    assert notifications.notify(10**9, "system", "x", "y") is False


# ------------------------------------------------ familie


def test_parintele_si_copilul_se_leaga_cu_cod():
    parent, up = account(first_name="Maria", birth_date=years_ago(40))
    child, uc = account(first_name="Andrei", birth_date=years_ago(15))
    invite = parent.post("/api/family/invite").json()
    assert len(invite["code"]) == 6
    assert child.post("/api/family/join", json={"code": "ZZZZZZ"}).status_code == 400
    assert parent.post("/api/family/join", json={"code": invite["code"]}).status_code == 400  # propriul cod

    seen_by_child = child.post("/api/family/join", json={"code": invite["code"].lower()}).json()
    assert [(m["relation"], m["first_name"]) for m in seen_by_child] == [("parent", "Maria")]
    assert seen_by_child[0]["inside"] is None and "wallet_balance" not in seen_by_child[0]

    kids = parent.get("/api/family").json()
    assert [(m["relation"], m["first_name"], m["is_minor"]) for m in kids] == [("child", "Andrei", True)]
    assert kids[0]["inside"] is None and kids[0]["last_event"] is None and kids[0]["wallet_balance"] == 0
    assert child.post("/api/family/join", json={"code": invite["code"]}).status_code == 400  # codul s-a consumat
    assert "Andrei s-a legat de contul tău" in [n["title"] for n in parent.get("/api/me/notifications").json()]

    # copilul rupe legătura, iar părintele e anunțat
    assert child.delete(f"/api/family/{up['id']}").json() == []
    assert parent.get("/api/family").json() == []
    assert parent.delete(f"/api/family/{uc['id']}").status_code == 404


def test_un_minor_nu_poate_adauga_copii_si_un_strain_nu_vede_nimic():
    kid, uk = account(birth_date=years_ago(15))
    assert kid.post("/api/family/invite").status_code == 403
    stranger, _ = account()
    assert stranger.get(f"/api/family/{uk['id']}/events").status_code == 403
    assert TestClient(app).get("/api/family").status_code == 401


# ------------------------------------------------ poarta


def test_poarta_cere_cheia(gate, monkeypatch):
    assert gate("Cineva", "intrat", key=None).status_code == 401
    assert gate("Cineva", "intrat", key="alta-cheie").status_code == 401
    assert TestClient(app).get("/rest/v1/gate_events").status_code in (404, 405)  # nu se poate citi
    r = gate("Cineva", "zburat")
    assert r.status_code == 422
    monkeypatch.setenv("GATE_API_KEY", "")
    assert gate("Cineva", "intrat").status_code == 404  # fără cheie configurată, poarta e oprită


def test_parintele_afla_cand_copilul_intra_si_iese(gate):
    parent, _ = account(first_name="Maria", birth_date=years_ago(40))
    child, uc = account(first_name="Andrei", birth_date=years_ago(15))
    stranger, _ = account()
    link(parent, child)
    name = f"Andrei {uid()}"
    band = child.post("/api/me/wristband", json={"display_name": name}).json()
    assert band["display_name"] == name and 10 <= band["ble_id"] <= 255
    assert stranger.post("/api/me/wristband", json={"display_name": name.upper()}).status_code == 409
    assert stranger.post("/api/me/wristband", json={"display_name": "Andrei"}).status_code == 409  # numele brățării de demo

    r = gate(name.upper(), "intrat")  # numele se compară fără majuscule
    assert r.status_code == 201 and r.content == b""
    kid = parent.get("/api/family").json()[0]
    assert kid["inside"] is True and kid["last_event"]["event"] == "intrat" and kid["last_event"]["gate"] == "Poarta 1"
    notes = [n for n in parent.get("/api/me/notifications").json() if n["kind"] == "gate"]
    assert notes[0]["title"] == "Andrei a intrat în festival" and notes[0]["body"].startswith("Poarta 1 · ")
    assert notes[0]["link"] == "/familie"
    assert child.get("/api/me/points").json()["balance"] == points.ATTENDANCE

    gate(name, "iesit", gate="Iesirea principala")
    gate(name, "intrat")  # a doua intrare în aceeași zi nu mai dă puncte
    gate(name, "iesit", gate="Iesirea principala")
    kid = parent.get("/api/family").json()[0]
    assert kid["inside"] is False and kid["last_event"]["gate"] == "Iesirea principala"
    events = parent.get(f"/api/family/{uc['id']}/events").json()
    assert [e["event"] for e in events] == ["iesit", "intrat", "iesit", "intrat"]
    assert child.get("/api/me/points").json()["balance"] == points.ATTENDANCE
    assert stranger.get(f"/api/family/{uc['id']}/events").status_code == 403


def test_trecerea_fara_scanare_ajunge_la_organizator_fara_nume(gate):
    organizer, _ = with_role("organizer")
    fan, _ = account()
    name = f"Fan {uid()}"
    fan.post("/api/me/wristband", json={"display_name": name})
    before = organizer.get("/api/organizer/gate").json()

    assert gate(name, "intrat").status_code == 201
    assert gate(f"Nelegat {uid()}", "intrat").status_code == 201  # nume fără cont: se numără, fără notificare
    assert gate("necunoscut", "trecere_fara_scanare").status_code == 201

    after = organizer.get("/api/organizer/gate").json()
    assert after["inside"] == before["inside"] + 2
    assert len(after["alerts"]) == min(20, len(before["alerts"]) + 1)
    assert after["alerts"][0]["event"] == "trecere_fara_scanare"
    names = {e["fan_name"] for e in after["events"]}
    assert name not in names and "F***" in names  # organizatorul nu vede numele fanilor
    notes = organizer.get("/api/me/notifications").json()
    assert notes[0]["kind"] == "safety" and notes[0]["title"] == "Trecere fără scanare"
    assert fan.get("/api/me/notifications").json() == []


# ------------------------------------------------ portofel


def test_portofelul_alimentare_plata_si_returnare():
    c, _ = account(birth_date=years_ago(25))
    w = c.get("/api/wallet").json()
    assert w["balance"] == 0 and w["can_buy_alcohol"] is True and w["transactions"] == []
    assert c.post("/api/wallet/topup", json={"amount": 5}).status_code == 400
    assert c.post("/api/wallet/topup", json={"amount": 5000}).status_code == 400
    assert c.post("/api/wallet/pay", json={"sku": "limonada"}).status_code == 409  # nu are bani
    assert c.post("/api/wallet/topup", json={"amount": 100}).json()["balance"] == 100

    w = c.post("/api/wallet/pay", json={"sku": "limonada", "qty": 2}).json()
    assert w["balance"] == 64 and w["transactions"][0]["amount"] == -36 and w["transactions"][0]["vendor"] == "Limonăria"
    assert c.post("/api/wallet/pay", json={"sku": "bere-draft"}).json()["balance"] == 48
    assert c.post("/api/wallet/pay", json={"sku": "nu-exista"}).status_code == 404
    assert c.post("/api/wallet/pay", json={"sku": "tricou"}).status_code == 409

    w = c.post("/api/wallet/refund").json()
    assert w["balance"] == 0 and w["transactions"][0]["type"] == "refund" and w["transactions"][0]["amount"] == -48
    menu = TestClient(app).get("/api/wallet/menu").json()  # meniul e public
    assert any(m["adults_only"] for m in menu) and TestClient(app).get("/api/wallet").status_code == 401


def test_minorul_nu_poate_cumpara_alcool_iar_parintele_il_alimenteaza():
    parent, _ = account(first_name="Maria", birth_date=years_ago(40))
    child, uc = account(first_name="Andrei", birth_date=years_ago(15))
    stranger, _ = account()
    link(parent, child)

    assert stranger.post("/api/wallet/topup", json={"amount": 50, "for_user_id": uc["id"]}).status_code == 403
    mine = parent.post("/api/wallet/topup", json={"amount": 100, "for_user_id": uc["id"]}).json()
    assert mine["balance"] == 0  # e portofelul părintelui; banii au ajuns la copil
    assert parent.get("/api/family").json()[0]["wallet_balance"] == 100

    w = child.get("/api/wallet").json()
    assert w["balance"] == 100 and w["can_buy_alcohol"] is False
    assert w["transactions"][0]["description"] == "Alimentare de la Maria (simulată)"
    r = child.post("/api/wallet/pay", json={"sku": "bere-draft"})
    assert r.status_code == 403 and "adulți" in r.json()["detail"]
    assert child.post("/api/wallet/pay", json={"sku": "limonada"}).json()["balance"] == 82
    assert "Maria ți-a alimentat portofelul" in [n["title"] for n in child.get("/api/me/notifications").json()]


# ------------------------------------------------ abonamente și puncte


def test_abonarea_da_acces_si_puncte_o_singura_data():
    c, u = account()
    tiers = TestClient(app).get(f"/api/artists/{ARTIST}/tiers").json()
    # abonarea e gratuită: un singur nivel, fără preț, cu toate beneficiile
    assert len(tiers) == 1 and tiers[0]["artist_slug"] == ARTIST and tiers[0]["perks"]
    assert tiers[0]["price_month"] == 0 and tiers[0]["name"] == subscriptions.FREE_NAME
    first, last = tiers[0]["id"], "un-nivel-vechi"
    assert TestClient(app).get("/api/artists/nu-exista/tiers").status_code == 404
    assert TestClient(app).post(f"/api/artists/{ARTIST}/subscribe", json={"tier_id": first}).status_code == 401
    assert c.post("/api/artists/nu-exista/subscribe").status_code == 404
    assert subscriptions.is_subscribed(u["id"], ARTIST) is False and subscriptions.is_subscribed(None, ARTIST) is False

    sub = c.post(f"/api/artists/{ARTIST}/subscribe").json()  # fără nivel și fără plată
    assert sub["active"] is True and sub["tier_id"] == first
    assert subscriptions.is_subscribed(u["id"], ARTIST) and u["id"] in subscriptions.subscribers(ARTIST)
    assert c.get("/api/me/points").json()["balance"] == points.SUBSCRIPTION

    c.delete(f"/api/artists/{ARTIST}/subscribe")
    assert not subscriptions.is_subscribed(u["id"], ARTIST) and u["id"] not in subscriptions.subscribers(ARTIST)
    c.post(f"/api/artists/{ARTIST}/subscribe", json={"tier_id": last})  # reabonarea nu mai dă puncte
    assert c.get("/api/me/subscriptions").json()[0]["tier_id"] == first  # un nivel vechi, trimis de o aplicație deschisă dinainte, e tot abonarea gratuită
    assert c.get("/api/me/points").json()["balance"] == points.SUBSCRIPTION


def test_nivelul_urca_si_omul_e_anuntat():
    c, u = account()
    s = c.get("/api/me/points").json()
    assert (s["balance"], s["level"], s["next_level_at"]) == (0, "Val", 500) and s["referral_code"].startswith("W")
    points.award(u["id"], "clip", 480, "Clipuri aprobate")
    assert c.get("/api/me/notifications").json() == []
    points.award(u["id"], "vote", 30, "Voturi")
    s = c.get("/api/me/points").json()
    assert (s["balance"], s["lifetime"], s["level"], s["next_level_at"]) == (510, 510, "Maree", 1500)
    assert s["history"][0]["reason"] == "vote" and s["history"][0]["amount"] == 30
    assert c.get("/api/me/notifications").json()[0]["title"] == "Ai trecut de 500 de puncte"
    with pytest.raises(ValueError):
        points.award(u["id"], "noroc", 5, "x")


def test_codul_de_recomandare_da_puncte_amandurora():
    a, ua = account(first_name="Ioana")
    b, _ = account(first_name="Dan")
    code = a.get("/api/me/points").json()["referral_code"]
    assert a.post("/api/referral/claim", json={"code": code}).status_code == 400  # propriul cod
    assert b.post("/api/referral/claim", json={"code": "WZZZZZZ"}).status_code == 400
    assert b.post("/api/referral/claim", json={"code": code.lower()}).json()["balance"] == points.REFERRAL
    assert a.get("/api/me/points").json()["balance"] == points.REFERRAL
    assert b.post("/api/referral/claim", json={"code": code}).status_code == 409  # o singură dată pe cont
    assert a.get("/api/me/notifications").json()[0]["title"] == "Dan a folosit codul tău"


def test_comanda_platita_da_puncte_contului(cart):
    c, _ = account()
    cart_id = c.post("/api/cart").json()["id"]
    sku = next(p["sku"] for p in store.products.values() if p["kind"] in ("ticket", "pass") and not p.get("needs_selection"))
    assert c.post(f"/api/cart/{cart_id}/items", json={"sku": sku, "qty": 1}).status_code == 200
    order = pay(c, cart_id).json()
    s = c.get("/api/me/points").json()
    assert s["balance"] == int(order["totals"]["grand_total"] // points.LEI_PER_POINT) > 0
    assert s["history"][0]["description"] == f"Comanda {order['number']}"


def test_recompensele_cer_puncte_si_abonament():
    c, u = account()
    guest = TestClient(app).get("/api/rewards").json()
    assert len(guest) >= 3 and not any(r["available"] for r in guest)
    assert c.post("/api/rewards/kfc-25/redeem").status_code == 409  # nu are puncte
    assert c.post("/api/rewards/nu-exista/redeem").status_code == 404
    points.award(u["id"], "clip", 3000, "Clipuri virale")
    assert c.post("/api/rewards/meet-greet/redeem").status_code == 403  # doar pentru abonați

    mine = {r["id"]: r for r in c.get("/api/rewards").json()}
    assert mine["kfc-25"]["available"] and not mine["meet-greet"]["available"]
    assert mine["meet-greet"]["cost"] == 2500 and mine["invitatie-filmari"]["cost"] == 4000
    c.post(f"/api/artists/{ARTIST}/subscribe")
    left = {r["id"]: r for r in c.get("/api/rewards").json()}["meet-greet"]["stock_left"]
    s = c.post("/api/rewards/meet-greet/redeem").json()
    assert s["balance"] == 3000 + points.SUBSCRIPTION - 2500 and s["level"] == "Furtună"  # nivelul nu coboară
    assert {r["id"]: r for r in c.get("/api/rewards").json()}["meet-greet"]["stock_left"] == left - 1


# ------------------------------------------------ conturile de demo


def test_conturile_de_demo(monkeypatch):
    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.delenv("DEMO_PASSWORD", raising=False)
    assert demo.seed() == []  # fără parolă nu se creează nimic
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-demo-1")
    emails = demo.seed()
    assert len(emails) == 9 and demo.seed() == emails  # a doua rulare nu dublează nimic (al 9-lea: Ian, simulare pentru merch)

    def login(name):
        c = TestClient(app)
        r = c.post("/api/auth/login", json={"email": f"{name}@wavez.demo", "password": "parola-de-demo-1"})
        assert r.status_code == 200 and r.json()["user"], r.text
        return c, r.json()["user"]

    artist, ua = login("artist")
    assert ua["role"] == "artist" and ua["artist_slug"] == ARTIST
    organizer, uo = login("organizator")
    assert uo["role"] == "organizer" and organizer.get("/api/organizer/gate").status_code == 200
    mama, _ = login("mama")
    kids = mama.get("/api/family").json()
    assert [(k["first_name"], k["is_minor"]) for k in kids] == [("Andrei", True)]
    andrei, _ = login("andrei")
    assert andrei.get("/api/me/wristband").json() == {"display_name": "Andrei", "ble_id": 1, "rfid_uid": "A1B2C3D4"}   # cipul din firmware (#183)
    _, lena = login("lena")
    assert lena["language"] == "de" and lena["country"] == "DE"
    assert subscriptions.is_subscribed(lena["id"], ARTIST)  # primește mesajele artistului demo, în germană
    ioana, _ = login("ioana")
    assert ioana.get("/api/me/points").json()["balance"] == 420

    monkeypatch.setenv("DEMO_PASSWORD", "alta-parola-2")  # parola schimbată în mediu se aplică la pornire
    demo.seed()
    assert TestClient(app).post("/api/auth/login", json={
        "email": "mama@wavez.demo", "password": "parola-de-demo-1"}).status_code == 401


# ------------------------------------------------ nucleul împreună cu modulele colegilor


def test_conturile_de_demo_au_bilete_si_un_anunt_de_revanzare(monkeypatch):
    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-demo")
    demo.seed()
    demo.seed()  # a doua pornire nu mai cumpără nimic

    mama = TestClient(app)
    assert mama.post("/api/auth/login", json={"email": "mama@wavez.demo", "password": "parola-de-test-demo"}).status_code == 200
    orders = mama.get("/api/me/orders").json()
    assert len(orders) == 1 and len(orders[0]["tickets"]) == 2

    lena = TestClient(app)
    assert lena.post("/api/auth/login", json={"email": "lena@wavez.demo", "password": "parola-de-test-demo"}).status_code == 200
    active = [l for l in lena.get("/api/me/resale").json() if l["status"] == "active"]
    assert len(active) == 1 and active[0]["price"] == 45 and active[0]["price"] < active[0]["max_price"]

    # mama cumpără biletul Lenei: la următoarea pornire Lena are alt anunț
    assert mama.post(f"/api/resale/{active[0]['id']}/buy").status_code == 200
    demo.seed()
    again = [l for l in lena.get("/api/me/resale").json() if l["status"] == "active"]
    assert len(again) == 1 and again[0]["id"] != active[0]["id"]


def test_hubul_lui_robert_se_deschide_cu_abonamentul_si_votul_da_puncte():
    c, u = account()
    hub = c.get(f"/api/artists/{ARTIST}/hub").json()
    locked = [p for p in hub["posts"] if p["locked"]]
    assert hub["subscribed"] is False and locked and not locked[0]["body"]

    # urmărirea și votul se păstrează în docstore, nu în memorie
    assert c.post(f"/api/artists/{ARTIST}/follow").json()["following"] is True
    assert docstore.find("community.follows", user_id=u["id"], artist_slug=ARTIST)
    city = hub["demand"][0]["city"]
    assert c.post(f"/api/artists/{ARTIST}/demand", json={"city": city}).status_code == 200
    assert c.post(f"/api/artists/{ARTIST}/demand", json={"city": city}).status_code == 409
    history = c.get("/api/me/points").json()["history"]
    got = [(h["reason"], h["amount"]) for h in history]   # cel mai nou primul
    assert got[0] == ("vote", points.VOTE)
    assert got[1:] in ([], [("follow", points.FOLLOW)])   # prima urmărire dă și ea puncte, când Robert le pornește (#145)

    # abonarea (plată simulată) deschide postarea în premieră
    tier = hub["tiers"][0]["id"]
    assert c.get(f"/api/artists/{ARTIST}/tiers").json() == hub["tiers"]
    assert c.post(f"/api/artists/{ARTIST}/subscribe", json={"tier_id": tier}).status_code == 200
    hub = c.get(f"/api/artists/{ARTIST}/hub").json()
    assert hub["subscribed"] is True and not any(p["locked"] for p in hub["posts"])
    assert next(p for p in hub["posts"] if p["id"] == locked[0]["id"])["body"]
    base = points.VOTE + points.SUBSCRIPTION
    assert c.get("/api/me/points").json()["balance"] in (base, base + points.FOLLOW)   # cu sau fără punctele de urmărire (#145)


def test_un_artist_fara_hub_nu_are_abonamente():
    c, _ = account()
    slug = next(s for s in store.artists if not TestClient(app).get(f"/api/artists/{s}/tiers").json())
    r = c.post(f"/api/artists/{slug}/subscribe", json={"tier_id": "orice"})
    assert r.status_code == 404 and "nu are încă abonare" in r.json()["detail"]


def test_mesajul_artistului_ajunge_la_abonati_ca_notificare(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    artist, ua = with_role("artist")
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == ua["id"]).values(artist_slug=ARTIST))
    fan, _ = account()
    german, _ = account(language="de")
    for c in (fan, german):
        tier = c.get(f"/api/artists/{ARTIST}/tiers").json()[0]["id"]
        c.post(f"/api/artists/{ARTIST}/subscribe", json={"tier_id": tier})
        c.post("/api/me/notifications/read")

    assert fan.post("/api/studio/broadcast", json={"text": "Salut"}).status_code == 403  # doar artistul
    r = artist.post("/api/studio/broadcast", json={"text": "Ne vedem pe plajă!"})
    assert r.status_code == 200 and r.json()["recipients"] >= 2
    for c in (fan, german):
        note = next(n for n in c.get("/api/me/notifications").json() if not n["read"])
        assert note["kind"] == "community" and note["title"].startswith("Mesaj de la ") and note["body"]
        assert note["link"] == f"/artist/{ARTIST}"
    assert artist.get("/api/studio/broadcasts").json()[0]["text"] == "Ne vedem pe plajă!"


def test_rutele_de_ai_ale_studioului_au_limita(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    artist, ua = with_role("artist")
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == ua["id"]).values(artist_slug=ARTIST))
    codes = [artist.post("/api/studio/broadcast", json={"text": f"Mesaj {i}"}).status_code for i in range(6)]
    assert codes == [200] * 5 + [429]


def test_comunitatea_are_limita_pe_comentarii_clipuri_si_postari():
    """#91: comentariile și clipurile trec prin moderarea AI; like-urile rămân pe limita generală."""
    from app.core import ratelimit

    def hit(method, path, n):
        req = lambda: type("R", (), {"url": type("U", (), {"path": path})(), "method": method,
                                      "headers": {}, "client": type("C", (), {"host": "1.2.3.4"})()})()
        return [ratelimit.check(req()) is None for _ in range(n)]

    assert hit("POST", "/api/posts/p1/comments", 21) == [True] * 20 + [False]
    assert hit("POST", "/api/posts/alta-postare/comments", 1) == [False]      # un contor pentru toate postările
    assert hit("POST", "/api/posts/p1/like", 25) == [True] * 25               # like-urile nu se numără la comentarii
    assert hit("POST", "/api/clips", 11) == [True] * 10 + [False]
    assert hit("POST", "/api/artists/luna-valcu/posts", 11) == [True] * 10 + [False]
    assert hit("POST", "/api/artists/luna-valcu/follow", 31) == [True] * 30 + [False]
    assert hit("GET", "/api/artists/luna-valcu/hub", 5) == [True] * 5


def test_abonarea_tine_locul_urmaririi():
    """Butonul „Urmărește” nu mai există: abonatul (gratuit) vede postările artistului și e numărat printre fani."""
    from app.community import store as community

    c, u = account()
    before = community.follower_count(ARTIST)
    assert c.get("/api/feed").json() == [] and not community.is_following(u, ARTIST)

    assert c.post(f"/api/artists/{ARTIST}/subscribe").status_code == 200
    feed = c.get("/api/feed").json()
    assert feed and all(p["artist_slug"] == ARTIST for p in feed) and not any(p["locked"] for p in feed)
    assert u["id"] in community.followers(ARTIST) and community.follower_count(ARTIST) == before + 1
    assert c.get(f"/api/artists/{ARTIST}/hub").json()["following"] is True

    c.post(f"/api/artists/{ARTIST}/follow")  # urmărirea veche, peste abonare: nu se numără de două ori
    assert community.follower_count(ARTIST) == before + 1
    c.delete(f"/api/artists/{ARTIST}/subscribe")  # renunțarea oprește și urmărirea veche
    assert c.get("/api/feed").json() == [] and community.follower_count(ARTIST) == before
