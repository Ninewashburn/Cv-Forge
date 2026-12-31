"""Parcours en cours : enregistré au fil de la frappe, relu à l'ouverture."""

from fastapi import APIRouter

from app.schemas.draft import Draft
from app.services import draft_service

router = APIRouter(prefix="/api/draft", tags=["draft"])


@router.get("", response_model=Draft)
def get_draft() -> Draft:
    return draft_service.read_draft()


@router.put("", status_code=204)
def put_draft(data: Draft) -> None:
    draft_service.save_draft(data)
