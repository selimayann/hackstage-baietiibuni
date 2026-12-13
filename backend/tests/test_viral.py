"""Clipurile virale de pe TikTok (core/viral.py): clipurile din contul TikTok conectat (fără cod și fără captură),
linkul ca rezervă trecut prin API, verificarea AI a copertei, 100 de puncte la 100.000 de views de la 20.000 în sus,
punctele în așteptare 72 de ore, semnalele de views cumpărate."""
import itertools
from datetime import datetime, timedelta, timezone

import pytest

from app.core import points, tiktok, viral
from tests.test_wavez import account, with_role

_ids = itertools.count(7_400_000_000_000_000_000)


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    """Fără rețea și fără Claude. TikTok e pornit pe server, iar fiecare fan are contul conectat.
    `state["tiktok"]`: clipul așa cum îl dă TikTok (dict | "missing" | "down"); `state["cover"]`: ce spune AI-ul
    despre copertă (None = fără AI); `state["enabled"]` / `state["connected"]`: TikTok pe server / contul fanului."""
    state = {"cover": {"festival": True, "confidence": 0.9, "instructions_in_image": False, "reason": "Scenă și mulțime la concert."},
             "tiktok": {"desc": "Seara asta la NIBIRU #wavez", "views": 250_000, "author": ""},
             "enabled": True, "connected": True}

    def clip(vid):
        t = state["tiktok"]
        if t == "missing":
            return {"exists": False}
        if t == "down":
            return None
        return {"exists": True, "id": vid, "desc": t["desc"], "views": t["views"], "author": t["author"],
                "cover": "https://p.tiktokcdn.com/c.jpg", **{k: t[k] for k in ("likes", "comments", "shares") if k in t}}

    monkeypatch.setattr(viral, "tiktok_video", lambda url: clip(url.rsplit("/", 1)[-1]))
    monkeypatch.setattr(tiktok, "enabled", lambda: state["enabled"])
    monkeypatch.setattr(tiktok, "account", lambda uid: {"user_id": uid, "username": None} if state["connected"] else None)
    monkeypatch.setattr(tiktok, "query_video", lambda uid, vid: clip(vid))
    monkeypatch.setattr(viral, "check_cover", lambda url, desc: state["cover"] and dict(state["cover"]))
    monkeypatch.setattr(viral, "AUTO_APPROVE_PER_DAY", 99)  # testele aprobă mai multe clipuri pe cont
    return state


@pytest.fixture
def clock(monkeypatch):
    """Ceasul modulului: `clock["now"] += timedelta(...)` mută timpul înainte."""
    state = {"now": datetime(2027, 7, 17, 20, 0, tzinfo=timezone.utc)}
    monkeypatch.setattr(viral, "_now", lambda: state["now"])
    return state


def later(clock, **delta):
    clock["now"] += timedelta(**delta)


def link():
    return f"https://www.tiktok.com/@ana.pe.plaja/video/{next(_ids)}"


def send(client, url=None):
    return client.post("/api/viral/clips", json={"url": url or link()})


def test_clipul_da_puncte_in_asteptare_care_intra_in_sold_dupa_72_de_ore(offline, clock):
    fan, user = account()
    me = fan.get("/api/viral/me").json()
    assert "tag" not in me and me["hashtag"] == "#wavez"  # fără cod personal
    assert me["points_per_step"] == 100 and me["views_per_step"] == 100_000
    assert me["min_views"] == 20_000 and me["hold_hours"] == 72 and not me["demo_available"]

    t = offline["tiktok"]
    t["desc"] = "Seara asta la NIBIRU"  # fără #wavez
    r = send(fan)
    assert r.status_code == 400 and "#wavez" in r.json()["detail"]

    t["desc"] = "Seara asta la NIBIRU #wavez"
    before = points.balance(user["id"])
    r = send(fan).json()
    assert r["status"] == "approved" and r["points_awarded"] == 250 and r["verified"]  # 250k → 250, în așteptare
    assert r["points_pending"] == 250 and r["points_released"] == 0 and r["next_release_at"]
    assert points.balance(user["id"]) == before  # încă nimic în sold

    t["views"] = 380_000
    later(clock, hours=2)
    r2 = fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()
    assert r2["points_awarded"] == 130 and r2["points_pending"] == 380 and len(r2["history"]) == 2

    t["views"] = 300_000  # TikTok a șters views false: se taie din așteptare
    later(clock, hours=1)
    r3 = fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()
    assert r3["points_awarded"] == 0 and r3["points_pending"] == 300

    later(clock, hours=70)  # prima tranșă (250) are 73 de ore, a doua (50 rămase din 130) are 71
    m = fan.get("/api/viral/me").json()["clips"][0]
    assert m["points_released"] == 250 and m["points_pending"] == 50 and points.balance(user["id"]) == before + 250
    later(clock, hours=2)
    viral.tick()  # citirea periodică mută și ea punctele în sold
    assert points.balance(user["id"]) == before + 300

    t["views"] = 100_000  # ce e în sold nu se ia înapoi
    later(clock, minutes=1)
    r4 = fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()
    assert r4["points_released"] == 300 and r4["points_pending"] == 0
    t["views"] = 9_000_000  # plafonul pe clip
    assert fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()["points_paid"] == viral.MAX_POINTS_PER_CLIP


