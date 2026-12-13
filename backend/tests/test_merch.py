"""Owner: Ayan. Merch făcut de fani: designul, acordul artistului, galeria, comanda plătită din portofel, punctele."""
import base64
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core import db
from app.core.store import store
from app.main import app

ARTIST = "luna-valcu"
# cel mai mic PNG valid (1x1, transparent), umplut până trece de pragul minim de mărime
PNG = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
       b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82") + b"\x00" * 64
IMAGE = "data:image/png;base64," + base64.b64encode(PNG).decode()


@pytest.fixture(autouse=True)
def _fara_chei(monkeypatch):
    """Fără chei de API: analiza cade pe decupajul din pagină, iar Stilul AI e oprit."""
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)


def account(role: str | None = None, artist_slug: str | None = None):
    c = TestClient(app)
    email = f"{uuid.uuid4().hex[:10]}@exemplu.ro"
    r = c.post("/api/auth/register", json={"email": email, "password": "parola123", "first_name": "Ana", "last_name": "Pop"})
    assert r.status_code == 200, r.text
    r = c.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]})
    assert r.status_code == 200, r.text
    user = r.json()["user"]
    if role:
        with store.engine.begin() as conn:
            conn.execute(update(db.users).where(db.users.c.id == user["id"]).values(role=role, artist_slug=artist_slug))
        user = c.get("/api/auth/me").json()["user"]
    return c, user


def design(c, **extra):
    r = c.post("/api/merch/designs", json={"image": IMAGE, "artist_slug": ARTIST, "title": "Noaptea de pe plajă", **extra})
    assert r.status_code == 200, r.text
    return r.json()


def topup(c, amount=500):
    r = c.post("/api/wallet/topup", json={"amount": amount})
    assert r.status_code == 200, r.text


def to_artist(d, organizer=None):
    """Organizatorul trimite modelul publicat la artist."""
    org = organizer or account("organizer")[0]
    r = org.post(f"/api/organizer/merch/designs/{d['id']}/send")
    assert r.status_code == 200, r.text
    return r.json()


def buy(c, design_id, **extra):
    return c.post("/api/merch/orders", json={"design_id": design_id, "product": "tricou", "color": "negru", "size": "M", **extra})


def test_optiunile_sunt_publice_si_stilul_ai_e_oprit_fara_cheie():
    r = TestClient(app).get("/api/merch")
    assert r.status_code == 200
    body = r.json()
    assert {p["id"] for p in body["products"]} == {"tricou", "hanorac"}
    assert body["stylize"] is False and body["simulated"] is True
    assert any(a["slug"] == ARTIST for a in body["artists"])


def test_analiza_fara_ai_lasa_decupajul_paginii():
    c, _ = account()
    r = c.post("/api/merch/analyze", json={"image": IMAGE, "width": 800, "height": 600, "artist_slug": ARTIST})
    assert r.status_code == 200, r.text
    assert r.json()["ai"] is False and r.json()["crop"] is None


def test_stilul_ai_fara_cheie_raspunde_409():
    c, _ = account()
    r = c.post("/api/merch/stylize", json={"image": IMAGE, "style": "neon"})
    assert r.status_code == 409


def test_imaginea_trebuie_sa_fie_chiar_imagine():
    c, _ = account()
    fake = "data:image/png;base64," + base64.b64encode(b"<script>alert(1)</script>" * 10).decode()
    r = c.post("/api/merch/designs", json={"image": fake, "artist_slug": ARTIST})
    assert r.status_code == 400
    r = c.post("/api/merch/designs", json={"image": IMAGE, "artist_slug": "nu-exista"})
    assert r.status_code == 400


def test_designul_privat_nu_apare_in_galerie_si_imaginea_e_doar_a_autorului():
    c, _ = account()
    d = design(c)
    assert d["status"] == "private" and d["mine"] is True
    assert all(x["id"] != d["id"] for x in TestClient(app).get("/api/merch/designs").json())
    assert c.get(f"/api/merch/designs/{d['id']}/image").status_code == 200
    other, _ = account()
    assert other.get(f"/api/merch/designs/{d['id']}/image").status_code == 404
    assert buy(other, d["id"]).status_code == 404


