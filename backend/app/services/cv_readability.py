"""Lisibilité par les logiciels de tri : on relit le vrai PDF, comme eux.

Aucune note, aucune simulation d'un logiciel précis : chaque éditeur a ses
règles et les promettre serait mentir. On vérifie ce qui est vérifiable, sur le
fichier qui partira.
"""

from __future__ import annotations

import io
import re

from pypdf import PdfReader

from app.schemas.cv import BlockKind, ReadabilityCheck
from app.services import cv_layout, pdf_service

_MAX_PAGES = 2


def _words(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


def check(text: str) -> list[ReadabilityCheck]:
    """Contrôles sur le PDF produit. Lève UnsupportedTextError s'il est impossible."""
    pages = PdfReader(io.BytesIO(pdf_service.render_cv(text))).pages
    extracted = set(_words("\n".join(page.extract_text() for page in pages)))
    lost = [word for word in _words(text) if word not in extracted]
    blocks = cv_layout.layout(text)
    kinds = {block.kind for block in blocks}
    sections = [block.text for block in blocks if block.kind == BlockKind.SECTION]
    dated = any(block.aside for block in blocks)

    return [
        _result(
            "Texte lisible par une machine",
            not lost,
            "Tous les mots de ton CV se retrouvent dans le PDF.",
            f"Ces mots se perdent dans le PDF : {', '.join(lost[:5])}.",
        ),
        _result(
            "Une seule colonne, sans tableau ni image",
            True,
            "C'est ainsi que CVForge construit le PDF.",
            "",
        ),
        _result(
            "Parties reconnaissables",
            len(sections) >= 2,
            f"Repérées : {', '.join(sections[:5])}.",
            "Ajoute des titres simples sur leur propre ligne : Expérience, Formation, Compétences.",
        ),
        _result(
            "Nom et e-mail en tête",
            BlockKind.NAME in kinds and "@" in text,
            "Un recruteur sait qui tu es et comment te répondre.",
            "Commence par une ligne avec ton prénom et ton nom, puis ton adresse e-mail.",
        ),
        _result(
            "Expériences datées",
            dated,
            "Les périodes sont repérées.",
            "Termine l'intitulé de chaque poste par sa période, par exemple (2022-2024).",
        ),
        _result(
            "Longueur raisonnable",
            len(pages) <= _MAX_PAGES,
            f"{len(pages)} page{'s' if len(pages) > 1 else ''}.",
            f"{len(pages)} pages : garde ce qui sert cette offre.",
        ),
    ]


def _result(label: str, passed: bool, good: str, advice: str) -> ReadabilityCheck:
    return ReadabilityCheck(label=label, passed=passed, detail=good if passed else advice)
