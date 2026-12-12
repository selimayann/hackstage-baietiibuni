"""Owner: Petru (scris de Robert, cu acordul echipei). Vocea lui Helios, generată pe server (#206).

Browserele au voci românești puține și robotice (Chrome pe Windows: doar „Andrei”, masculin). Aici folosim
vocile neurale Microsoft prin `edge-tts`: Emil (masculină) și Alina (feminină), și la fel pentru alte limbi.
`edge-tts` folosește serviciul de citire al browserului Edge, fără cont: e neoficial și poate fi oprit oricând,
de aceea frontend-ul cade singur pe vocea browserului dacă de aici nu vine sunet.

Cum merge: POST /assistant/tts {text, voice, lang} → {url}; GET pe url trimite MP3-ul pe măsură ce e generat,
ca browserul să înceapă să vorbească după prima secundă, nu după tot textul. Textul stă în memorie 3 minute.
Textul se taie în propoziții generate în paralel (serviciul trimite o frază abia după ce a generat-o toată).
Frazele scurte care se repetă („Stai puțin, mă uit.”) rămân gata generate.
"""
from __future__ import annotations

import asyncio
import sys
import re
import secrets
import time
from collections import OrderedDict

import edge_tts

MAX_CHARS = 1500
KEEP_SECONDS = 180
RATE = "-5%"  # puțin mai rar: mai cald și mai ușor de înțeles în zgomot

# limba → (vocea masculină, vocea feminină)
VOICES: dict[str, tuple[str, str]] = {
    "ro": ("ro-RO-EmilNeural", "ro-RO-AlinaNeural"),
    "en": ("en-US-GuyNeural", "en-US-JennyNeural"),
    "de": ("de-DE-ConradNeural", "de-DE-KatjaNeural"),
    "fr": ("fr-FR-HenriNeural", "fr-FR-DeniseNeural"),
    "it": ("it-IT-DiegoNeural", "it-IT-ElsaNeural"),
    "es": ("es-ES-AlvaroNeural", "es-ES-ElviraNeural"),
    "hu": ("hu-HU-TamasNeural", "hu-HU-NoemiNeural"),
    "bg": ("bg-BG-BorislavNeural", "bg-BG-KalinaNeural"),
    "uk": ("uk-UA-OstapNeural", "uk-UA-PolinaNeural"),
    "pl": ("pl-PL-MarekNeural", "pl-PL-ZofiaNeural"),
    "tr": ("tr-TR-AhmetNeural", "tr-TR-EmelNeural"),
}

_pending: dict[str, list] = {}                            # id → [când, text, vocea, de câte ori a fost cerut]
MAX_USES = 3  # browserul poate cere sunetul de câteva ori (reîncercare, derulare); mai mult nu, ca GET-ul
              # să nu ocolească limita de cereri a POST-ului și să nu genereze voce la nesfârșit
UPSTREAM_MAX = 8  # câte propoziții se generează deodată, pe tot serverul
_upstream: asyncio.Semaphore | None = None
_ready: OrderedDict[tuple[str, str], bytes] = OrderedDict()  # (text, vocea) → MP3, pentru frazele scurte
READY_MAX = 40
READY_MAX_CHARS = 120


def voice_for(lang: str | None, gender: str | None) -> str | None:
    pair = VOICES.get((lang or "ro")[:2].lower())
    if not pair:
        return None
    return pair[1] if gender == "f" else pair[0]


def prepare(text: str, lang: str | None, gender: str | None) -> str | None:
    """Ține textul minte și întoarce id-ul pentru GET. None dacă limba n-are voce (frontend-ul folosește browserul)."""
    voice = voice_for(lang, gender)
    text = " ".join((text or "").split())[:MAX_CHARS]
    if not voice or not text:
        return None
    now = time.monotonic()
    for k in [k for k, (at, _, _) in _pending.items() if now - at > KEEP_SECONDS]:
        del _pending[k]
    key = secrets.token_urlsafe(12)
    _pending[key] = [now, text, voice, 0]
    return key


def lookup(key: str) -> tuple[str, str] | None:
    item = _pending.get(key)
    if not item or time.monotonic() - item[0] > KEEP_SECONDS:
        _pending.pop(key, None)
        return None
    item[3] += 1
    if item[3] >= MAX_USES:
        _pending.pop(key, None)
    return item[1], item[2]


def _sentences(text: str) -> list[str]:
    """Propoziții, iar cele foarte scurte lipite de următoarea: serviciul generează tot textul unei cereri
    înainte să trimită ceva, deci bucăți mici = primul sunet mai repede."""
    raw = [p.strip() for p in re.split(r"(?<=[.!?…:;])\s+", text) if p.strip()]
    # o propoziție lungă se generează aproape în timp real: o tăiem și la virgule, în bucăți de cel puțin 25 de
    # caractere, ca prima să se audă repede (restul se generează în paralel, cât vorbește)
    pieces: list[str] = []
    for p in raw:
        if len(p) <= 80:
            pieces.append(p)
            continue
        cur = ""
        for bit in re.split(r"(?<=,)\s+", p):
            cur = f"{cur} {bit}".strip()
            if len(cur) >= 25 and cur.endswith(","):
                pieces.append(cur)
                cur = ""
        if cur:
            pieces.append(cur)
    out: list[str] = []
    for p in pieces:
        if out and len(out[-1]) < 25:
            out[-1] = f"{out[-1]} {p}"
        else:
            out.append(p)
    return out


async def _synth(text: str, voice: str) -> bytes:
    cached = _ready.get((text, voice))
    if cached is not None:
        _ready.move_to_end((text, voice))
        return cached
    parts = [c["data"] async for c in edge_tts.Communicate(text, voice, rate=RATE).stream() if c["type"] == "audio" and c["data"]]
    data = b"".join(parts)
    if data and len(text) <= READY_MAX_CHARS:
        _ready[(text, voice)] = data
        while len(_ready) > READY_MAX:
            _ready.popitem(last=False)
    return data


async def stream(text: str, voice: str):
    """MP3-ul, propoziție cu propoziție: toate se generează în paralel (câte 4), iar fiecare pleacă imediat ce e
    gata și îi vine rândul. Prima propoziție se aude după ~1,5 s, oricât de lung ar fi răspunsul."""
    global _upstream
    if _upstream is None:  # creat în bucla serverului (pregătirea de la pornire rulează în altă buclă, fără el)
        _upstream = asyncio.Semaphore(UPSTREAM_MAX)
    gate = asyncio.Semaphore(4)

    async def one(part: str) -> bytes:
        async with gate, _upstream:
            return await _synth(part, voice)

    tasks = [asyncio.ensure_future(one(p)) for p in _sentences(text)]
    try:
        for t in tasks:
            data = await t
            if data:
                yield data
    finally:
        for t in tasks:
            t.cancel()


# „Stai puțin, mă uit.” se aude imediat ce Helios începe să caute: îl pregătim la pornire, pentru ambele voci.
# Pe un fir separat, ca pornirea serverului să nu aștepte; fără rețea, nu se întâmplă nimic. Nu și în teste.
WARM = ("Stai puțin, mă uit.", "Salut! Așa sună vocea mea.")


def _warm() -> None:
    async def run():
        for text in WARM:
            for male, female in (VOICES["ro"],):
                for v in (male, female):
                    try:
                        await _synth(text, v)
                    except Exception:
                        return

    asyncio.run(run())


if "pytest" not in sys.modules:
    import threading

    threading.Thread(target=_warm, name="helios-voce", daemon=True).start()