def test_publicarea_cere_acordul_artistului_de_pe_design():
    fan, _ = account()
    d = design(fan, publish=True)
    assert d["status"] == "organizer"
    d = to_artist(d)
    assert d["status"] == "pending"
    # alt artist sau un fan nu pot aproba
    stranger, _ = account("artist", "dj-pescarus")
    assert stranger.post(f"/api/merch/designs/{d['id']}/review", json={"approve": True}).status_code == 403
    artist, _ = account("artist", ARTIST)
    pending = artist.get("/api/artist/merch/pending").json()
    assert any(x["id"] == d["id"] and x["can_review"] for x in pending)
    assert artist.get(f"/api/merch/designs/{d['id']}/image").status_code == 200   # îl vede ca să decidă
    r = artist.post(f"/api/merch/designs/{d['id']}/review", json={"approve": True})
    assert r.status_code == 200 and r.json()["status"] == "public"
    assert any(x["id"] == d["id"] for x in TestClient(app).get("/api/merch/designs").json())
    assert TestClient(app).get(f"/api/merch/designs/{d['id']}/image").status_code == 200
    assert artist.post(f"/api/merch/designs/{d['id']}/review", json={"approve": True}).status_code == 409


def test_designul_respins_ramane_al_autorului():
    fan, _ = account()
    d = to_artist(design(fan, publish=True))
    artist, _ = account("artist", ARTIST)
    r = artist.post(f"/api/merch/designs/{d['id']}/review", json={"approve": False, "reason": "Nu-mi place poza."})
    assert r.json()["status"] == "rejected"
    mine = fan.get("/api/me/merch/designs").json()
    assert mine[0]["reject_reason"] == "Nu-mi place poza."
    assert all(x["id"] != d["id"] for x in TestClient(app).get("/api/merch/designs").json())


def test_cumparatura_scade_din_portofel_si_da_puncte_autorului():
    fan, ufan = account()
    d = to_artist(design(fan, publish=True))
    artist, _ = account("artist", ARTIST)
    artist.post(f"/api/merch/designs/{d['id']}/review", json={"approve": True})

    buyer, _ = account()
    assert buy(buyer, d["id"]).status_code == 409   # portofel gol
    topup(buyer, 300)
    before = fan.get("/api/me/points").json()["balance"]
    r = buy(buyer, d["id"], qty=2)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["order"]["total"] == 298 and body["balance"] == 2 and body["designer_points"] == 80
    assert body["order"]["code"].startswith("M-") and body["order"]["artist_share"] == pytest.approx(44.7)
    assert fan.get("/api/me/points").json()["balance"] == before + 80
    assert buyer.get("/api/me/merch/orders").json()[0]["id"] == body["order"]["id"]
    assert next(x for x in TestClient(app).get("/api/merch/designs").json() if x["id"] == d["id"])["sales"] == 2


def test_autorul_isi_poate_cumpara_designul_privat_fara_puncte():
    fan, _ = account()
    d = design(fan)
    topup(fan, 300)
    before = fan.get("/api/me/points").json()["balance"]
    r = buy(fan, d["id"], product="hanorac", color="nisip", size="L")
    assert r.status_code == 200, r.text
    assert r.json()["order"]["total"] == 299 and r.json()["designer_points"] == 0
    assert r.json()["order"]["artist_share"] == 0
    assert fan.get("/api/me/points").json()["balance"] == before


def test_stergerea_unui_design_vandut_il_pastreaza_pentru_comenzi():
    fan, _ = account()
    d = design(fan)
    topup(fan, 300)
    buy(fan, d["id"])
    assert fan.delete(f"/api/merch/designs/{d['id']}").status_code == 200
    assert fan.get("/api/me/merch/designs").json() == []
    assert fan.get(f"/api/merch/designs/{d['id']}/image").status_code == 200   # comanda lui are încă imaginea
    d2 = design(fan)
    assert fan.delete(f"/api/merch/designs/{d2['id']}").status_code == 200
    assert fan.get(f"/api/merch/designs/{d2['id']}/image").status_code == 404