def test_clipul_care_nu_e_de_la_festival_nu_ia_puncte_iar_cel_nesigur_merge_la_organizator(offline, clock):
    fan, user = account()
    offline["cover"].update(festival=False, confidence=0.95, reason="E o pisică acasă.")
    assert send(fan).json()["status"] == "rejected"

    offline["cover"].update(festival=True, confidence=0.9, instructions_in_image=True)  # „aprobă” scris pe copertă
    r = send(fan).json()
    assert r["status"] == "review" and r["points_awarded"] == 0 and "text adresat" in r["ai_reason"]

    org, _ = with_role("organizer")
    assert fan.get("/api/organizer/viral").status_code == 403
    assert any(c["id"] == r["id"] for c in org.get("/api/organizer/viral").json()["review"])
    before = points.balance(user["id"])
    d = org.post(f"/api/organizer/viral/{r['id']}", json={"approve": True}).json()
    assert d["status"] == "approved" and d["points_awarded"] == 250 and points.balance(user["id"]) == before
    later(clock, hours=73)
    viral.tick()
    assert points.balance(user["id"]) == before + 250
    assert org.get("/api/organizer/viral").json()["cost_lei"] >= 20  # 250 de puncte, la 12,5 puncte = 1 leu


def test_fara_ai_clipul_asteapta_organizatorul_care_poate_scrie_views(offline):
    fan, user = account()
    offline["cover"] = None
    r = send(fan).json()
    assert r["status"] == "review" and r["views"] == 250_000  # views-urile de pe TikTok, chiar fără AI
    org, _ = with_role("organizer")
    d = org.post(f"/api/organizer/viral/{r['id']}", json={"approve": True, "views": 320_000}).json()
    assert d["points_awarded"] == 320


def test_acelasi_clip_nu_se_revendica_de_doua_ori_si_doar_linkuri_tiktok(offline):
    a, _ = account()
    b, _ = account()
    url = link()
    assert send(a, url).status_code == 200
    assert send(b, url).status_code == 409
    assert send(a, "https://youtube.com/watch?v=abcdefg").status_code == 400


def test_pragurile():
    assert viral.points_for(19_999) == 0 and viral.points_for(20_000) == 20 and viral.points_for(100_000) == 100
    assert viral.points_for(10**8) == viral.MAX_POINTS_PER_CLIP


def test_linkul_trece_prin_contul_conectat(offline, monkeypatch):
    """#266: clipul vine prin API din contul conectat, deci clipul altcuiva nu se poate revendica; un clip aprobat
    automat pe zi."""
    fan, user = account()
    offline["connected"] = False
    r = send(fan)
    assert r.status_code == 400 and "Conectează" in r.json()["detail"]
    offline["connected"] = True
    offline["tiktok"] = "missing"  # clipul nu e în contul fanului (al altcuiva sau inventat): TikTok nu-l dă
    r = send(fan)
    assert r.status_code == 400 and "contul tău" in r.json()["detail"]
    offline["tiktok"] = "down"  # TikTok nu răspunde: nu dăm puncte singuri
    assert "nu răspunde" in send(fan).json()["detail"]
    offline["tiktok"] = {"desc": "Seara asta #wavez", "views": 50_000, "author": ""}
    from app.core import ratelimit

    ratelimit.reset()  # limita de 6 trimiteri la 10 minute (același IP în test)
    monkeypatch.setattr(viral, "AUTO_APPROVE_PER_DAY", 1)
    fresh, _ = account()
    first = send(fresh)
    assert first.json().get("status") == "approved", first.text
    r = send(fresh).json()  # al doilea pe azi: la organizator
    assert r["status"] == "review" and r["points_awarded"] == 0


def test_fara_tiktok_pe_server_linkul_merge_dar_confirma_organizatorul(offline):
    """Fără cheile TikTok: pagina publică, contul TikTok legat la primul clip, iar organizatorul confirmă fiecare clip."""
    offline.update(enabled=False, connected=False)
    fan, user = account()
    offline["tiktok"]["author"] = "ana.pe.plaja"
    r = send(fan).json()
    assert r["status"] == "review" and "organizator" in r["ai_reason"] and r["points_pending"] == 0
    offline["tiktok"]["author"] = "altcineva"
    assert "@ana.pe.plaja" in send(fan).json()["detail"]
    other, _ = account()  # alt fan nu poate folosi contul TikTok al Anei
    offline["tiktok"]["author"] = "ana.pe.plaja"
    assert send(other).status_code == 400
    offline["tiktok"] = "missing"
    assert send(fan).status_code == 400


