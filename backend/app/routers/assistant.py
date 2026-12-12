"""Owner: Petru. Task: docs/team/petru.md. Contract: docs/API_CONTRACT.md, secțiunea „Asistent AI”."""
import json
import logging
from typing import Literal

import anthropic
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.assistant.agent import AssistantUnavailable, chat_events, run_chat
from app.assistant.tools import next_show
from app.core import services
from app.core.auth import optional_user

router = APIRouter(tags=["assistant"])
log = logging.getLogger(__name__)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatContext(BaseModel):
    """Unde e omul în aplicație: pagina deschisă (de exemplu /eveniment/valuri-festival-2027)."""
    path: str | None = Field(default=None, max_length=200)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=50)
    cart_id: str | None = None
    context: ChatContext | None = None


@router.post("/assistant/chat")
def chat(req: ChatRequest, user: dict | None = Depends(optional_user)) -> dict:
    if req.cart_id:
        # coșul altui cont: 404, ca pe rutele de coș (#170). Helios nu-l citește și nu adaugă în el.
        services.cart_access(req.cart_id, user["id"] if user else None)
    try:
        return run_chat([m.model_dump() for m in req.messages], req.cart_id, user,
                        req.context.model_dump() if req.context else None)
    except Exception as e:
        status, message = _error(e)
        raise HTTPException(status, message) from e


def _error(e: Exception) -> tuple[int, str]:
    """Aceleași mesaje pentru om, cu și fără streaming."""
    if isinstance(e, AssistantUnavailable):
        return 503, str(e)
    if isinstance(e, ValueError):
        return 400, str(e)
    if isinstance(e, anthropic.AuthenticationError):
        return 503, "Asistentul e dezactivat: cheia API nu e validă. Verifică ANTHROPIC_API_KEY din backend/.env."
    if isinstance(e, anthropic.RateLimitError):
        return 429, "Asistentul e foarte căutat acum. Mai încearcă peste câteva secunde."
    if isinstance(e, anthropic.APIStatusError):
        log.warning("Eroare Claude API: %s %s", e.status_code, e.message)
        return 502, "Asistentul n-a putut răspunde acum. Încearcă din nou."
    if isinstance(e, anthropic.APITimeoutError):  # e și APIConnectionError: trebuie verificat înainte
        return 504, "Răspunsul a durat prea mult. Întreabă-mă ceva mai scurt sau încearcă din nou."
    if isinstance(e, anthropic.APIConnectionError):
        return 503, "Nu mă pot conecta la serviciul AI. Verifică conexiunea la internet."
    log.exception("Eroare neașteptată în asistent", exc_info=e)
    return 502, "Asistentul n-a putut răspunde acum. Încearcă din nou."


@router.post("/assistant/chat/stream")
def chat_stream(req: ChatRequest, user: dict | None = Depends(optional_user)) -> StreamingResponse:
    """Același răspuns, ca Server-Sent Events: `status` (ce caută), `delta` (o bucată de text), `reset`
    (șterge textul de până acum), `done` (ChatResponse întreg) sau `error` ({status, detail})."""
    if req.cart_id:
        services.cart_access(req.cart_id, user["id"] if user else None)
    messages = [m.model_dump() for m in req.messages]
    context = req.context.model_dump() if req.context else None

    def sse():
        try:
            for kind, data in chat_events(messages, req.cart_id, user, context):
                yield f"event: {kind}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
        except Exception as e:  # odată pornit răspunsul, eroarea vine ca eveniment, nu ca status HTTP
            status, message = _error(e)
            yield f"event: error\ndata: {json.dumps({'status': status, 'detail': message}, ensure_ascii=False)}\n\n"

    return StreamingResponse(sse(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("/assistant/nudge")
def nudge(user: dict | None = Depends(optional_user)) -> dict:
    """Ce îi spune Helios omului fără să fie întrebat: concertul care începe curând (cu prioritate cele la care are
    bilet) și câte minute are de mers. `{"show": null}` dacă nu începe nimic în 45 de minute. Fără AI, deci ieftin."""
    return {"show": next_show(user["id"] if user else None)}
