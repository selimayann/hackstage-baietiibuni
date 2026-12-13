"""Owner: Petru (scris de Robert, cu acordul echipei). Vocea lui Helios, generată pe server (#206).

Browserele au voci românești puține și robotice (Chrome pe Windows: doar „Andrei”, masculin). Aici folosim
vocile neurale Microsoft prin `edge-tts`. `edge-tts` folosește serviciul de citire al browserului Edge, fără cont:
e neoficial și poate fi oprit oricând, de aceea frontend-ul cade singur pe vocea browserului dacă de aici nu vine sunet.

Trei voci, alese de om (`voice` din cerere):
- `m`: vocea lui Helios, în felul lui Jarvis: bărbătească, gravă, calmă. E vocea „multilingvă” William, care vorbește
  și românește, cu tonul puțin coborât și ritmul puțin mai rar (`PROSODY`). Dintre vocile bărbătești care vorbesc
  românește, are timbrul cel mai grav (~105 Hz după coborâre; Brian, cea de dinainte, ~133 Hz);
- `f`: vocea multilingvă Emma;
- `c`: vocea românească de dinainte (Emil), pentru cine o preferă.
`m` și `f` sunt implicite pentru română și engleză.
Dacă vocea nouă nu răspunde la timp sau dispare din serviciu, aceeași frază se generează cu vocea clasică.

Cum merge: POST /assistant/tts {text, voice, lang} → {url}; GET pe url trimite MP3-ul pe măsură ce e generat,
ca browserul să înceapă să vorbească după prima secundă, nu după tot textul. Textul stă în memorie 3 minute.
Textul se taie în propoziții generate în paralel (serviciul trimite o frază abia după ce a generat-o toată).
Doar prima bucată e ținută scurtă, ca să se audă repede; restul rămân propoziții întregi, ca intonația să curgă
(tăiate la fiecare virgulă, sunau sacadat). Frazele scurte care se repetă („O clipă.”) rămân gata generate.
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
RATE = "+0%"  # ritmul firesc al vocii: încetinită, suna a text citit

# vocile noi, multilingve (masculină, feminină), și limbile la care le folosim
NATURAL = ("en-AU-WilliamMultilingualNeural", "en-US-EmmaMultilingualNeural")
NATURAL_LANGS = {"ro", "en"}
NATURAL_TIMEOUT_S = 6  # vocea nouă n-a dat nimic în atâta timp: fraza se generează cu vocea clasică

# vocea → (ritm, ton): vocea bărbătească a lui Helios e puțin mai gravă și mai așezată decât e de la sine;
# și vocea de rezervă (Emil), ca să nu se schimbe mult dacă intră ea. Mai jos de atât, tonul începe să sune prelucrat.
PROSODY: dict[str, tuple[str, str]] = {
    "en-AU-WilliamMultilingualNeural": ("-5%", "-6Hz"),
    "ro-RO-EmilNeural": ("-4%", "-8Hz"),
}

# limba → (vocea masculină, vocea feminină): vocile clasice, câte una pe limbă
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

_pending: dict[str, list] = {}               # id → [când, text, vocea, de câte ori a fost cerut, vocea de rezervă]
MAX_USES = 3  # browserul poate cere sunetul de câteva ori (reîncercare, derulare); mai mult nu, ca GET-ul
              # să nu ocolească limita de cereri a POST-ului și să nu genereze voce la nesfârșit
UPSTREAM_MAX = 8  # câte propoziții se generează deodată, pe tot serverul
_upstream: asyncio.Semaphore | None = None
_ready: OrderedDict[tuple[str, str], bytes] = OrderedDict()  # (text, vocea) → MP3, pentru frazele scurte
READY_MAX = 90
READY_MAX_CHARS = 120


def voice_for(lang: str | None, kind: str | None) -> tuple[str, str | None] | None:
    """(vocea, vocea de rezervă) pentru limbă și alegerea omului: `m`, `f` (naturale) sau `c` (clasică)."""
    code = (lang or "ro")[:2].lower()
    pair = VOICES.get(code)
    if not pair:
        return None
    classic = pair[1] if kind == "f" else pair[0]
    if kind == "c" or code not in NATURAL_LANGS:
        return classic, None
    return (NATURAL[1] if kind == "f" else NATURAL[0]), classic


def prepare(text: str, lang: str | None, kind: str | None) -> str | None:
    """Ține textul minte și întoarce id-ul pentru GET. None dacă limba n-are voce (frontend-ul folosește browserul)."""
    picked = voice_for(lang, kind)
    text = " ".join((text or "").split())[:MAX_CHARS]
    if not picked or not text:
        return None
    voice, fallback = picked
    now = time.monotonic()
    for k in [k for k, item in _pending.items() if now - item[0] > KEEP_SECONDS]:
        del _pending[k]
    key = secrets.token_urlsafe(12)
    _pending[key] = [now, text, voice, 0, fallback]
    return key


def lookup(key: str) -> tuple[str, str, str | None] | None:
    item = _pending.get(key)
    if not item or time.monotonic() - item[0] > KEEP_SECONDS:
        _pending.pop(key, None)
        return None
    item[3] += 1
    if item[3] >= MAX_USES:
        _pending.pop(key, None)
    return item[1], item[2], item[4]


FIRST_MAX = 60    # prima bucată, cel mult atât: serviciul o dă în ~1 s, deci Helios începe repede să vorbească
PIECE_MAX = 180   # celelalte: propoziții întregi; doar cele foarte lungi se taie, la virgulă


def _split_long(p: str, limit: int) -> list[str]:
    """O propoziție mai lungă decât `limit`, tăiată la virgule în cât mai puține bucăți."""
    out: list[str] = []
    cur = ""
    for bit in re.split(r"(?<=,)\s+", p):
        if cur and len(cur) + 1 + len(bit) > limit:
            out.append(cur)
            cur = bit
        else:
            cur = f"{cur} {bit}".strip()
    if cur:
        out.append(cur)
    return out


def _sentences(text: str) -> list[str]:
    """Bucățile care se generează separat (în paralel). Serviciul generează toată bucata înainte să trimită ceva,
    deci prima e scurtă (dacă propoziția de început e lungă, se taie la prima virgulă de după 20 de caractere), iar
    restul rămân propoziții întregi: o propoziție generată dintr-o bucată are intonația unui om care vorbește."""
    raw = [p.strip() for p in re.split(r"(?<=[.!?…:;])\s+", text) if p.strip()]
    pieces: list[str] = []
    for p in raw:
        if not pieces and len(p) > FIRST_MAX:
            m = re.search(r",\s+", p[20:])
            if m and 20 + m.start() < FIRST_MAX + 30:
                pieces.append(p[: 20 + m.start() + 1])
                p = p[20 + m.end():]
        pieces.extend(_split_long(p, PIECE_MAX))
    out: list[str] = []
    for p in pieces:
        # o bucată foarte scurtă din mijloc („Da.”) nu merită o cerere a ei: se lipește de cea dinainte
        if len(out) > 1 and len(p) < 25 and len(out[-1]) + len(p) < PIECE_MAX:
            out[-1] = f"{out[-1]} {p}"
        else:
            out.append(p)
    return out


async def _generate(text: str, voice: str) -> bytes:
    rate, pitch = PROSODY.get(voice, (RATE, "+0Hz"))
    talk = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    parts = [c["data"] async for c in talk.stream() if c["type"] == "audio" and c["data"]]
    return b"".join(parts)


async def _synth(text: str, voice: str, fallback: str | None = None) -> bytes:
    cached = _ready.get((text, voice))
    if cached is not None:
        _ready.move_to_end((text, voice))
        return cached
    if fallback:
        # vocea nouă e uneori lentă sau lipsește: decât liniște, aceeași frază cu vocea clasică
        try:
            data = await asyncio.wait_for(_generate(text, voice), NATURAL_TIMEOUT_S)
        except Exception:
            data = b""
        if not data:
            return await _synth(text, fallback)
    else:
        data = await _generate(text, voice)
    if data and len(text) <= READY_MAX_CHARS:
        _ready[(text, voice)] = data
        while len(_ready) > READY_MAX:
            _ready.popitem(last=False)
    return data


async def stream(text: str, voice: str, fallback: str | None = None):
    """MP3-ul, propoziție cu propoziție: toate se generează în paralel (câte 4), iar fiecare pleacă imediat ce e
    gata și îi vine rândul. Prima propoziție se aude după ~1,5 s, oricât de lung ar fi răspunsul."""
    global _upstream
    if _upstream is None:  # creat în bucla serverului (pregătirea de la pornire rulează în altă buclă, fără el)
        _upstream = asyncio.Semaphore(UPSTREAM_MAX)
    gate = asyncio.Semaphore(4)

    async def one(part: str) -> bytes:
        async with gate, _upstream:
            return await _synth(part, voice, fallback)

    tasks = [asyncio.ensure_future(one(p)) for p in _sentences(text)]
    try:
        for t in tasks:
            data = await t
            if data:
                yield data
    finally:
        for t in tasks:
            t.cancel()


# Frazele scurte pe care Helios le spune des se pregătesc la pornire, ca să se audă imediat: formulele de așteptare
# („O clipă.”, din frontend: components/assistant/spokenStream.ts), proba de voce (VoicePicker.tsx) și confirmările
# comenzilor făcute pe loc (voiceCommands.ts). Dacă textele se schimbă acolo, se schimbă și aici; o frază care lipsește
# de aici merge la fel, doar că prima dată se aude cu o secundă mai târziu.
# Pe un fir separat, ca pornirea serverului să nu aștepte; fără rețea, nu se întâmplă nimic. Nu și în teste.
WARM = (
    "O clipă.", "Verific imediat.", "Mă uit acum.", "Bună ziua. Așa sună vocea mea.",
    "Am deschis harta.", "Coșul dumneavoastră.", "Biletele dumneavoastră.", "Portofelul, imediat.",
    "Vă arăt unde sunt prietenii.", "Programul pe zile.", "Autobuzele, imediat.", "Înapoi.",
    "Cu plăcere. Sunt aici dacă mai e nevoie.",
)


def _warm() -> None:
    async def run():
        for kind in ("m", "f", "c"):
            voice, fallback = voice_for("ro", kind)
            for text in WARM:
                for part in _sentences(text):
                    try:
                        await _synth(part, voice, fallback)
                    except Exception:
                        return

    asyncio.run(run())


if "pytest" not in sys.modules:
    import threading

    threading.Thread(target=_warm, name="helios-voce", daemon=True).start()
