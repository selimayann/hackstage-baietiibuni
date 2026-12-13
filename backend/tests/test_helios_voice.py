"""Vocea lui Helios (app/assistant/voice.py) și răspunsul vorbit: alegerea vocii, tăierea în bucăți, rezerva."""
import asyncio

from app.assistant import agent, voice


def test_voice_for_picks_natural_voices_with_a_classic_fallback():
    assert voice.voice_for("ro", "m") == (voice.NATURAL[0], "ro-RO-EmilNeural")
    assert voice.voice_for("ro-RO", "f") == (voice.NATURAL[1], "ro-RO-AlinaNeural")
    assert voice.voice_for("ro", "c") == ("ro-RO-EmilNeural", None)  # vocea clasică, cerută de om
    assert voice.voice_for("de", "m") == ("de-DE-ConradNeural", None)  # limbile celelalte își păstrează vocea lor
    assert voice.voice_for("xx", "m") is None  # fără voce pe server: citește browserul


def test_first_piece_is_short_and_the_rest_stay_whole_sentences():
    text = ("Pe scena principală urmează un concert la ora nouă, iar prietenii dumneavoastră sunt lângă intrarea unu, "
            "la două minute de mers. Autobuzul de întoarcere pleacă la unu și jumătate, din fața porții de acces.")
    pieces = voice._sentences(text)
    assert len(pieces[0]) <= voice.FIRST_MAX + 30  # se aude repede
    assert pieces[-1] == "Autobuzul de întoarcere pleacă la unu și jumătate, din fața porții de acces."  # netăiată la virgulă
    assert " ".join(pieces) == text  # nu se pierde și nu se repetă nimic
    assert voice._sentences("Desigur, Ioana. Am deschis harta.") == ["Desigur, Ioana.", "Am deschis harta."]
    assert all(len(p) <= voice.PIECE_MAX for p in voice._sentences("un cuvânt, " * 120))


def test_prepare_keeps_the_fallback_voice_until_the_audio_is_fetched():
    key = voice.prepare("  Am   verificat. ", "ro", "m")
    assert voice.lookup(key) == ("Am verificat.", voice.NATURAL[0], "ro-RO-EmilNeural")
    assert voice.prepare("Hallo", "xx", "m") is None


def test_classic_voice_takes_over_when_the_natural_one_gives_nothing(monkeypatch):
    asked = []

    async def fake(text, name):
        asked.append(name)
        if name == voice.NATURAL[0]:
            raise RuntimeError("vocea nu mai există")
        return b"mp3"

    monkeypatch.setattr(voice, "_generate", fake)
    monkeypatch.setattr(voice, "_ready", type(voice._ready)())
    assert asyncio.run(voice._synth("O frază de probă.", voice.NATURAL[0], "ro-RO-EmilNeural")) == b"mp3"
    assert asked == [voice.NATURAL[0], "ro-RO-EmilNeural"]


def test_helios_male_voice_is_deeper_and_calmer(monkeypatch):
    seen = []

    class FakeTalk:
        def __init__(self, text, name, rate, pitch):
            seen.append((name, rate, pitch))

        async def stream(self):
            yield {"type": "audio", "data": b"mp3"}

    monkeypatch.setattr(voice.edge_tts, "Communicate", FakeTalk)
    for kind in ("m", "f"):
        asyncio.run(voice._generate("Bună seara.", voice.voice_for("ro", kind)[0]))
    asyncio.run(voice._generate("Bună seara.", "ro-RO-EmilNeural"))
    male, female, fallback = seen
    assert male[0] == voice.NATURAL[0] and male[1].startswith("-") and male[2].startswith("-")  # mai rar, mai grav
    assert female == (voice.NATURAL[1], voice.RATE, "+0Hz")  # vocea ei rămâne cum e
    assert fallback[2].startswith("-")  # rezerva lui sună tot grav


def test_tts_endpoint_accepts_the_three_voices(client):
    for kind in ("m", "f", "c"):
        r = client.post("/api/assistant/tts", json={"text": "O clipă.", "voice": kind, "lang": "ro"})
        assert r.status_code == 200 and r.json()["url"].startswith("/api/assistant/tts/")
    assert client.post("/api/assistant/tts", json={"text": "O clipă.", "voice": "x"}).status_code == 422


def test_spoken_question_reaches_the_agent_as_voice_context(client, monkeypatch):
    seen = {}

    def fake_events(messages, cart_id, user, context):
        seen.update(context or {})
        yield ("done", {"reply": "ok", "actions": []})

    monkeypatch.setattr("app.routers.assistant.chat_events", fake_events)
    body = {"messages": [{"role": "user", "content": "du-mă la hartă"}], "context": {"path": "/", "voice": True}}
    assert client.post("/api/assistant/chat/stream", json=body).status_code == 200
    assert seen == {"path": "/", "voice": True}
    assert "citit cu voce tare" in agent._VOICE_NOTE and "Jarvis" in agent.SYSTEM_PROMPT


def test_profile_note_gives_helios_the_first_name():
    note = agent._profile_note({"language": "ro", "first_name": "  Ioana  "})
    assert "Prenumele omului: Ioana." in note
    assert "Prenumele" not in agent._profile_note({"language": "ro", "first_name": ""})
