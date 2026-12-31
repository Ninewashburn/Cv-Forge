"""Parcours en cours : un fichier de travail unique dans le dossier de données.

Indispensable sur téléphone : passer dans l'application ChatGPT pour utiliser
le copilote suffit parfois à faire fermer la page. Ce n'est pas une entité du
modèle (rien à synchroniser, rien à historiser), d'où un simple fichier.
"""

from __future__ import annotations

from pathlib import Path

from pydantic import ValidationError

from app.core.config import resolve_data_dir
from app.schemas.draft import Draft

DRAFT_FILENAME = "draft.json"


def read_draft() -> Draft:
    """Brouillon enregistré, ou brouillon vide (absent ou illisible)."""
    try:
        return Draft.model_validate_json(_path().read_text(encoding="utf-8"))
    except (OSError, ValidationError):
        return Draft()


def save_draft(draft: Draft) -> None:
    _path().write_text(draft.model_dump_json(), encoding="utf-8")


def _path() -> Path:
    return resolve_data_dir() / DRAFT_FILENAME
