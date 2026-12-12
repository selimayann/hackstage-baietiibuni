"""Owner: Petru. Clientul Claude comun pentru app/ai și app/studio (traducere, recomandări, moderare).

Fără ANTHROPIC_API_KEY, `get_client()` întoarce None, iar fiecare funcție cade pe varianta fără AI.
"""
from __future__ import annotations

import json
import logging
import os

import anthropic

MODEL = "claude-opus-5-5"
log = logging.getLogger(__name__)
_client: anthropic.Anthropic | None = None


def get_client() -> anthropic.Anthropic | None:
    global _client
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return None
    if _client is None:
        _client = anthropic.Anthropic(timeout=45, max_retries=1)
    return _client


def ask_json(system: str, prompt: str, schema: dict, max_tokens: int = 4000) -> dict | None:
    """Un singur apel cu răspuns JSON validat de API (structured outputs). None dacă nu se poate."""
    client = get_client()
    if client is None:
        return None
    try:
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": prompt}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if response.stop_reason in ("refusal", "max_tokens"):
            log.warning("Claude: stop_reason=%s", response.stop_reason)
            return None
        text = "".join(b.text for b in response.content if b.type == "text")
        return json.loads(text)
    except (anthropic.APIError, json.JSONDecodeError) as e:
        log.warning("Claude indisponibil, cad pe varianta fără AI: %s", e)
        return None
