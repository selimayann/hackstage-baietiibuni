"""Owner: Robert. Legătura comunității cu moderarea AI a lui Petru (`app.ai.moderation.check`).

Cât timp modulul lui Petru lipsește sau nu răspunde, folosim o verificare locală simplă (listă de cuvinte și
reguli de spam), ca un comentariu să nu treacă nemoderat. Rezultatul are forma `ModerationResult` din contract.
"""
from __future__ import annotations

import logging
import re

log = logging.getLogger(__name__)

# Lista de rezervă e mică și scrisă de noi: insulte și hărțuire frecvente în română și engleză.
_TOXIC = (
    "idiot", "prost", "proasta", "proastă", "cretin", "tâmpit", "tampit", "jeg", "dobitoc", "bou",
    "stupid", "moron", "loser", "fraier", "handicapat", "retardat",
)
_HARASS = ("te omor", "omoara-te", "omoară-te", "kill yourself", "kys", "te gasesc", "te găsesc", "știu unde stai", "stiu unde stai")
_ADULT = ("porno", "porn", "xxx", "nud", "nude", "onlyfans")
_SPAM = ("bitcoin", "crypto", "câștigă bani", "castiga bani", "promo code", "cod promo", "click aici", "free money")
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.I)
_WORD = re.compile(r"[\wăâîșşțţ-]+", re.I)

_REASONS = {
    "toxic": "Mesajul are cuvinte jignitoare. Reformulează-l fără ele și îl publicăm.",
    "harassment": "Mesajul pare o amenințare sau hărțuire. Aici nu publicăm așa ceva.",
    "adult": "Mesajul are conținut pentru adulți, care nu e permis în comunitate.",
    "spam": "Mesajul arată a reclamă sau spam (prea multe linkuri sau oferte). Scrie-l fără ele.",
}


def _local(text: str) -> dict:
    low = text.casefold()
    words = set(_WORD.findall(low))
    if any(p in low for p in _HARASS):
        cat = "harassment"
    elif any(w in words for w in _TOXIC):
        cat = "toxic"
    elif any(w in words for w in _ADULT):
        cat = "adult"
    elif any(p in low for p in _SPAM) or len(_LINK.findall(text)) > 1 or re.search(r"(.)\1{9,}", _LINK.sub(" ", text)):  # „aaaaaaaaaa”, dar nu cifrele din id-ul unui link
        cat = "spam"
    else:
        return {"allowed": True, "category": "ok", "reason": None}
    return {"allowed": False, "category": cat, "reason": _REASONS[cat]}


def check(text: str) -> dict:
    """`ModerationResult`: {allowed, category, reason}. Folosește modulul lui Petru dacă există."""
    try:
        from app.ai import moderation  # type: ignore[attr-defined]
    except ImportError:
        return _local(text)
    try:
        r = moderation.check(text)
        return {"allowed": bool(r["allowed"]), "category": r.get("category", "ok"), "reason": r.get("reason")}
    except Exception:  # moderarea AI căzută nu trebuie să lase mesajul să treacă nemoderat
        log.exception("moderarea AI a eșuat; folosesc verificarea locală")
        return _local(text)
