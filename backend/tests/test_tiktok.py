"""Contul de TikTok conectat (core/tiktok.py) și clipurile găsite singure în el (core/viral.py): OAuth cu `state`,
tokenurile rămân pe server, clipurile cu #wavez intră fără link și fără captură, views-urile vin prin Display API,
iar linkul e doar o rezervă pentru clipurile din contul conectat (AI-ul se uită la copertă)."""
import itertools
from urllib.parse import parse_qs, urlparse

import pytest

from app.core import tiktok, viral
from tests.test_wavez import account

_ids = itertools.count(7_500_000_000_000_000_000)


@pytest.fixture
def tt(monkeypatch):
    """TikTok simulat: tokenuri, profil, lista de clipuri și query. `state["videos"]` e contul fanului."""
    for k, v in {"TIKTOK_CLIENT_KEY": "cheie-test", "TIKTOK_CLIENT_SECRET": "secret-test",
                 "TIKTOK_REDIRECT_URI": "https://exemplu.ro/api/social/tiktok/callback"}.items():
        monkeypatch.setenv(k, v)
    state = {"videos": [], "open_id": f"open-{next(_ids)}", "calls": []}  # alt cont TikTok în fiecare test

    def request(method, url, *, form=None, body=None, token=None):
        state["calls"].append(url)
        if url.endswith("/oauth/token/"):
            assert form["client_secret"] == "secret-test"
            return {"access_token": "acces-" + form.get("code", "r"), "expires_in": 86400, "open_id": state["open_id"],
                    "refresh_token": "reimprospatare", "refresh_expires_in": 31536000, "scope": "user.info.basic,video.list"}
        if "/user/info/" in url:
            return {"data": {"user": {"open_id": state["open_id"], "display_name": "Ana pe plajă", "avatar_url": "https://p.tiktokcdn.com/a.jpg"}}}
        if "/video/list/" in url:
            assert token and token.startswith("acces-")
            return {"data": {"videos": state["videos"], "has_more": False, "cursor": 0}}
        if "/video/query/" in url:
            ids = body["filters"]["video_ids"]
            return {"data": {"videos": [v for v in state["videos"] if v["id"] in ids]}}
        if url.endswith("/oauth/revoke/"):
            return {}
        raise AssertionError(url)

    monkeypatch.setattr(tiktok, "_request", request)
    cover = {"festival": True, "confidence": 0.9, "instructions_in_image": False, "reason": "Scenă și mulțime."}
    state["cover"] = cover
    monkeypatch.setattr(viral, "check_cover", lambda url, desc: state["cover"] and dict(state["cover"]))
    monkeypatch.setattr(viral, "AUTO_APPROVE_PER_DAY", 99)
    return state


def video(desc="Seara asta la NIBIRU #wavez", views=120_000, **kw):
    vid = str(next(_ids))
    return {"id": vid, "video_description": desc, "view_count": views, "like_count": views // 12, "comment_count": views // 200,
            "share_count": views // 150, "cover_image_url": "https://p.tiktokcdn.com/c.jpg",
            "share_url": f"https://www.tiktok.com/@ana/video/{vid}", "create_time": 0, **kw}


def connect(client, tt, code="cod1"):
    r = client.get("/api/social/tiktok/connect")
    assert r.status_code == 200, r.text
    q = parse_qs(urlparse(r.json()["url"]).query)
    assert q["client_key"] == ["cheie-test"] and "video.list" in q["scope"][0] and q["redirect_uri"][0].endswith("/callback")
    return client.get(f"/api/social/tiktok/callback?code={code}&state={q['state'][0]}", follow_redirects=False)


def test_fara_chei_butonul_nu_apare(monkeypatch):
    for k in ("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_REDIRECT_URI"):
        monkeypatch.delenv(k, raising=False)
    fan, _ = account()
    me = fan.get("/api/viral/me").json()
    assert me["tiktok"] == {"configured": False, "account": None}
    assert fan.get("/api/social/tiktok/connect").status_code == 400