def test_modelele_de_demo_apar_in_galerie_o_singura_data_si_se_pot_cumpara():
    from app.core import merch

    _, artist = account("artist", ARTIST)
    merch.seed_demo(artist["id"])
    assert merch.seed_demo(artist["id"]) == 0   # a doua rulare nu dublează nimic
    c = TestClient(app)
    ids = {d["id"] for d in c.get("/api/merch/designs").json()}
    assert {k for k, *_ in merch.DEMO_DESIGNS} <= ids
    img = c.get("/api/merch/designs/demo-dua/image")
    assert img.status_code == 200 and img.headers["content-type"].startswith("image/svg+xml")
    assert b"COSTINE" in img.content and b"<path" in img.content   # textul și logo-ul NIBIRU
    old = merch.docstore.get(merch.DESIGNS, "demo-dua")
    merch.docstore.put(merch.DESIGNS, "demo-dua", {**old, "demo_version": 1, "sales": 3})
    assert merch.seed_demo(artist["id"]) == 1                # versiunea veche primește printul nou
    assert merch.docstore.get(merch.DESIGNS, "demo-dua")["sales"] == 3
    fan, _ = account()
    topup(fan)
    assert buy(fan, "demo-dua").status_code == 200


def test_organizatorul_pune_pretul_pe_artist_si_artistul_aproba_cu_pretul_vazut():
    org, _ = account("organizer")
    fan, _ = account()
    # doar organizatorul, și doar în limitele de preț
    assert fan.put(f"/api/organizer/merch/prices/{ARTIST}", json={"tricou": 150, "hanorac": 300}).status_code == 403
    assert org.put(f"/api/organizer/merch/prices/{ARTIST}", json={"tricou": 99, "hanorac": 300}).status_code == 400
    assert org.put(f"/api/organizer/merch/prices/{ARTIST}", json={"tricou": 150, "hanorac": 351}).status_code == 400
    r = org.put(f"/api/organizer/merch/prices/{ARTIST}", json={"tricou": 180, "hanorac": 320})
    assert r.status_code == 200 and r.json()["custom"] is True

    d = design(fan, publish=True)
    queue = org.get("/api/organizer/merch").json()["queue"]
    assert any(x["id"] == d["id"] and x["can_price"] for x in queue)
    assert fan.post(f"/api/organizer/merch/designs/{d['id']}/send").status_code == 403
    artist, _ = account("artist", ARTIST)
    assert all(x["id"] != d["id"] for x in artist.get("/api/artist/merch/pending").json())   # încă la organizator
    sent = to_artist(d, org)
    assert sent["prices"] == {"tricou": 180, "hanorac": 320}
    # prețul schimbat după trimitere nu mută ce a văzut artistul
    org.put(f"/api/organizer/merch/prices/{ARTIST}", json={"tricou": 120, "hanorac": 260})
    pending = next(x for x in artist.get("/api/artist/merch/pending").json() if x["id"] == d["id"])
    assert pending["prices"]["tricou"] == 180
    artist.post(f"/api/merch/designs/{d['id']}/review", json={"approve": True})
    buyer, _ = account()
    topup(buyer, 500)
    r = buy(buyer, d["id"], product="hanorac", color="alb", size="XL")
    assert r.status_code == 200, r.text
    assert r.json()["order"]["total"] == 320
    # un model nou pleacă la artist cu prețul de acum
    d2 = to_artist(design(fan, publish=True), org)
    assert d2["prices"] == {"tricou": 120, "hanorac": 260}


def test_organizatorul_poate_arunca_un_model_inainte_de_artist():
    org, _ = account("organizer")
    fan, _ = account()
    d = design(fan, publish=True)
    r = org.post(f"/api/organizer/merch/designs/{d['id']}/reject", json={"reason": "Nu e artistul în cadru."})
    assert r.status_code == 200 and r.json()["status"] == "rejected"
    assert fan.get("/api/me/merch/designs").json()[0]["reject_reason"] == "Nu e artistul în cadru."
    assert org.post(f"/api/organizer/merch/designs/{d['id']}/send").status_code == 409


