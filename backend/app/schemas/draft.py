"""Schéma du parcours en cours, pour le reprendre là où on l'a laissé."""

from __future__ import annotations

from pydantic import BaseModel, Field

_TEXT = Field(default="", max_length=200_000)


class Draft(BaseModel):
    offer_text: str = _TEXT
    cv_text: str = _TEXT
    linkedin_text: str = _TEXT
    adapted_text: str = _TEXT
