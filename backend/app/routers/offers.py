"""Offres d'emploi : CRUD (texte collé uniquement) + analyse, matching, copilote."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.schemas import (
    AdaptRequest,
    AdaptResult,
    CopilotPromptRead,
    CopilotPromptRequest,
    CvVariantRead,
    MatchingResult,
    MatchRequest,
    OfferCreate,
    OfferRead,
    OfferUpdate,
    VariantCreateRequest,
)
from app.services import (
    analysis_service,
    copilot_service,
    llm_service,
    offer_service,
    variant_service,
)

router = APIRouter(prefix="/api/offers", tags=["offers"])


@router.get("", response_model=list[OfferRead])
def list_offers(session: Session = Depends(get_session)) -> list[OfferRead]:
    return [OfferRead.model_validate(o) for o in offer_service.list_offers(session)]


@router.post("", response_model=OfferRead, status_code=201)
def create_offer(data: OfferCreate, session: Session = Depends(get_session)) -> OfferRead:
    return OfferRead.model_validate(offer_service.create_offer(session, data))


@router.get("/{offer_id}", response_model=OfferRead)
def get_offer(offer_id: str, session: Session = Depends(get_session)) -> OfferRead:
    return OfferRead.model_validate(offer_service.get_offer(session, offer_id))


@router.patch("/{offer_id}", response_model=OfferRead)
def update_offer(
    offer_id: str, data: OfferUpdate, session: Session = Depends(get_session)
) -> OfferRead:
    return OfferRead.model_validate(offer_service.update_offer(session, offer_id, data))


@router.delete("/{offer_id}", status_code=204)
def delete_offer(offer_id: str, session: Session = Depends(get_session)) -> None:
    offer_service.soft_delete_offer(session, offer_id)


@router.post("/{offer_id}/analyze", response_model=OfferRead)
def analyze_offer(offer_id: str, session: Session = Depends(get_session)) -> OfferRead:
    """Recalcule mots-clés pondérés et missions de l'offre (sans LLM)."""
    return OfferRead.model_validate(analysis_service.analyze_offer(session, offer_id))


@router.post("/{offer_id}/matching", response_model=MatchingResult)
def match_offer(
    offer_id: str, data: MatchRequest, session: Session = Depends(get_session)
) -> MatchingResult:
    """Couverture des mots-clés par le texte fourni, ou par le profil maître."""
    return MatchingResult.model_validate(
        analysis_service.match_offer(session, offer_id, data.text)
    )


@router.post("/{offer_id}/copilot-prompt", response_model=CopilotPromptRead)
def copilot_prompt(
    offer_id: str, data: CopilotPromptRequest, session: Session = Depends(get_session)
) -> CopilotPromptRead:
    """Prompt verrouillé (anti-hallucination) à coller dans le chat de l'utilisateur.

    ``kind`` choisit l'intention : adapter (défaut) / auditer / muscler / accrocher."""
    return CopilotPromptRead.model_validate(
        copilot_service.build_prompt(session, offer_id, data.text, data.kind)
    )


@router.post("/{offer_id}/adapt", response_model=AdaptResult)
def adapt_with_api_key(
    offer_id: str, data: AdaptRequest, session: Session = Depends(get_session)
) -> AdaptResult:
    """Niveau 2 : adaptation directe via la clé API de l'utilisateur.

    Seul appel réseau sortant de CVForge, déclenché explicitement. Prompt
    système anti-hallucination imposé ; la réponse est une proposition à
    valider dans l'Avant/Après."""
    try:
        return AdaptResult.model_validate(
            llm_service.adapt(session, offer_id, data.text, data.kind)
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except llm_service.LlmError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/{offer_id}/variants", response_model=CvVariantRead, status_code=201)
def create_variant(
    offer_id: str,
    data: VariantCreateRequest | None = None,
    session: Session = Depends(get_session),
) -> CvVariantRead:
    """Avec ``adapted_text`` : variante portant l'adaptation validée du wizard.
    Sans corps : génération tracée depuis les faits (chaque phrase sourcée)."""
    if data is not None and data.adapted_text and data.adapted_text.strip():
        variant = variant_service.create_manual_variant(
            session, offer_id, data.adapted_text, data.additions
        )
    else:
        variant = variant_service.generate_variant(session, offer_id)
    return CvVariantRead.model_validate(variant)


@router.get("/{offer_id}/variants", response_model=list[CvVariantRead])
def list_variants(offer_id: str, session: Session = Depends(get_session)) -> list[CvVariantRead]:
    return [
        CvVariantRead.model_validate(v)
        for v in variant_service.list_variants_for_offer(session, offer_id)
    ]