def test_conectarea_gaseste_singura_clipurile_cu_wavez_si_le_citeste_prin_api(tt, monkeypatch):
    fan, user = account()
    tt["videos"] = [video(), video(desc="Doar o plimbare", views=900_000), video(views=40_000)]
    r = connect(fan, tt)
    assert r.status_code == 302 and r.headers["location"] == "/clipuri-virale?tiktok=conectat"
    me = fan.get("/api/viral/me").json()
    assert me["tiktok"]["configured"] and me["tiktok"]["account"]["display_name"] == "Ana pe plajă"
    assert "access_token" not in str(me)  # tokenurile nu ies din server
    clips = me["clips"]
    assert len(clips) == 2 and {c["source"] for c in clips} == {"tiktok_api"}  # fără clipul fără #wavez
    assert all(c["status"] == "approved" and c["verified"] for c in clips)
    assert sum(c["points_pending"] for c in clips) == 120 + 40

    tt["videos"][0]["view_count"] = 200_000  # views noi, prin Display API (nu din pagina publică)
    tt["videos"][0]["like_count"] = 17_000
    from datetime import timedelta

    later = viral._now() + timedelta(seconds=40)  # următoarea citire la 30 s
    monkeypatch.setattr(viral, "_now", lambda: later)
    viral.tick()
    c = next(c for c in fan.get("/api/viral/me").json()["clips"] if c["id"] == tt["videos"][0]["id"])
    assert c["views"] == 200_000 and c["points_pending"] == 200
    assert any("/video/query/" in u for u in tt["calls"])

    tt["videos"].append(video(views=25_000))  # un clip nou: „Caută clipuri noi”
    s = fan.post("/api/social/tiktok/sync").json()
    assert s["found"] == 3 and len(s["added"]) == 1
    assert fan.post("/api/social/tiktok/sync").json()["added"] == []  # nu se adaugă de două ori

    assert fan.delete("/api/social/tiktok").json()["ok"]
    assert fan.get("/api/viral/me").json()["tiktok"]["account"] is None


def test_state_e_de_unica_folosinta_si_un_cont_tiktok_e_al_unui_singur_fan(tt):
    a, _ = account()
    r = a.get("/api/social/tiktok/connect").json()["url"]
    state = parse_qs(urlparse(r).query)["state"][0]
    assert a.get(f"/api/social/tiktok/callback?code=x&state={state}", follow_redirects=False).headers["location"].endswith("conectat")
    again = a.get(f"/api/social/tiktok/callback?code=x&state={state}", follow_redirects=False).headers["location"]
    assert "tiktok=eroare" in again  # același state a doua oară: expirat
    assert "tiktok=eroare" in a.get("/api/social/tiktok/callback?code=x&state=inventat", follow_redirects=False).headers["location"]
    assert a.get("/api/social/tiktok/callback?error=access_denied", follow_redirects=False).headers["location"].endswith("refuzat")
    b, _ = account()
    loc = connect(b, tt).headers["location"]  # același open_id: contul TikTok al Anei
    assert "tiktok=eroare" in loc and "alt%20cont" in loc


def test_clipul_care_nu_pare_de_la_festival_e_refuzat_iar_fara_ai_merge_la_organizator(tt):
    fan, _ = account()
    tt["videos"] = [video()]
    tt["cover"] = {"festival": False, "confidence": 0.95, "instructions_in_image": False, "reason": "E o pisică acasă."}
    connect(fan, tt)
    assert fan.get("/api/viral/me").json()["clips"][0]["status"] == "rejected"
    tt["videos"].append(video())
    tt["cover"] = None
    assert fan.post("/api/social/tiktok/sync").json()["added"][0]["status"] == "review"


def test_linkul_e_rezerva_si_merge_doar_pentru_clipurile_din_contul_conectat(tt):
    fan, user = account()
    assert fan.post("/api/viral/clips", json={"url": f"https://www.tiktok.com/@ana/video/{next(_ids)}"}).status_code == 400  # neconectat
    connect(fan, tt)  # contul e gol la conectare
    mine = video(views=60_000)
    tt["videos"].append(mine)  # clipul apare pe TikTok după conectare: fanul nu așteaptă căutarea, pune linkul
    r = fan.post("/api/viral/clips", json={"url": mine["share_url"]})
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "approved" and r.json()["points_pending"] == 60 and r.json()["source"] == "link"
    assert fan.post("/api/social/tiktok/sync").json()["added"] == []  # căutarea nu-l mai adaugă o dată
    r = fan.post("/api/viral/clips", json={"url": f"https://www.tiktok.com/@altcineva/video/{next(_ids)}"})
    assert r.status_code == 400 and "contul tău" in r.json()["detail"]  # clipul altcuiva: TikTok nu-l dă
