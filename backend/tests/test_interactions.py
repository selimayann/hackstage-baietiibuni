"""Interacțiunile artist–fani din Comunitate: întrebarea cu răspuns anonim, sondajul și concursul (Ayan, 13 dec)."""
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core import db
from app.core.store import store
from app.main import app
from tests.test_wavez import account, with_role

ARTIST = "luna-valcu"


def artist_account(slug: str = ARTIST):
    c, u = with_role("artist")
    with store.engine.begin() as conn:
        conn.execute(update(db.users).where(db.users.c.id == u["id"]).values(artist_slug=slug))
    return c, c.get("/api/auth/me").json()["user"]


def post_as(c, **body):
    r = c.post(f"/api/artists/{ARTIST}/posts", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_intrebarea_e_anonima_iar_artistul_alege_ce_arata():
    artist, _ = artist_account()
    q = post_as(artist, kind="question", title="Ce piese vreți să cânt diseară?")
    assert q["kind"] == "question" and q["question"]["answers"] == 0

    fan, _ = account(first_name="Mihai")
    for text in ("Visele", "visele, te rog!", "Cosmos"):
        out = fan.post(f"/api/posts/{q['id']}/answers", json={"body": text})
        assert out.status_code == 200, out.text
    assert out.json()["question"]["mine"] == 3
    assert fan.post(f"/api/posts/{q['id']}/answers", json={"body": "încă una"}).status_code == 409  # cel mult 3
    assert artist.post(f"/api/posts/{q['id']}/answers", json={"body": "eu"}).status_code == 400  # nu-și răspunde singur

    # fanii nu văd răspunsurile celorlalți și nici lista; artistul o vede, fără nume
    assert fan.get(f"/api/posts/{q['id']}/answers").status_code == 403
    inbox = artist.get(f"/api/posts/{q['id']}/answers").json()
    assert inbox["total"] == 3 and inbox["top"][0] == {"text": "Visele", "count": 2}
    assert all(set(a) == {"id", "body", "created_at", "shared", "reply"} for a in inbox["answers"])
    assert "Mihai" not in str(inbox)

    # artistul arată un răspuns pe postare, cu răspunsul lui: îl văd toți, tot fără nume
    chosen = next(a for a in inbox["answers"] if a["body"] == "Cosmos")
    artist.post(f"/api/posts/{q['id']}/answers/{chosen['id']}/share", json={"reply": "O cântăm la final!"})
    seen = TestClient(app).get(f"/api/posts/{q['id']}").json()["question"]
    assert seen["shared"] == [{"id": chosen["id"], "body": "Cosmos", "reply": "O cântăm la final!"}]
    assert seen["top"] is None  # doar artistul vede ce se cere cel mai mult
    assert any("ți-a ales răspunsul" in n["title"] for n in fan.get("/api/me/notifications").json())


def test_sondajul_un_vot_rezultatul_dupa_vot():
    artist, _ = artist_account()
    poll = post_as(artist, kind="poll", title="Cu ce piesă închidem?", options=["Visele", "Cosmos"])
    assert [o["votes"] for o in poll["poll"]["options"]] == [0, 0]  # artistul vede mereu rezultatul
    assert c_post_fails(artist, kind="poll", title="Una singură", options=["Visele"])
    assert c_post_fails(artist, kind="poll", title="La fel", options=["Visele", "visele"])

    fan, _ = account()
    before = fan.get(f"/api/posts/{poll['id']}").json()["poll"]
    assert before["my_vote"] is None and before["total"] is None and before["options"][0]["votes"] is None
    after = fan.post(f"/api/posts/{poll['id']}/vote", json={"option": 1}).json()["poll"]
    assert after["my_vote"] == 1 and after["total"] == 1 and after["options"][1]["votes"] == 1
    assert fan.post(f"/api/posts/{poll['id']}/vote", json={"option": 0}).status_code == 409
    assert fan.post(f"/api/posts/{poll['id']}/vote", json={"option": 3}).status_code == 400


def c_post_fails(c, **body) -> bool:
    return c.post(f"/api/artists/{ARTIST}/posts", json=body).status_code in (400, 422)


def test_concursul_e_pentru_abonati_iar_artistul_trage_la_sorti():
    artist, _ = artist_account()
    g = post_as(artist, kind="giveaway", title="Două invitații în culise", body="Trag la sorți diseară.", winners=1)
    assert g["giveaway"]["entries"] == 0 and g["giveaway"]["can_enter"] is False

    stranger, _ = account()
    assert stranger.post(f"/api/posts/{g['id']}/enter").status_code == 403  # neabonat: fără beneficii
    fan, u = account(first_name="Ioana")
    fan.post(f"/api/artists/{ARTIST}/subscribe")
    assert fan.get(f"/api/posts/{g['id']}").json()["giveaway"]["can_enter"] is True
    entered = fan.post(f"/api/posts/{g['id']}/enter").json()["giveaway"]
    assert entered["entered"] is True and entered["entries"] == 1

    assert fan.post(f"/api/posts/{g['id']}/draw").status_code == 403  # doar artistul trage la sorți
    drawn = artist.post(f"/api/posts/{g['id']}/draw").json()["giveaway"]
    assert drawn["winners"] == ["Ioana P."]
    assert fan.get(f"/api/posts/{g['id']}").json()["giveaway"]["won"] is True
    assert any("Ai câștigat" in n["title"] for n in fan.get("/api/me/notifications").json())
    assert artist.post(f"/api/posts/{g['id']}/draw").status_code == 409  # o singură tragere
    assert fan.post(f"/api/posts/{g['id']}/enter").status_code == 409  # s-a încheiat


def test_postarile_demo_au_raspunsuri_ca_sa_nu_para_goale():
    hub = TestClient(app).get(f"/api/artists/{ARTIST}/hub").json()
    q = next(p for p in hub["posts"] if p["id"] == "luna-q1")
    assert q["question"]["answers"] >= 5 and q["question"]["shared"] == []
    poll = next(p for p in TestClient(app).get("/api/artists/echo-delta/hub").json()["posts"] if p["id"] == "echo-poll1")
    assert len(poll["poll"]["options"]) == 3 and poll["poll"]["total"] is None  # fără vot nu se vede rezultatul
    g = next(p for p in TestClient(app).get("/api/artists/corali/hub").json()["posts"] if p["id"] == "corali-g1")
    assert g["giveaway"]["entries"] > 100 and g["giveaway"]["winners"] is None
