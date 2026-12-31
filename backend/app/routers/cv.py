"""Aperçu du CV en cours d'adaptation : mise en page et relecture, sans IA."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.schemas.cv import CvPreview, CvPreviewRequest, ReadabilityCheck
from app.services import cv_layout, cv_readability, cv_review
from app.services.pdf_service import UnsupportedTextError

router = APIRouter(prefix="/api/cv", tags=["cv"])


@router.post("/preview", response_model=CvPreview)
def preview_cv(data: CvPreviewRequest, session: Session = Depends(get_session)) -> CvPreview:
    """Rien n'est enregistré : le texte est lu, mis en page et relu."""
    blocks = cv_layout.layout(data.text)
    return CvPreview(blocks=blocks, remarks=cv_review.review(session, data.text, blocks))


@router.post("/readability", response_model=list[ReadabilityCheck])
def check_readability(data: CvPreviewRequest) -> list[ReadabilityCheck]:
    """Fabrique le PDF, le relit comme un logiciel de tri, et dit ce qui en ressort."""
    try:
        return cv_readability.check(data.text)
    except UnsupportedTextError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
