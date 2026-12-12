"""Owner: Petru. Task: docs/team/petru.md. Contract: docs/API_CONTRACT.md, secțiunea „Asistent AI”."""
import logging
from typing import Literal

import anthropic
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.assistant.agent import AssistantUnavailable, run_chat
from app.core import services
from app.core.auth import optional_user

router = APIRouter(tags=["assistant"])
log = logging.getLogger(__name__)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=50)
    cart_id: str | None = None


@router.post("/assistant/chat")
def chat(req: ChatRequest, user: dict | None = Depends(optional_user)) -> dict:
    if req.cart_id:
        # coșul altui cont: 404, ca pe rutele de coș (#170). Aphelios nu-l citește și nu adaugă în el.
        services.cart_access(req.cart_id, user["id"] if user else None)
    try:
        return run_chat([m.model_dump() for m in req.messages], req.cart_id, user)
    except AssistantUnavailable as e:
        raise HTTPException(503, str(e)) from e
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    except anthropic.AuthenticationError as e:
        raise HTTPException(503, "Asistentul e dezactivat: cheia API nu e validă. Verifică ANTHROPIC_API_KEY din backend/.env.") from e
    except anthropic.RateLimitError as e:
        raise HTTPException(429, "Asistentul e foarte căutat acum. Mai încearcă peste câteva secunde.") from e
    except anthropic.APIStatusError as e:
        log.warning("Eroare Claude API: %s %s", e.status_code, e.message)
        raise HTTPException(502, "Asistentul n-a putut răspunde acum. Încearcă din nou.") from e
    except anthropic.APITimeoutError as e:  # e și APIConnectionError: trebuie prins înainte
        raise HTTPException(504, "Răspunsul a durat prea mult. Întreabă-mă ceva mai scurt sau încearcă din nou.") from e
    except anthropic.APIConnectionError as e:
        raise HTTPException(503, "Nu mă pot conecta la serviciul AI. Verifică conexiunea la internet.") from e
