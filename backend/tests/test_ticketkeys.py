"""Biletul legat de cheia din telefon: anti-copiere și alerta la poartă (core/ticketkeys)."""
import base64
import time

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from fastapi.testclient import TestClient

from app.core import ticketkeys
from app.main import app
from tests.test_market import buy
from tests.test_wavez import account, with_role

STAFF = {"X-Staff-Key": "cheie-poarta-test", "X-Gate": "Poarta Nord"}


@pytest.fixture(autouse=True)
def staff_key(monkeypatch):
    monkeypatch.setenv("STAFF_KEY", "cheie-poarta-test")
    ticketkeys._last_alert.clear()


def b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def phone():
    """Un „telefon”: cheia privată rămâne aici, la server pleacă doar cea publică (raw, ca din WebCrypto)."""
    key = ec.generate_private_key(ec.SECP256R1())
    raw = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return key, b64(raw)


def live_qr(key, code: str, ts: int | None = None) -> str:
    ts = int(time.time()) if ts is None else ts
    der = key.sign(f"VALURI2.{code}.{ts}".encode(), ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return f"VALURI2.{code}.{ts}.{b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}"


def scan(code: str, payload: str):
    return TestClient(app).post(f"/api/tickets/{code}/checkin", json={"qr_payload": payload}, headers=STAFF)


def test_biletul_activat_intra_doar_cu_codul_viu_de_pe_telefonul_lui():
    organizer, _ = with_role("organizer")
    owner, _ = account()
    ticket = buy(owner)["tickets"][0]
    code, static_qr = ticket["code"], ticket["qr_payload"]
    key, pub = phone()

    assert TestClient(app).post(f"/api/tickets/{code}/device-key", json={"public_key": pub}).status_code == 403
    r = owner.post(f"/api/tickets/{code}/device-key", json={"public_key": pub})
    assert r.status_code == 200, r.text
    assert r.json()["device_bound"] is True

    # captura de ecran cu QR-ul vechi, fix: refuzată, iar organizatorul și proprietarul află
    r = scan(code, static_qr)
    assert r.status_code == 400 and "captură" in r.json()["detail"]
    assert any("copiat" in n["title"] for n in organizer.get("/api/me/notifications").json())
    assert any("biletul tău" in n["title"] for n in owner.get("/api/me/notifications").json())

    # codul viu, dar vechi de un minut (captură a codului viu): expirat
    assert "expirat" in scan(code, live_qr(key, code, int(time.time()) - 60)).json()["detail"]

    # alt telefon: semnătura nu se potrivește
    other, _ = phone()
    assert "proprietarului" in scan(code, live_qr(other, code)).json()["detail"]

    # telefonul proprietarului, acum: intră
    r = scan(code, live_qr(key, code))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "checked_in"


def test_biletul_neactivat_merge_ca_inainte_si_mutarea_e_limitata():
    owner, _ = account()
    ticket = buy(owner)["tickets"][0]
    assert ticket["device_bound"] is False
    assert scan(ticket["code"], ticket["qr_payload"]).status_code == 200      # fără telefon: QR-ul fix intră

    second = buy(owner)["tickets"][0]["code"]
    for _ in range(ticketkeys.MAX_REBINDS + 1):
        assert owner.post(f"/api/tickets/{second}/device-key", json={"public_key": phone()[1]}).status_code == 200
    assert owner.post(f"/api/tickets/{second}/device-key", json={"public_key": phone()[1]}).status_code == 409
    assert owner.post(f"/api/tickets/{second}/device-key", json={"public_key": "x" * 90}).status_code == 400
