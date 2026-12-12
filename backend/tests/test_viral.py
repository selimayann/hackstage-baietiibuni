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
    return state


def link():
    return f"https://www.tiktok.com/@ana.pe.plaja/video/{next(_ids)}"


def send(client, url=None, **read):
    return client.post("/api/viral/clips", json={"url": url or link(), "screenshot": PNG})


def test_clipul_cu_codul_personal_si_verificat_de_ai_da_30_de_puncte_la_100k(offline):
    fan, user = account()
    me = fan.get("/api/viral/me").json()
    assert me["tag"].startswith("#wvz") and me["points_per_step"] == 30 and me["views_per_step"] == 100_000

    offline["read"]["has_code"] = False  # doar #wavez: nu e dovada că e clipul lui
    r = send(fan)
    assert r.status_code == 400 and me["tag"] in r.json()["detail"]

    offline["read"]["has_code"] = True
    before = points.balance(user["id"])
    r = send(fan).json()
    assert r["status"] == "approved" and r["points_awarded"] == 60  # 250k → 2 × 30
    assert points.balance(user["id"]) == before + 60

    offline["read"]["views"] = 480_000  # captură nouă: se plătesc doar cele 2 praguri noi
    r2 = fan.post(f"/api/viral/clips/{r['id']}/refresh", json={"screenshot": PNG}).json()
    assert r2["points_awarded"] == 60 and r2["points_paid"] == 120 and r2["next_points_at"] == 500_000
    offline["read"]["views"] = 100_000  # views mai puține nu iau înapoi și nu plătesc din nou
    assert fan.post(f"/api/viral/clips/{r['id']}/refresh", json={"screenshot": PNG}).json()["points_awarded"] == 0
    offline["read"]["views"] = 9_000_000  # plafonul pe clip
    assert fan.post(f"/api/viral/clips/{r['id']}/refresh", json={"screenshot": PNG}).json()["points_paid"] == viral.MAX_POINTS_PER_CLIP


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
    assert r["status"] == "review" and r["views"] is None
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
