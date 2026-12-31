"""Schémas I/O Pydantic v2 - contrat de l'API CVForge."""

from app.schemas.application import (
    ApplicationCreate,
    ApplicationRead,
    ApplicationUpdate,
    Interview,
)
from app.schemas.common import (
    ApplicationStatus,
    Confidentiality,
    FactType,
    ProofType,
    ReadBase,
    SentenceStatus,
    VariantStatus,
)
from app.schemas.extract import ExtractedText
from app.schemas.fact import FactCreate, FactRead, FactUpdate
from app.schemas.llm import AdaptRequest, AdaptResult, LlmConfigRead, LlmConfigWrite
from app.schemas.matching import (
    CopilotPromptRead,
    CopilotPromptRequest,
    MatchingKeyword,
    MatchingResult,
    MatchRequest,
    PromptKind,
)
from app.schemas.offer import OfferCreate, OfferRead, OfferUpdate
from app.schemas.profile import (
    MasterProfileCreate,
    MasterProfileRead,
    MasterProfileUpdate,
)
from app.schemas.proof import ProofCreate, ProofRead, ProofUpdate
from app.schemas.variant import (
    ConfirmedAddition,
    CvVariantCreate,
    CvVariantRead,
    CvVariantUpdate,
    GeneratedSentenceRead,
    VariantCreateRequest,
)

__all__ = [
    "AdaptRequest",
    "AdaptResult",
    "ApplicationCreate",
    "ApplicationRead",
    "ApplicationStatus",
    "ApplicationUpdate",
    "Confidentiality",
    "ConfirmedAddition",
    "CopilotPromptRead",
    "CopilotPromptRequest",
    "CvVariantCreate",
    "CvVariantRead",
    "CvVariantUpdate",
    "ExtractedText",
    "FactCreate",
    "FactRead",
    "FactType",
    "FactUpdate",
    "GeneratedSentenceRead",
    "Interview",
    "LlmConfigRead",
    "LlmConfigWrite",
    "MasterProfileCreate",
    "MasterProfileRead",
    "MasterProfileUpdate",
    "MatchRequest",
    "MatchingKeyword",
    "MatchingResult",
    "OfferCreate",
    "OfferRead",
    "OfferUpdate",
    "PromptKind",
    "ProofCreate",
    "ProofRead",
    "ProofType",
    "ProofUpdate",
    "ReadBase",
    "SentenceStatus",
    "VariantCreateRequest",
    "VariantStatus",
]
