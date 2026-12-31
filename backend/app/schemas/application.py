"""Schémas I/O du micro-tracking de candidatures."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, Field

from app.schemas.common import ApplicationStatus, ReadBase


class Interview(BaseModel):
    """Préparation d'entretien : la grille des 5P, et les questions à poser."""

    entreprise: str = ""
    poste: str = ""
    parcours: str = ""
    personnalite: str = ""
    pitch: str = ""
    questions: str = ""


class ApplicationCreate(BaseModel):
    offer_id: str
    variant_id: str | None = None
    notes: str = ""


class ApplicationUpdate(BaseModel):
    status: ApplicationStatus | None = None
    # Le CV envoyé a été corrigé puis renvoyé : la version précédente reste en base.
    variant_id: str | None = None
    notes: str | None = None
    remind_on: date | None = None
    message: str | None = None
    interview: Interview | None = None


class ApplicationRead(ReadBase):
    offer_id: str
    variant_id: str | None = None
    status: ApplicationStatus
    sent_at: datetime
    notes: str
    remind_on: date | None = None
    message: str = ""
    interview: Interview = Field(default_factory=Interview)
