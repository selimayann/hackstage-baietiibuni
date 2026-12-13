"""Owner: Petru (scris de Robert, cu acordul echipei). Vocea lui Helios, generată pe server (#206).

Browserele au voci românești puține și robotice (Chrome pe Windows: doar „Andrei”, masculin). Aici folosim
vocile neurale Microsoft prin `edge-tts`. `edge-tts` folosește serviciul de citire al browserului Edge, fără cont:
e neoficial și poate fi oprit oricând, de aceea frontend-ul cade singur pe vocea browserului dacă de aici nu vine sunet.

Trei voci, alese de om (`voice` din cerere):
- `m`: vocea „multilingvă” William, care vorbește și românește. Dintre vocile bărbătești gratuite care vorbesc
  românește, are timbrul cel mai grav (~113 Hz; Brian, cea de dinainte, ~133 Hz). Nu e prelucrată: sună cum e;
- `f`: vocea multilingvă Emma;
- `c`: vocea românească de dinainte (Emil), pentru cine o preferă.
`m` și `f` sunt implicite pentru română și engleză.
Dacă vocea nouă nu răspunde la timp sau dispare din serviciu, aceeași frază se generează cu vocea clasică.

Vocea cea mai omenească e ElevenLabs (aceeași familie de voci ca în filmul de prezentare): dacă există
`ELEVENLABS_API_KEY`, `m` și `f` vorbesc cu ElevenLabs prin SDK-ul lor (`elevenlabs`): modelul `ELEVENLABS_MODEL`
(implicit `eleven_v4`, cel mai omenesc; `eleven_flash_v2_5` pornește mai repede, dar sună mai puțin bine), vocile
`ELEVENLABS_VOICE_M` și `ELEVENLABS_VOICE_F` (implicit Charlie și Laura, voci „premade” energice, care merg pe orice plan).
Tot răspunsul pleacă într-o singură cerere și vine în flux, cu intonația curgând de la un capăt la altul.
Dacă ElevenLabs nu dă primul sunet în câteva secunde (cheie greșită, cotă terminată, voce inexistentă), aceeași frază
se generează cu vocea gratuită de mai sus, iar ElevenLabs e lăsat în pace câteva minute. Fără cheie, totul merge
doar cu `edge-tts`.

Cum merge: POST /assistant/tts {text, voice, lang} → {url}; GET pe url trimite MP3-ul pe măsură ce e generat,
ca browserul să înceapă să vorbească după prima secundă, nu după tot textul. Textul stă în memorie 3 minute.
Textul se taie în propoziții generate în paralel (serviciul trimite o frază abia după ce a generat-o toată).
Doar prima bucată e ținută scurtă, ca să se audă repede; restul rămân propoziții întregi, ca intonația să curgă
(tăiate la fiecare virgulă, sunau sacadat). Frazele scurte care se repetă („O clipă.”) rămân gata generate.
"""
from __future__ import annotations

import asyncio
import logging
import os
import sys
import re
import secrets
import threading
import time
from collections import OrderedDict

import edge_tts

log = logging.getLogger(__name__)

MAX_CHARS = 1500
KEEP_SECONDS = 180
RATE = "+0%"  # ritmul firesc al vocii: încetinită, suna a text citit

# vocile noi, multilingve (masculină, feminină), și limbile la care le folosim
NATURAL = ("en-AU-WilliamMultilingualNeural", "en-US-EmmaMultilingualNeural")
NATURAL_LANGS = {"ro", "en"}
NATURAL_TIMEOUT_S = 6  # vocea nouă n-a dat nimic în atâta timp: fraza se generează cu vocea clasică

# vocea → (ritm, ton), pentru o voce care trebuie potrivită. Gol: vocile sună cel mai omenește neprelucrate.
PROSODY: dict[str, tuple[str, str]] = {}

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


