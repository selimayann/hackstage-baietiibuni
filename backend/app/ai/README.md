# ai (Petru)

Funcții AI folosite și de alte module. Fără `ANTHROPIC_API_KEY`, totul cade pe varianta fără AI.

| Fișier | Ce conține |
|---|---|
| `client.py` | clientul Claude (`claude-opus-5-5`) și `ask_json`, un apel cu răspuns JSON validat |
| `translate.py` | `translate(text, lang)` și `translate_many(text, langs)`; fără cheie: textul original, cu o notă |

Task-uri: `docs/team/petru.md`, secțiunea „WAVEZ”.

**`moderation.py`:** `check(text) -> ModerationResult` (`allowed`, `category` ∈ ok/toxic/harassment/spam/adult, `reason` pentru om, în limba mesajului). Textul e tratat ca date, nu ca instrucțiuni. Răspunsurile se țin în cache după text (500). Fără cheie sau dacă Claude pică: lista de cuvinte din `app/community/moderation.py` (Robert). Ruta `POST /api/moderation/check` (în `routers/studio.py`) cere cont și are limita de 30/min.
