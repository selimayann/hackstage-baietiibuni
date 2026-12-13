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


def _ready_event():
    import threading

    e = threading.Event()
    e.set()
    return e


def _collect(gen):
    async def run():
        return [c async for c in gen]

    return asyncio.run(run())


def test_elevenlabs_speaks_when_there_is_a_key(monkeypatch):
    monkeypatch.setattr(voice, "_eleven_down_until", 0.0)
    monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
    assert voice.voice_for("ro", "m") == (voice.NATURAL[0], "ro-RO-EmilNeural")  # fără cheie: ca înainte

    monkeypatch.setenv("ELEVENLABS_API_KEY", "cheie-de-test")
    monkeypatch.setenv("ELEVENLABS_VOICE_F", "vocea-ei")
    # SDK-ul încă se încarcă (la pornirea serverului): până atunci vorbește vocea gratuită, fără nicio așteptare
    assert voice.voice_for("ro", "m") == (voice.NATURAL[0], "ro-RO-EmilNeural")
    monkeypatch.setattr(voice, "_eleven_ready", _ready_event())
    assert voice.voice_for("ro", "m") == (f"eleven:{voice.ELEVEN_VOICES['m']}:ro", voice.NATURAL[0])
    assert voice.voice_for("en", "f") == ("eleven:vocea-ei:en", voice.NATURAL[1])  # vocea aleasă în .env
    assert voice.voice_for("ro", "c") == ("ro-RO-EmilNeural", None)  # „Clasic” rămâne vocea românească
    assert voice.voice_for("de", "m") == ("de-DE-ConradNeural", None)

    asked = []

    async def fake(text, name):
        asked.append((text, name))
        yield b"a"
        yield b"b"

    monkeypatch.setattr(voice, "_eleven", fake)
    monkeypatch.setattr(voice, "_eleven_gate", None)
    monkeypatch.setattr(voice, "_ready", type(voice._ready)())
    picked = voice.voice_for("ro", "m")
    text = "Am verificat. Concertul începe la nouă."
    assert _collect(voice.stream(text, *picked)) == [b"a", b"b"]
    assert asked == [(text, picked[0])]  # tot răspunsul dintr-o singură cerere, nu pe bucăți
    assert _collect(voice.stream(text, *picked)) == [b"ab"]  # fraza scurtă, a doua oară: din memorie
    assert len(asked) == 1


def test_elevenlabs_sdk_stream_is_read_on_a_thread(monkeypatch):
    seen = []

    def fake_chunks(text, vid, code):
        seen.append((text, vid, code))
        yield b"x"
        yield b""
        yield b"y"

    monkeypatch.setattr(voice, "_eleven_chunks", fake_chunks)
    assert _collect(voice._eleven("Bună seara.", "eleven:vocea:ro")) == [b"x", b"y"]
    assert seen == [("Bună seara.", "vocea", "ro")]

    def broken(text, vid, code):
        raise RuntimeError("402 paid_plan_required")
        yield b""

    monkeypatch.setattr(voice, "_eleven_chunks", broken)
    try:
        _collect(voice._eleven("Bună seara.", "eleven:vocea:ro"))
        assert False, "eroarea trebuia să ajungă la cel care așteaptă sunetul"
    except RuntimeError as e:
        assert "402" in str(e)


def test_free_voice_takes_over_when_elevenlabs_fails(monkeypatch):
    monkeypatch.setattr(voice, "_eleven_down_until", 0.0)
    monkeypatch.setenv("ELEVENLABS_API_KEY", "cheie-de-test")
    monkeypatch.setattr(voice, "_eleven_ready", _ready_event())
    monkeypatch.setattr(voice, "_eleven_gate", None)
    monkeypatch.setattr(voice, "_ready", type(voice._ready)())
    monkeypatch.setattr(voice, "_upstream", None)
    used = []

    async def broken(text, name):
        raise RuntimeError("ElevenLabs 401: cheie greșită")
        yield b""

    async def free(text, name):
        used.append(name)
        return b"mp3"

    monkeypatch.setattr(voice, "_eleven", broken)
    monkeypatch.setattr(voice, "_generate", free)
    picked = voice.voice_for("ro", "m")
    assert picked[0].startswith("eleven:")
    assert _collect(voice.stream("O frază de probă.", *picked)) == [b"mp3"]  # omul aude tot, cu vocea gratuită
    assert used == [voice.NATURAL[0]]
    # după un refuz, ElevenLabs e lăsat în pace câteva minute: nicio frază nu mai așteaptă după el
    assert voice.voice_for("ro", "m") == (voice.NATURAL[0], "ro-RO-EmilNeural")
    assert voice._eleven_down_until - voice.time.monotonic() > voice.ELEVEN_SLOW_REST_S