ELEVEN_MODEL = "eleven_v4"  # cel mai omenesc; vine în flux prin HTTP (eleven_v4_turbo merge doar prin WebSocket)
# vocile implicite (se schimbă din .env): voci „premade”, care merg prin API pe orice plan
# Charlie (tânăr, energic, de conversație) și Laura (entuziastă): voci de festival, alese de Ayan după mostre
ELEVEN_VOICES = {"m": "IKne3meq5aSn9XLyUdCD", "f": "FGY2WhTYpPnrIDTdsKH5"}
ELEVEN_FIRST_S = 4      # atât așteptăm primul sunet (de obicei vine sub o secundă); apoi vorbește vocea gratuită
ELEVEN_REST_S = 300     # după un refuz (cheie, cotă, voce), ElevenLabs nu mai e încercat atâta timp
ELEVEN_SLOW_REST_S = 30  # după o întârziere: doar o pauză scurtă, apoi se încearcă iar
ELEVEN_PARALLEL = 2     # câte cereri deodată lasă planul; restul își așteaptă rândul, nu sunt refuzate
# conversație cu energie: mai expresiv decât implicit (eleven_v4 știe doar de stabilitate și asemănare)
ELEVEN_STABILITY = 0.35
ELEVEN_SIMILARITY = 0.75
_eleven_sdk = None
# SDK-ul se încarcă greu (≈3 s pe un calculator bun, zeci de secunde pe un server mic): îl încarcă un fir la pornire,
# iar până e gata vorbește vocea gratuită. Încărcat la prima frază, ElevenLabs părea căzut și omul aștepta degeaba.
_eleven_ready = threading.Event()
_eleven_gate: asyncio.Semaphore | None = None
_eleven_down_until = 0.0


def eleven_voice(kind: str | None, code: str) -> str | None:
    """`eleven:<id>:<limbă>` dacă vorbește ElevenLabs (există cheia și omul a ales `m` sau `f`), altfel None."""
    if kind not in ("m", "f") or not os.environ.get("ELEVENLABS_API_KEY", "").strip():
        return None
    if not _eleven_ready.is_set() or time.monotonic() < _eleven_down_until:
        return None
    vid = os.environ.get(f"ELEVENLABS_VOICE_{kind.upper()}", "").strip() or ELEVEN_VOICES[kind]
    return f"eleven:{vid}:{code}"


def voice_for(lang: str | None, kind: str | None) -> tuple[str, str | None] | None:
    """(vocea, vocea de rezervă) pentru limbă și alegerea omului: `m`, `f` (naturale) sau `c` (clasică)."""
    code = (lang or "ro")[:2].lower()
    pair = VOICES.get(code)
    if not pair:
        return None
    classic = pair[1] if kind == "f" else pair[0]
    if kind == "c" or code not in NATURAL_LANGS:
        return classic, None
    natural = NATURAL[1] if kind == "f" else NATURAL[0]
    eleven = eleven_voice(kind, code)
    if eleven:
        return eleven, natural  # dacă ElevenLabs nu răspunde: vocea gratuită
    return natural, classic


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


def _eleven_client():
    """Clientul ElevenLabs, făcut o singură dată. Cheia o ia singur din ELEVENLABS_API_KEY."""
    global _eleven_sdk
    if _eleven_sdk is None:
        from elevenlabs import ElevenLabs

        _eleven_sdk = ElevenLabs()
    return _eleven_sdk


def _eleven_chunks(text: str, vid: str, code: str):
    """Fluxul de MP3 de la ElevenLabs (apel blocant, rulat pe un fir separat)."""
    from elevenlabs import VoiceSettings

    return _eleven_client().text_to_speech.stream(
        text=text,
        voice_id=vid,
        model_id=os.environ.get("ELEVENLABS_MODEL", "").strip() or ELEVEN_MODEL,
        language_code=code,
        voice_settings=VoiceSettings(stability=ELEVEN_STABILITY, similarity_boost=ELEVEN_SIMILARITY),
    )


async def _eleven(text: str, voice: str):
    """MP3-ul de la ElevenLabs, bucată cu bucată, cât se generează. `voice` e `eleven:<id>:<limbă>`.
    SDK-ul e sincron: un fir citește fluxul și pune bucățile într-o coadă, de unde le ia serverul."""
    _, vid, code = voice.split(":", 2)
    loop = asyncio.get_running_loop()
    q: asyncio.Queue = asyncio.Queue()
    stop = threading.Event()

    def pump() -> None:
        try:
            for chunk in _eleven_chunks(text, vid, code):
                if stop.is_set():
                    return
                if chunk:
                    loop.call_soon_threadsafe(q.put_nowait, chunk)
            loop.call_soon_threadsafe(q.put_nowait, None)
        except Exception as e:  # cheie, cotă, voce, rețea: ajunge la cel care așteaptă primul sunet
            loop.call_soon_threadsafe(q.put_nowait, e)

    threading.Thread(target=pump, name="helios-eleven", daemon=True).start()
    try:
        while True:
            item = await q.get()
            if item is None:
                return
            if isinstance(item, Exception):
                raise item
            yield item
    finally:
        stop.set()


