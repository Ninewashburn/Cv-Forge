"""Schémas I/O de l'aperçu du CV : mise en page repérée et relecture."""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field


class BlockKind(StrEnum):
    NAME = "name"
    HEADLINE = "headline"
    CONTACT = "contact"
    SECTION = "section"
    ENTRY = "entry"
    BULLET = "bullet"
    TEXT = "text"


class CvBlock(BaseModel):
    kind: BlockKind
    text: str
    # Période d'une expérience, affichée à droite. Vide pour les autres blocs.
    aside: str = ""


class RemarkKind(StrEnum):
    NIVEAU = "niveau"
    CHIFFRE = "chiffre"
    CLICHE = "cliche"
    ADJECTIFS = "adjectifs"
    LISIBILITE = "lisibilite"


class CvRemark(BaseModel):
    """Une remarque de relecture : jamais une correction, toujours une question."""

    kind: RemarkKind
    # Passage exact du CV (vide si la remarque porte sur l'ensemble).
    excerpt: str = ""
    message: str


class CvPreviewRequest(BaseModel):
    text: str = Field(max_length=100_000)


class CvPreview(BaseModel):
    blocks: list[CvBlock]
    remarks: list[CvRemark]


class ReadabilityCheck(BaseModel):
    """Contrôle du PDF final : ce qui passe, ou quoi faire."""

    label: str
    passed: bool
    detail: str