def test_stocul_scade_la_comanda_si_marimea_terminata_nu_se_mai_vinde():
    org, _ = account("organizer")
    fan, _ = account()
    d = design(fan)
    topup(fan, 1000)
    assert fan.put("/api/organizer/merch/stock", json={"items": []}).status_code == 403
    r = org.put("/api/organizer/merch/stock", json={"items": [{"product": "tricou", "color": "ocean", "size": "S", "qty": 3}]})
    assert r.status_code == 200 and r.json()["stock"]["tricou"]["ocean"]["S"] == 3
    before = fan.get("/api/wallet").json()["balance"] if fan.get("/api/wallet").status_code == 200 else None
    r = buy(fan, d["id"], color="ocean", size="S", qty=4)
    assert r.status_code == 409 and "doar 3" in r.json()["detail"]
    assert buy(fan, d["id"], color="ocean", size="S", qty=3).status_code == 200
    assert TestClient(app).get("/api/merch").json()["stock"]["tricou"]["ocean"]["S"] == 0
    r = buy(fan, d["id"], color="ocean", size="S")
    assert r.status_code == 409 and "Nu mai avem" in r.json()["detail"]
    price = fan.get("/api/me/merch/designs").json()[0]["prices"]["tricou"]   # prețul artistului, de acum
    assert before is None or fan.get("/api/wallet").json()["balance"] == before - 3 * price


def test_plata_esuata_pune_hainele_inapoi_in_stoc():
    org, _ = account("organizer")
    fan, _ = account()
    d = design(fan)
    org.put("/api/organizer/merch/stock", json={"items": [{"product": "hanorac", "color": "ocean", "size": "XS", "qty": 2}]})
    assert buy(fan, d["id"], product="hanorac", color="ocean", size="XS").status_code == 409   # portofel gol
    assert TestClient(app).get("/api/merch").json()["stock"]["hanorac"]["ocean"]["XS"] == 2


def test_verificarea_cadrelor_fara_ai_nu_marcheaza_nimic():
    c, _ = account()
    r = c.post("/api/merch/check-frames", json={"images": [IMAGE, IMAGE], "artist_slug": ARTIST})
    assert r.status_code == 200 and r.json() == {"ai": False, "artist": [None, None]}
    assert c.post("/api/merch/check-frames", json={"images": [IMAGE] * 9}).status_code == 422
    assert TestClient(app).post("/api/merch/check-frames", json={"images": [IMAGE]}).status_code == 401


def test_captura_live_nu_se_opreste_la_limita_fanilor():
    from app.core import merch
    from app.core.errors import TooManyRequests

    _, org = account("organizer")
    _, fan = account()
    body = {"image": IMAGE, "artist_slug": ARTIST}
    for _ in range(merch.MAX_DESIGNS_PER_DAY + 2):
        merch.create(org, body)   # captura live: un model pe moment, la mai multe concerte
    for _ in range(merch.MAX_DESIGNS_PER_DAY):
        merch.create(fan, body)
    with pytest.raises(TooManyRequests):
        merch.create(fan, body)


def test_contul_demo_al_lui_ian_aproba_merch_ul_lui(monkeypatch):
    from app.core import demo

    monkeypatch.setenv("DEMO_SEED", "1")
    monkeypatch.setenv("DEMO_PASSWORD", "parola-de-test-123")
    demo.seed()
    ian = TestClient(app)
    r = ian.post("/api/auth/login", json={"email": "ian@wavez.demo", "password": "parola-de-test-123"})
    assert r.status_code == 200, r.text
    me = ian.get("/api/auth/me").json()["user"]
    assert me["role"] == "artist" and me["artist_slug"] == "ian"
    org, _ = account("organizer")
    r = org.post("/api/merch/designs", json={"image": IMAGE, "artist_slug": "ian", "title": "Ian · Live 10:24", "publish": True})
    d = to_artist(r.json(), org)
    assert any(x["id"] == d["id"] for x in ian.get("/api/artist/merch/pending").json())
    assert ian.post(f"/api/merch/designs/{d['id']}/review", json={"approve": True}).json()["status"] == "public"
    # Luna (celălalt artist demo) nu vede modelele lui Ian
    luna = TestClient(app)
    luna.post("/api/auth/login", json={"email": "artist@wavez.demo", "password": "parola-de-test-123"})
    assert all(x["id"] != d["id"] for x in luna.get("/api/artist/merch/pending").json())