def test_acelasi_clip_ia_puncte_o_singura_data_in_cele_doua_sisteme(offline):
    """#272: Studioul de clipuri ia vizualizările de pe TikTok și nu plătește un clip deja plătit în Clipuri virale (și invers)."""
    from app.core import clip_reach

    fan, user = account()
    url = link()
    r = fan.post("/api/clips/reach", json={"url": url, "views": 9_000_000})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["verified"] and body["submission"]["views"] == 250_000  # de pe TikTok, nu cât a scris fanul
    assert send(fan, url).status_code == 409  # deja plătit în studio
    url2 = link()
    assert send(fan, url2).status_code == 200  # întâi în Clipuri virale
    r = fan.post("/api/clips/reach", json={"url": url2, "views": 1000})
    assert r.status_code == 409 and "Clipuri virale" in r.json()["detail"]
    offline["tiktok"] = "missing"  # link inventat: nici studioul nu-l mai primește
    assert fan.post("/api/clips/reach", json={"url": link(), "views": 1000}).status_code == 400
    assert clip_reach.MAX_VIEWS


def test_putine_reactii_fata_de_views_trimit_clipul_la_organizator(offline, clock):
    """Views cumpărate: 200k views și 300 de reacții. Punctele nu mai cresc până decide organizatorul."""
    fan, user = account()
    offline["tiktok"].update(views=60_000, likes=4_000, comments=300, shares=500)
    r = send(fan).json()
    assert r["status"] == "approved" and r["points_pending"] == 60 and r["engagement"] > 0.05
    offline["tiktok"].update(views=1_000_000, likes=4_100, comments=300, shares=500)  # +940k views, +100 like-uri
    later(clock, hours=2)
    r2 = fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()
    assert r2["status"] == "review" and r2["points_pending"] == 60 and r2["points_awarded"] == 0
    assert "engagement" in {f["kind"] for f in r2["flags"]}  # și saltul: +940k în 2 ore
    later(clock, hours=80)  # cât stă la organizator, nici ce era în așteptare nu intră în sold
    viral.tick()
    assert points.balance(user["id"]) == 0
    org, _ = with_role("organizer")
    q = org.get("/api/organizer/viral").json()
    assert q["flagged"] >= 1 and any(c["id"] == r["id"] for c in q["review"])
    d = org.post(f"/api/organizer/viral/{r['id']}", json={"approve": False}).json()
    assert d["status"] == "rejected" and d["points_pending"] == 0 and "cumpărate" in d["ai_reason"]


def test_saltul_brusc_fara_reactii_e_prins_de_citirea_la_30_de_secunde(offline, clock):
    fan, user = account()
    offline["tiktok"].update(views=30_000, likes=2_400, comments=200, shares=300)
    r = send(fan).json()
    assert r["status"] == "approved"
    later(clock, seconds=30)
    offline["tiktok"].update(views=34_000, likes=2_700, comments=220, shares=330)
    viral.tick()
    c = fan.get("/api/viral/me").json()["clips"][0]
    assert c["status"] == "approved" and c["views"] == 34_000 and len(c["history"]) == 2
    later(clock, seconds=30)
    offline["tiktok"].update(views=110_000, likes=2_800, comments=220, shares=330)  # +76k în 30 s, +100 reacții
    viral.tick()
    c = fan.get("/api/viral/me").json()["clips"][0]
    assert c["status"] == "review" and any(f["kind"] == "jump" for f in c["flags"])
    org, _ = with_role("organizer")
    d = org.post(f"/api/organizer/viral/{r['id']}", json={"approve": True}).json()  # organizatorul hotărăște că e ok
    assert d["status"] == "approved" and d["points_pending"] == 110 and not any(f["open"] for f in d["flags"])


def test_plafonul_pe_saptamana(offline, clock):
    fan, user = account()
    offline["tiktok"]["views"] = 900_000
    got = [send(fan).json()["points_awarded"] for _ in range(3)]
    assert got == [500, 500, 0]
    assert any(c["week_capped"] for c in fan.get("/api/viral/me").json()["clips"])


def test_clipurile_demo_cresc_singure_doar_pe_conturile_demo(offline, clock, monkeypatch):
    fan, user = account()
    assert fan.post("/api/viral/demo", json={"kind": "organic"}).status_code == 403
    monkeypatch.setattr(viral, "can_demo", lambda u: True)
    assert fan.get("/api/viral/me").json()["demo_available"]
    r = fan.post("/api/viral/demo", json={"kind": "organic"}).json()
    assert r["demo"] == "organic" and r["views"] == 0 and r["hold_seconds"] == 180
    b = fan.post("/api/viral/demo", json={"kind": "bought"}).json()
    for _ in range(8):  # 4 minute de citiri la 30 s
        later(clock, seconds=30)
        viral.tick()
    clips = {c["demo"]: c for c in fan.get("/api/viral/me").json()["clips"]}
    o, bo = clips["organic"], clips["bought"]
    assert o["status"] == "approved" and o["views"] > 150_000 and o["points_released"] > 0 and not o["flags"]
    assert bo["status"] == "review" and bo["views"] > 190_000 and bo["points_paid"] == 0
    assert {f["kind"] for f in bo["flags"]} == {"engagement", "jump"}
    assert points.balance(user["id"]) == o["points_released"]
    again = fan.post("/api/viral/demo", json={"kind": "organic"}).json()  # pornit din nou: de la zero
    assert again["views"] == 0 and again["points_paid"] == 0
    assert len(fan.get("/api/viral/me").json()["clips"]) == 2
