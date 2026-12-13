"""Owner: Ayan. Puncte după reach: linkul de TikTok al editului și vizualizările declarate de fan."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core import clip_reach, points
from app.main import app


@pytest.fixture(autouse=True)
def tiktok_offline(monkeypatch):
    """Fără rețea în teste: TikTok „nu răspunde”, deci studioul merge cu vizualizările declarate (ca înainte de #272)."""
    from app.core import viral

    monkeypatch.setattr(viral, "tiktok_video", lambda link: None)


def uid() -> str:
    return uuid.uuid4().hex[:10]


def account():
    """Un cont nou, confirmat, cu propriul client (propriul cookie de sesiune). Întoarce (client, user)."""
    c = TestClient(app)
    email = f"{uid()}@exemplu.ro"
    r = c.post("/api/auth/register", json={"email": email, "password": "parola123", "first_name": "Ana", "last_name": "Pop"})
    assert r.status_code == 200, r.text
    r = c.post("/api/auth/verify", json={"email": email, "code": r.json()["demo_code"]})
    assert r.status_code == 200, r.text
    return c, r.json()["user"]


def link() -> str:
    """Un link de clip nou la fiecare apel (id-ul clipului e din cifre)."""
    return f"https://www.tiktok.com/@ana.pop/video/{uuid.uuid4().int % 10**19:019d}"


def send(c, url, views, **extra):
    return c.post("/api/clips/reach", json={"url": url, "views": views, **extra})


def balance(c) -> int:
    return c.get("/api/me/points").json()["balance"]


# ------------------------------------------------ treptele


@pytest.mark.parametrize("views, expected", [
    (0, 10), (99, 10), (100, 25), (999, 25), (1_000, 60), (9_999, 60), (10_000, 150), (99_999, 150),
    (100_000, 400), (5_000_000, 400),
])
def test_punctele_tin_de_treapta_de_vizualizari(views, expected):
    c, _ = account()
    r = send(c, link(), views)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["awarded_now"] == expected == body["submission"]["points"]
    assert balance(c) == expected == body["balance"]


def test_raspunsul_spune_ca_reach_ul_nu_e_verificat():
    c, _ = account()
    body = send(c, link(), 250, label="INNA · Scena Plajei").json()
    assert body["verified"] is False and body["submission"]["verified"] is False
    assert body["submission"]["label"] == "INNA · Scena Plajei"
    assert body["submission"]["next_tier"] == {"min_views": 1_000, "points": 60}
    mine = c.get("/api/me/clips/reach").json()
    assert mine["verified"] is False
    assert [t["points"] for t in mine["tiers"]] == [10, 25, 60, 150, 400]
    assert mine["tiers"][0] == {"min_views": 0, "max_views": 99, "points": 10}
    assert mine["tiers"][-1]["max_views"] is None
    assert mine["total_points"] == 25 and mine["links_today"] == 1 and mine["max_links_per_day"] == 3
    assert mine["items"][0]["url"].startswith("https://www.tiktok.com/@ana.pop/video/")


def test_punctele_apar_in_istoric_cu_motivul_clip():
    c, _ = account()
    send(c, link(), 1_500)
    entry = c.get("/api/me/points").json()["history"][0]
    assert entry["reason"] == "clip" and entry["amount"] == 60
    assert "declarat" in entry["description"]


# ------------------------------------------------ actualizarea vizualizărilor


def test_la_actualizare_se_da_doar_diferenta():
    c, _ = account()
    url = link()
    assert send(c, url, 50).json()["awarded_now"] == 10
    assert send(c, url, 80).json()["awarded_now"] == 0          # aceeași treaptă
    assert send(c, url, 1_200).json()["awarded_now"] == 50       # 60 - 10
    r = send(c, url, 150_000).json()
    assert r["awarded_now"] == 340 and r["submission"]["points"] == 400 and r["submission"]["next_tier"] is None
    assert balance(c) == 400
    mine = c.get("/api/me/clips/reach").json()
    assert len(mine["items"]) == 1 and mine["items"][0]["views"] == 150_000 and mine["links_today"] == 1


def test_daca_numarul_scade_punctele_raman():
    c, _ = account()
    url = link()
    send(c, url, 12_000)
    r = send(c, url, 40).json()
    assert r["awarded_now"] == 0 and r["submission"]["points"] == 150 and r["submission"]["views"] == 40
    assert send(c, url, 12_000).json()["awarded_now"] == 0       # urcă la loc: treapta era deja plătită
    assert balance(c) == 150


def test_aceeasi_treapta_nu_se_plateste_de_doua_ori_nici_daca_documentul_s_a_pierdut():
    """Cheia din registrul de puncte e unică pe (link, treaptă): plasa de siguranță din baza de date."""
    from app.core import docstore

    c, user = account()
    url = link()
    send(c, url, 500)
    key = clip_reach._key(clip_reach.clean_link(url)[1])
    docstore.delete(clip_reach.COLLECTION, key)
    r = send(c, url, 500).json()
    assert r["awarded_now"] == 0 and balance(c) == 25
    assert points.balance(user["id"]) == 25


# ------------------------------------------------ linkul


@pytest.mark.parametrize("url", [
    "https://www.tiktok.com/@ana/video/7391234567890123456",
    "https://tiktok.com/@ana/video/7391234567890123456?is_from_webapp=1&sender_device=pc",
    "https://m.tiktok.com/@ana/video/7391234567890123456/",
    "http://www.tiktok.com/@alt.nume/video/7391234567890123456",
    "www.tiktok.com/@ana/video/7391234567890123456",
])
def test_acelasi_clip_scris_altfel_e_un_singur_link(url):
    assert clip_reach.clean_link(url) == clean_reference(url)


def clean_reference(url):
    name = "alt.nume" if "alt.nume" in url else "ana"
    return f"https://www.tiktok.com/@{name}/video/7391234567890123456", "video:7391234567890123456"


@pytest.mark.parametrize("url", ["https://vm.tiktok.com/ZGeAbCdEf/", "https://vt.tiktok.com/ZSabc123/", "https://www.tiktok.com/t/ZTabc1234/"])
def test_linkurile_scurte_sunt_primite(url):
    c, _ = account()
    r = send(c, url.replace("Z", f"Z{uid()[:6]}", 1), 10)
    assert r.status_code == 200, r.text


@pytest.mark.parametrize("url", [
    "https://www.youtube.com/watch?v=abc",
    "https://tiktok.com.exemplu.ro/@ana/video/7391234567890123456",
    "https://exemplu.ro/tiktok.com/@ana/video/7391234567890123456",
    "https://nottiktok.com/@ana/video/7391234567890123456",
    "https://www.tiktok.com/@ana",                       # profil, nu clip
    "https://www.tiktok.com/",
    "https://vm.tiktok.com/",
    "https://user:parola@www.tiktok.com/@ana/video/7391234567890123456",
    "javascript:alert(1)",
    "ftp://www.tiktok.com/@ana/video/7391234567890123456",
    "https://www.tiktok.com/@ana/video/7391234567890123456 <script>",
])
def test_linkurile_care_nu_duc_la_un_clip_tiktok_sunt_refuzate(url):
    c, _ = account()
    r = send(c, url, 500)
    assert r.status_code == 400, r.text
    assert "TikTok" in r.json()["detail"] or "Link" in r.json()["detail"]
    assert balance(c) == 0


def test_un_link_apartine_unui_singur_cont():
    a, _ = account()
    b, _ = account()
    url = link()
    assert send(a, url, 300).status_code == 200
    # același clip, scris altfel (alt nume în link, parametri de urmărire)
    other = url.replace("@ana.pop", "@altcineva") + "?share=1"
    r = send(b, other, 300_000)
    assert r.status_code == 409 and "alt cont" in r.json()["detail"]
    assert balance(b) == 0
    assert c_items(b) == []


def c_items(c):
    return c.get("/api/me/clips/reach").json()["items"]


# ------------------------------------------------ limite


def test_cel_mult_trei_linkuri_noi_pe_zi_dar_actualizarile_merg():
    c, _ = account()
    urls = [link() for _ in range(3)]
    for u in urls:
        assert send(c, u, 10).status_code == 200
    r = send(c, link(), 10)
    assert r.status_code == 429 and "3 clipuri" in r.json()["detail"]
    assert send(c, urls[0], 2_000).json()["awarded_now"] == 50   # actualizarea nu e un link nou
    assert balance(c) == 10 * 3 + 50
    assert len(c_items(c)) == 3


def test_a_doua_zi_limita_se_reia(monkeypatch):
    c, _ = account()
    for _ in range(3):
        assert send(c, link(), 10).status_code == 200
    tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
    monkeypatch.setattr(clip_reach, "_now", lambda: tomorrow)
    assert send(c, link(), 10).status_code == 200
    assert c.get("/api/me/clips/reach").json()["links_today"] == 1


@pytest.mark.parametrize("views, status", [(-1, 400), (clip_reach.MAX_VIEWS + 1, 400), ("multe", 422), (None, 422)])
def test_vizualizarile_au_limite(views, status):
    c, _ = account()
    r = send(c, link(), views)
    assert r.status_code == status, r.text
    assert balance(c) == 0 and c_items(c) == []


def test_plafonul_de_vizualizari_e_primit():
    c, _ = account()
    assert send(c, link(), clip_reach.MAX_VIEWS).json()["awarded_now"] == 400


def test_fara_cont_nu_merge():
    c = TestClient(app)
    assert send(c, link(), 10).status_code == 401
    assert c.get("/api/me/clips/reach").status_code == 401


def test_fiecare_isi_vede_doar_clipurile_lui():
    a, _ = account()
    b, _ = account()
    send(a, link(), 10)
    assert len(c_items(a)) == 1 and c_items(b) == []