async def _stream_eleven(text: str, voice: str, fallback: str | None):
    global _eleven_gate
    cached = _ready.get((text, voice))
    if cached is not None:  # „O clipă.”, „Am deschis harta.”: o dată generate, nu mai costă nimic
        _ready.move_to_end((text, voice))
        yield cached
        return
    if _eleven_gate is None:  # creat în bucla serverului
        _eleven_gate = asyncio.Semaphore(ELEVEN_PARALLEL)
    async with _eleven_gate:
        async for c in _stream_eleven_now(text, voice, fallback):
            yield c


async def _stream_eleven_now(text: str, voice: str, fallback: str | None):
    global _eleven_down_until
    chunks = _eleven(text, voice)
    try:
        first = await asyncio.wait_for(anext(chunks), ELEVEN_FIRST_S)
    except Exception as e:  # cheie greșită, cotă terminată, voce inexistentă, rețea: vorbește vocea gratuită
        slow = isinstance(e, (asyncio.TimeoutError, TimeoutError))
        log.warning("ElevenLabs n-a mers (%s), vorbește vocea gratuită: %s", "prea încet" if slow else type(e).__name__, e)
        _eleven_down_until = time.monotonic() + (ELEVEN_SLOW_REST_S if slow else ELEVEN_REST_S)
        await chunks.aclose()
        if fallback:
            code = voice.rsplit(":", 1)[1]
            classic = VOICES.get(code, VOICES["ro"])[1 if fallback == NATURAL[1] else 0]
            async for c in stream(text, fallback, classic):
                yield c
        return
    keep = len(text) <= READY_MAX_CHARS
    got = [first]
    yield first
    async for c in chunks:
        if keep:
            got.append(c)
        yield c
    if keep:
        _ready[(text, voice)] = b"".join(got)
        while len(_ready) > READY_MAX:
            _ready.popitem(last=False)


async def stream(text: str, voice: str, fallback: str | None = None):
    """MP3-ul. Cu ElevenLabs: tot textul dintr-o cerere, în flux. Altfel, propoziție cu propoziție: toate se generează în paralel (câte 4), iar fiecare pleacă imediat ce e
    gata și îi vine rândul. Prima propoziție se aude după ~1,5 s, oricât de lung ar fi răspunsul."""
    if voice.startswith("eleven:"):
        async for c in _stream_eleven(text, voice, fallback):
            yield c
        return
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
    "O clipă.", "Verific imediat.", "Mă uit acum.", "Salut! Așa sună vocea mea.",
    "Am deschis harta.", "Uite coșul.", "Uite biletele tale.", "Portofelul, imediat.",
    "Hai să vedem unde ți-s prietenii.", "Programul pe zile.", "Autobuzele, imediat.", "Înapoi.",
    "Cu plăcere. Sunt aici dacă mai e nevoie.",
)


def _load_eleven() -> None:
    """Încarcă SDK-ul ElevenLabs și face clientul; nu trimite nicio cerere, deci nu costă nimic."""
    if not os.environ.get("ELEVENLABS_API_KEY", "").strip():
        return
    try:
        from elevenlabs import VoiceSettings  # noqa: F401

        _eleven_client()
        _eleven_ready.set()
    except Exception as e:
        log.warning("SDK-ul ElevenLabs nu s-a încărcat, rămâne vocea gratuită: %s", e)


def _warm() -> None:
    _load_eleven()

    async def run():
        for kind in ("m", "f", "c"):
            voice, fallback = voice_for("ro", kind)
            if voice.startswith("eleven:"):
                voice, fallback = fallback, None  # ElevenLabs costă caractere: se pregătește doar rezerva gratuită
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
