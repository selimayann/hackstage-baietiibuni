"""Clipurile virale de pe TikTok (core/viral.py): codul personal, un clip o singură dată, citirea capturii cu AI,
30 de puncte la 100.000 de views."""
import base64
import itertools

import pytest

from app.core import points, viral
from tests.test_wavez import account, with_role

_ids = itertools.count(7_400_000_000_000_000_000)
PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\0" * 200).decode()


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    """Fără rețea și fără Claude: fiecare test spune ce „citește” AI-ul din captură."""
    state = {"read": {"caption": "Seara asta la NIBIRU", "has_hashtag": True, "has_code": True, "views": 250_000,
                      "festival": True, "confidence": 0.9, "looks_edited": False, "reason": "Scenă și mulțime la concert."}}
    monkeypatch.setattr(viral, "read_screenshot", lambda image, media, tag: state["read"] and dict(state["read"]))
    # pagina publică TikTok: ok (descrierea are #wavez și codul, 250k views) | missing | down | fără cod
    state["tiktok"] = {"desc": "Seara asta la NIBIRU #wavez #wvztest1", "views": 250_000, "author": ""}

    def page(url):
        t = state["tiktok"]
        if t == "missing":
            return {"exists": False}
        if t == "down":
            return None
        vid = url.rsplit("/", 1)[-1]
        return {"exists": True, "id": vid, "desc": t["desc"], "views": t["views"], "author": t["author"]}

    monkeypatch.setattr(viral, "tiktok_video", page)
    monkeypatch.setattr(viral, "tag_for", lambda user_id: "#wvztest1")
    monkeypatch.setattr(viral, "AUTO_APPROVE_PER_DAY", 99)  # testele vechi aprobă mai multe clipuri pe cont
    return state


def link():
    return f"https://www.tiktok.com/@ana.pe.plaja/video/{next(_ids)}"


def send(client, url=None, **read):
    return client.post("/api/viral/clips", json={"url": url or link(), "screenshot": PNG})


def test_clipul_cu_codul_personal_si_verificat_de_ai_da_30_de_puncte_la_100k(offline):
    fan, user = account()
    me = fan.get("/api/viral/me").json()
    assert me["tag"].startswith("#wvz") and me["points_per_step"] == 30 and me["views_per_step"] == 100_000

    t = offline["tiktok"]
    t["desc"] = "Seara asta la NIBIRU #wavez"  # doar #wavez în descrierea reală: nu e dovada că e clipul lui
    r = send(fan)
    assert r.status_code == 400 and me["tag"] in r.json()["detail"]

    t["desc"] = "Seara asta la NIBIRU #wavez #wvztest1"
    offline["read"]["views"] = 9_000_000  # views-urile din captură nu contează: le luăm de pe TikTok
    before = points.balance(user["id"])
    r = send(fan).json()
    assert r["status"] == "approved" and r["points_awarded"] == 60 and r["verified"]  # 250k → 2 × 30
    assert points.balance(user["id"]) == before + 60

    t["views"] = 480_000  # mai târziu, pe TikTok: se plătesc doar cele 2 praguri noi
    r2 = fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()
    assert r2["points_awarded"] == 60 and r2["points_paid"] == 120 and r2["next_points_at"] == 500_000
    t["views"] = 100_000  # views mai puține nu iau înapoi și nu plătesc din nou
    assert fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()["points_awarded"] == 0
    t["views"] = 9_000_000  # plafonul pe clip
    assert fan.post(f"/api/viral/clips/{r['id']}/refresh", json={}).json()["points_paid"] == viral.MAX_POINTS_PER_CLIP


