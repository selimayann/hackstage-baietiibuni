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


# ------------------------------------------------------------------ celelalte widgeturi


def test_quizul_arata_varianta_corecta_doar_dupa_raspuns():
    artist, _ = artist_account()
    quiz = post_as(artist, kind="quiz", title="În ce an am lansat „Visele”?", options=["2014", "2016", "2018"], answer=1)
    assert c_post_fails(artist, kind="quiz", title="Fără răspuns corect", options=["a", "b"])
    fan, _ = account()
    before = fan.get(f"/api/posts/{quiz['id']}").json()["quiz"]
    assert before["correct"] is None and before["votes"] is None
    after = fan.post(f"/api/posts/{quiz['id']}/vote", json={"option": 0}).json()["quiz"]
    assert after["my_answer"] == 0 and after["correct"] == 1 and after["right_pct"] == 0


def test_sliderul_numara_si_da_media_dupa_raspuns():
    artist, _ = artist_account()
    s = post_as(artist, kind="slider", title="Cât de pregătiți sunteți?", emoji="🔥")
    a, _ = account()
    b, _ = account()
    assert a.get(f"/api/posts/{s['id']}").json()["slider"]["average"] is None
    a.post(f"/api/posts/{s['id']}/slide", json={"value": 100})
    out = b.post(f"/api/posts/{s['id']}/slide", json={"value": 50}).json()["slider"]
    assert out["average"] == 75 and out["my_value"] == 50 and out["votes"] == 2 and out["emoji"] == "🔥"
    assert b.post(f"/api/posts/{s['id']}/slide", json={"value": 10}).status_code == 409


def test_numaratoarea_si_intalnirea_se_bifeaza_si_se_anuleaza():
    artist, _ = artist_account()
    c = post_as(artist, kind="countdown", title="Concertul începe în", starts_at="2027-07-10T21:00:00+03:00")
    m = post_as(artist, kind="meetup", title="Autografe", place_slug="help-desk", starts_at="2027-07-10T18:00:00+03:00")
    assert c_post_fails(artist, kind="meetup", title="Nicăieri", place_slug="nu-exista", starts_at="2027-07-10T18:00:00+03:00")
    assert m["meetup"]["place"] == {"slug": "help-desk", "name": "Help Desk"} and c["countdown"]["at"].startswith("2027-07-10")
    fan, _ = account()
    on = fan.post(f"/api/posts/{m['id']}/rsvp").json()["meetup"]
    assert on["mine"] is True and on["count"] == 1
    assert fan.post(f"/api/posts/{m['id']}/rsvp").json()["meetup"]["count"] == 0  # a doua apăsare anulează
    assert fan.post(f"/api/posts/{c['id']}/rsvp").json()["countdown"]["mine"] is True


def test_biletele_reactiile_si_provocarea():
    artist, _ = artist_account()
    ev = post_as(artist, kind="event", title="Ne vedem pe Promenadă", event_slug="luna-valcu-faleza-10-iul")
    assert ev["event"]["slug"] == "luna-valcu-faleza-10-iul" and ev["event"]["min_price"] > 0
    assert c_post_fails(artist, kind="event", title="Fals", event_slug="nu-exista")

    r = post_as(artist, kind="reactions", title="Cum sună?")
    fan, _ = account()
    assert fan.post(f"/api/posts/{r['id']}/react", json={"emoji": "🔥"}).json()["reactions"]["counts"]["🔥"] == 1
    swapped = fan.post(f"/api/posts/{r['id']}/react", json={"emoji": "❤️"}).json()["reactions"]
    assert swapped["mine"] == "❤️" and swapped["counts"]["🔥"] == 0 and swapped["counts"]["❤️"] == 1
    assert fan.post(f"/api/posts/{r['id']}/react", json={"emoji": "🍕"}).status_code == 400

    ch = post_as(artist, kind="challenge", title="Cântați refrenul", hashtag="#Vara Cu Irina!")
    assert ch["challenge"]["hashtag"] == "VaraCuIrina"
    assert c_post_fails(artist, kind="challenge", title="Fără hashtag", hashtag="###")
    out = fan.post(f"/api/posts/{ch['id']}/challenge", json={"url": "https://www.tiktok.com/@fan/video/123456789"})
    assert out.status_code == 200, out.text
    assert out.json()["challenge"]["entered"] is True and out.json()["challenge"]["entries"] == 1
    assert fan.post(f"/api/posts/{ch['id']}/challenge", json={"url": "https://www.tiktok.com/@fan/video/987"}).status_code == 409
    # un id de clip cu multe cifre la fel nu e „spam”: repetițiile se caută doar în text, nu în link
    other, _ = account()
    ok = other.post(f"/api/posts/{ch['id']}/challenge", json={"url": "https://www.tiktok.com/@ioana/video/7300000000000000001"})
    assert ok.status_code == 200, ok.text


def test_toate_cele_10_widgeturi_au_cate_o_postare_demo():
    kinds = set()
    for slug in ("luna-valcu", "echo-delta", "corali", "tudor-ancora"):
        for p in TestClient(app).get(f"/api/artists/{slug}/hub").json()["posts"]:
            if p["id"].split("-")[0] in ("luna", "echo", "corali", "tudor"):
                kinds.add(p["kind"])
    assert {"question", "poll", "giveaway", "quiz", "slider", "countdown", "event", "meetup", "reactions", "challenge"} <= kinds