def test_a_slow_elevenlabs_answer_only_pauses_it_briefly(monkeypatch):
    monkeypatch.setattr(voice, "_eleven_down_until", 0.0)
    monkeypatch.setenv("ELEVENLABS_API_KEY", "cheie-de-test")
    monkeypatch.setattr(voice, "_eleven_ready", _ready_event())
    monkeypatch.setattr(voice, "_eleven_gate", None)
    monkeypatch.setattr(voice, "_ready", type(voice._ready)())
    monkeypatch.setattr(voice, "_upstream", None)
    monkeypatch.setattr(voice, "ELEVEN_FIRST_S", 0.05)

    async def slow(text, name):
        await asyncio.sleep(1)
        yield b"prea tarziu"

    async def free(text, name):
        return b"mp3"

    monkeypatch.setattr(voice, "_eleven", slow)
    monkeypatch.setattr(voice, "_generate", free)
    picked = voice.voice_for("ro", "m")
    assert _collect(voice.stream("O frază de probă.", *picked)) == [b"mp3"]  # omul nu așteaptă: vocea gratuită
    rest = voice._eleven_down_until - voice.time.monotonic()
    assert 0 < rest <= voice.ELEVEN_SLOW_REST_S  # o pauză scurtă, nu cinci minute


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
    assert "citit cu voce tare" in agent._VOICE_NOTE and "frățioare" in agent.SYSTEM_PROMPT


def test_profile_note_gives_helios_the_first_name():
    note = agent._profile_note({"language": "ro", "first_name": "  Ioana  "})
    assert "Prenumele omului: Ioana." in note
    assert "Prenumele" not in agent._profile_note({"language": "ro", "first_name": ""})


def _ctx():
    from app.assistant import tools

    return tools, tools.ToolContext(cart_id=None)


def test_helios_knows_demo_prices_and_what_is_cheap():
    import json

    tools, ctx = _ctx()
    out, err = tools.run_tool(ctx, "where_to_buy", {"product": "shaorma"})
    assert not err
    data = json.loads(out)
    stands = [data["best"], *data["others"]]
    assert all(isinstance(s["price_lei"], int) and 20 <= s["price_lei"] <= 50 for s in stands)
    assert data["cheapest"]["price_lei"] == min(s["price_lei"] for s in stands) and data["demo_prices"] is True
    assert tools.stand_price("shaorma", "dabo") == tools.stand_price("shaorma", "dabo")  # același preț de fiecare dată

    out, err = tools.run_tool(ctx, "cheap_eats", {"kind": "food", "max_price": 20})
    items = json.loads(out)["items"]
    assert not err and items and all(i["price_lei"] <= 20 for i in items)
    assert [i["price_lei"] for i in items] == sorted(i["price_lei"] for i in items)  # de la cel mai ieftin
    assert all(i["product"] not in ("apa", "bere") for i in items)  # doar mâncare


def test_show_on_map_draws_the_route_only_with_a_starting_place():
    import json

    tools, ctx = _ctx()
    out, err = tools.run_tool(ctx, "show_on_map", {"slug": "dabo", "label": "Dabo"})
    assert not err and json.loads(out)["route"] is False
    assert ctx.actions[-1] == {"type": "show_place", "slug": "dabo", "label": "Dabo"}

    out, err = tools.run_tool(ctx, "show_on_map", {"slug": "dabo", "label": "Drumul până la Dabo", "start": "kfc"})
    assert not err and json.loads(out)["route"] is True
    assert ctx.actions[-1] == {"type": "navigate", "path": "/harta?loc=dabo&de=kfc", "label": "Drumul până la Dabo"}

    out, err = tools.run_tool(ctx, "show_on_map", {"slug": "dabo", "label": "Dabo", "start": "nu-exista"})
    assert err and "plecare" in out
