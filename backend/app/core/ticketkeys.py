"""Biletul legat de o cheie din telefon (anti-speculă, anti-copiere). Owner: Ayan (scris de Denis, cu acordul echipei).

Cum merge:
- Cumpărătorul „activează” biletul pe telefon: browserul face o pereche de chei ECDSA P-256 pe care NU o poate
  exporta (WebCrypto, extractable=false) și trimite doar cheia publică. Serverul o leagă de bilet.
- La poartă, telefonul semnează pe loc `VALURI2.<COD>.<secunde unix>` și arată QR-ul
  `VALURI2.<COD>.<secunde>.<semnătura base64url>`. Serverul verifică semnătura cu cheia publică și că ora e proaspătă.
- O captură de ecran expiră în FRESH_SECONDS; pe alt telefon semnătura nu se potrivește. QR-ul vechi, fix
  (VALURI1), nu mai intră pentru un bilet activat.
- Fiecare tentativă (QR copiat, semnătură expirată, cheie greșită) ajunge la organizator și la proprietar, pe loc.
- Biletul se poate muta pe alt telefon de cel mult MAX_REBINDS ori; proprietarul e anunțat de fiecare dată.

Cheile stau în docstore, colecția `core.ticket_keys`, cheia = codul biletului.
"""
from __future__ import annotations

import base64
import threading
import time
from datetime import datetime, timezone

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from app.core import docstore, notifications
from app.core.errors import Conflict, Invalid

COLLECTION = "core.ticket_keys"
PREFIX = "VALURI2"
FRESH_SECONDS = 20       # cât trăiește un QR semnat (plus o marjă mică de ceas)
MAX_REBINDS = 3          # de câte ori se poate muta biletul pe alt telefon
ALERT_EVERY_SECONDS = 30 # o alertă pe bilet la cel mult atâtea secunde (fără spam la scanări repetate)

_lock = threading.Lock()
_last_alert: dict[str, float] = {}


def _b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _public_key(raw_b64: str) -> ec.EllipticCurvePublicKey:
    try:
        raw = _b64d(raw_b64)
        if len(raw) != 65 or raw[0] != 4:
            raise ValueError
        return ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw)
    except Exception:  # noqa: BLE001 — orice formă greșită e același răspuns
        raise Invalid("Cheia telefonului nu e validă (P-256, format raw, base64url).") from None


def get(code: str) -> dict | None:
    return docstore.get(COLLECTION, code.upper())


def is_bound(code: str) -> bool:
    return get(code) is not None


def bind(code: str, public_key_b64: str, owner_id: int | None) -> dict:
    """Leagă biletul de cheia publică a unui telefon. A doua oară e o mutare, cu limită și cu anunț."""
    _public_key(public_key_b64)  # validează
    code = code.upper()
    with _lock:
        cur = get(code)
        if cur and cur["public_key"] == public_key_b64:
            return cur
        rebinds = (cur or {}).get("rebinds", -1) + 1
        if cur and rebinds > MAX_REBINDS:
            raise Conflict(f"Biletul a fost mutat deja de {MAX_REBINDS} ori. Pentru încă o mutare, mergi la standul de info.")
        row = {"code": code, "public_key": public_key_b64, "bound_at": _now_iso(), "rebinds": max(0, rebinds),
               "owner_id": owner_id, "attempts": (cur or {}).get("attempts", 0)}
        docstore.put(COLLECTION, code, row)
    if cur and owner_id:
        notifications.notify(owner_id, "system", "Biletul tău a fost mutat pe alt telefon",
                             "Dacă nu ai fost tu, schimbă-ți parola și mergi la standul de info.", link="/biletele-mele")
    return row


def _alert(code: str, why: str, gate: str | None) -> None:
    """Tentativă la poartă: organizatorul și proprietarul află pe loc (o dată la ALERT_EVERY_SECONDS pe bilet)."""
    with _lock:
        row = get(code)
        if row:
            row["attempts"] = row.get("attempts", 0) + 1
            row["last_attempt"] = {"why": why, "gate": gate, "at": _now_iso()}
            docstore.put(COLLECTION, code, row)
        now = time.monotonic()
        if now - _last_alert.get(code, -1e9) < ALERT_EVERY_SECONDS:
            return
        _last_alert[code] = now
    where = f", {gate}" if gate else ""
    notifications.notify_role("organizer", "safety", f"Tentativă cu un bilet copiat{where}",
                              f"Biletul {code}: {why}. Poarta l-a refuzat.", link="/organizator")
    if row and row.get("owner_id"):
        notifications.notify(row["owner_id"], "safety", "Cineva a încercat să intre cu biletul tău",
                             f"{why.capitalize()}. Poarta l-a refuzat; biletul e tot al tău și e în siguranță.",
                             link="/biletele-mele")


def check(payload: str, gate: str | None = None) -> str:
    """Verifică QR-ul scanat la poartă. Întoarce codul biletului dacă poate intra; altfel Invalid (și alertă).

    - VALURI2 (semnat de telefon): semnătura cu cheia legată + ora proaspătă.
    - VALURI1 (fix, de la server): merge doar dacă biletul NU e activat pe un telefon.
    """
    parts = (payload or "").strip().split(".")
    if len(parts) == 3 and parts[0] == "VALURI1":
        code = parts[1].upper()
        if is_bound(code):
            _alert(code, "QR fix (captură sau copie) pentru un bilet activat pe telefon", gate)
            raise Invalid("Biletul e activat pe telefon: arată codul viu din aplicație, nu o captură.")
        return code
    if len(parts) != 4 or parts[0] != PREFIX:
        raise Invalid("Codul QR nu e valid.")
    code, ts_s, sig_s = parts[1].upper(), parts[2], parts[3]
    row = get(code)
    if not row:
        raise Invalid("Biletul nu e activat pe niciun telefon.")
    try:
        ts = int(ts_s)
        sig = _b64d(sig_s)
        if len(sig) != 64:
            raise ValueError
    except ValueError:
        raise Invalid("Codul QR nu e valid.") from None
    try:
        der = encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big"))
        _public_key(row["public_key"]).verify(der, f"{PREFIX}.{code}.{ts}".encode(), ec.ECDSA(hashes.SHA256()))
    except InvalidSignature:
        _alert(code, "semnătură care nu se potrivește cu telefonul proprietarului", gate)
        raise Invalid("Codul nu vine de pe telefonul proprietarului.") from None
    age = time.time() - ts
    if age > FRESH_SECONDS or age < -5:
        _alert(code, f"cod expirat (vechi de {int(age)} secunde), probabil o captură de ecran", gate)
        raise Invalid("Cod expirat: e o captură de ecran. Cere-i omului să deschidă biletul în aplicație.")
    return code
