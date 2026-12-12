"""Owner: Onete. Task: docs/team/onete.md. Contract: docs/API_CONTRACT.md, secțiunea „Locuri, hartă, FAQ și rezervări”."""
from fastapi import APIRouter

from app.content import store

router = APIRouter(tags=["content"])


@router.get("/faq")
def list_faq() -> list[dict]:
    return store.list_faq()


@router.get("/regulament")
def get_regulament() -> dict:
    return {"markdown": store.get_regulament()}