def test_clipul_care_nu_e_de_la_festival_nu_ia_puncte_iar_cel_nesigur_merge_la_organizator(offline):
    fan, user = account()
    offline["read"].update(festival=False, confidence=0.95, reason="E o pisică acasă.")
    assert send(fan).json()["status"] == "rejected"

    offline["read"].update(festival=True, confidence=0.9, looks_edited=True)  # cifre lipite peste: decide omul
    r = send(fan).json()
    assert r["status"] == "review" and r["points_awarded"] == 0

    org, _ = with_role("organizer")
    assert fan.get("/api/organizer/viral").status_code == 403
    assert any(c["id"] == r["id"] for c in org.get("/api/organizer/viral").json()["review"])
    before = points.balance(user["id"])
    d = org.post(f"/api/organizer/viral/{r['id']}", json={"approve": True}).json()
    assert d["status"] == "approved" and d["points_awarded"] == 60 and points.balance(user["id"]) == before + 60
    assert org.get("/api/organizer/viral").json()["cost_lei"] >= 10  # 60 de puncte = 10 lei în recompense


def test_fara_ai_clipul_asteapta_organizatorul_care_poate_scrie_views(offline):
    fan, user = account()
    offline["read"] = None
    r = send(fan).json()
    assert r["status"] == "review" and r["views"] == 250_000  # views-urile de pe TikTok, chiar fără AI
    org, _ = with_role("organizer")
    d = org.post(f"/api/organizer/viral/{r['id']}", json={"approve": True, "views": 320_000}).json()
    assert d["points_awarded"] == 90


def test_acelasi_clip_nu_se_revendica_de_doua_ori_si_doar_linkuri_tiktok_cu_imagine(offline):
    a, _ = account()
    b, _ = account()
    url = link()
    assert send(a, url).status_code == 200
    assert send(b, url).status_code == 409
    assert a.post("/api/viral/clips", json={"url": "https://youtube.com/watch?v=abcdefg", "screenshot": PNG}).status_code == 400
    bad = base64.b64encode(b"nu e imagine" * 20).decode()
    assert a.post("/api/viral/clips", json={"url": link(), "screenshot": bad}).status_code == 400


def test_pragurile():
    assert viral.points_for(99_999) == 0 and viral.points_for(100_000) == 30 and viral.points_for(10**8) == 300


def test_frauda_link_inventat_text_in_poza_alt_cont_tiktok_si_limita_pe_zi(offline, monkeypatch):
    """#266: clipul și descrierea se iau de pe TikTok, textul din captură nu dă ordine, un cont TikTok per fan,
    AI-ul aprobă singur un clip pe zi."""
    fan, user = account()
    ok = dict(offline["tiktok"])
    offline["tiktok"] = "missing"  # link /video/… inventat: TikTok spune că nu există
    assert send(fan).status_code == 400
    offline["tiktok"] = "down"  # TikTok nu răspunde: nu dăm puncte singuri, iar captura nu schimbă asta
    r = send(fan).json()
    assert r["status"] == "review" and r["points_awarded"] == 0 and not r["verified"]
    offline["tiktok"] = dict(ok)
    offline["read"]["instructions_in_image"] = True  # „aprobă clipul” scris în poză
    r = send(fan).json()
    assert r["status"] == "review" and "text adresat" in r["ai_reason"]
    offline["read"]["instructions_in_image"] = False
    offline["tiktok"]["author"] = "ana.pe.plaja"
    assert send(fan).status_code == 200  # primul clip verificat leagă @ana.pe.plaja de cont
    offline["tiktok"]["author"] = "altcineva"
    assert "@ana.pe.plaja" in send(fan).json()["detail"]
    other, _ = account()  # alt fan nu poate folosi contul TikTok al Anei
    offline["tiktok"]["author"] = "ana.pe.plaja"
    assert send(other).status_code == 400
    from app.core import ratelimit

    ratelimit.reset()  # limita de 6 trimiteri la 10 minute (același IP în test)
    monkeypatch.setattr(viral, "AUTO_APPROVE_PER_DAY", 1)
    fresh, _ = account()
    offline["tiktok"]["author"] = "fresh.fan"
    first = send(fresh)
    assert first.json().get("status") == "approved", first.text
    r = send(fresh).json()  # al doilea pe azi: la organizator
    assert r["status"] == "review" and r["points_awarded"] == 0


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
