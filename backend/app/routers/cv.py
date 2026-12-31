"""Aperçu du CV en cours d'adaptation : mise en page et relecture, sans IA."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.schemas.cv import CvPreview, CvPreviewRequest
from app.services import cv_layout, cv_review

router = APIRouter(prefix="/api/cv", tags=["cv"])


@router.post("/preview", response_model=CvPreview)
def preview_cv(data: CvPreviewRequest, session: Session = Depends(get_session)) -> CvPreview:
    """Rien n'est enregistré : le texte est lu, mis en page et relu."""
    blocks = cv_layout.layout(data.text)
    return CvPreview(blocks=blocks, remarks=cv_review.review(session, data.text, blocks))
