"""Relecture d'un CV, sans IA : la règle des 6P (Postulat Par Preuve).

Repère ce qu'un recruteur ne croira pas ou ne comprendra pas. Chaque remarque
cite le passage et pose une question : rien n'est corrigé à la place de
l'utilisateur, et il n'y a ni note ni jauge à remplir.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable, Iterator

from sqlalchemy.orm import Session

from app.schemas.cv import BlockKind, CvBlock, CvRemark, RemarkKind
from app.services import proof_service

_MAX_REMARKS = 12

_PERCENT = re.compile(r"\d{1,3}(?:[.,]\d+)?\s?%")
_AMOUNT = re.compile(
    r"\d[\d\s.,]*\s?(?:k€|M€|€|euros?\b|millions?\b)|\bx\s?\d+\b", re.IGNORECASE
)
# « Angular 80 % », « Anglais : 90% » : un niveau. « réduits de 30 % » : un résultat.
_SKILL_LEVEL = re.compile(
    r"^[^\d%.;+]{2,40}?(?<!\bde)(?<!\bà)(?<!\bpar)(?<!environ)[\s:]+\d{1,3}\s?%\s*$", re.IGNORECASE
)
_GAUGE = re.compile(r"[\u2605\u2606\u25cf\u25cb\u25a0\u25a1]{3,}|\b[1-9]\s?/\s?(?:5|10)\b")
_CLICHES = (
    "passionné par", "passionnée par", "force de proposition", "esprit d'équipe",
    "goût du challenge", "sens du relationnel", "sens de l'écoute", "à l'écoute",
    "orienté résultats", "orientée résultats", "sortir de ma zone de confort",
)
_ADJECTIVES = re.compile(
    r"\b(dynamique|motivée?|rigoureu(?:x|se)|autonome|polyvalente?|curieu(?:x|se)"
    r"|organisée?|sérieu(?:x|se)|ponctuel(?:le)?|réacti(?:f|ve)|créati(?:f|ve))\b",
    re.IGNORECASE,
)
_DIGITS = re.compile(r"\d+(?:[.,]\d+)?")


def review(session: Session, text: str, blocks: list[CvBlock]) -> list[CvRemark]:
    proofs = proof_service.list_proofs(session)
    proven = set(_numbers(f"{p.title} {p.content}" for p in proofs))
    remarks = [*_whole_cv(text, blocks)]
    for block in blocks:
        if block.kind in (BlockKind.BULLET, BlockKind.TEXT, BlockKind.HEADLINE, BlockKind.ENTRY):
            remarks.extend(_line(block.text, proven))
    return remarks[:_MAX_REMARKS]


def _numbers(texts: Iterable[str]) -> Iterator[str]:
    for text in texts:
        yield from _DIGITS.findall(text)


def _line(line: str, proven: set[str]) -> Iterator[CvRemark]:
    levels = [part for part in re.split(r"[,;|\u00b7]", line) if _SKILL_LEVEL.match(part.strip())]
    if levels or _GAUGE.search(line):
        yield CvRemark(
            kind=RemarkKind.NIVEAU,
            excerpt=(levels[0] if levels else line).strip(),
            message="Un niveau en pourcentage ou en étoiles ne veut rien dire pour un "
            "recruteur. Où as-tu utilisé cette compétence ?",
        )
    else:
        figures = [m.group().strip() for m in (*_PERCENT.finditer(line), *_AMOUNT.finditer(line))]
        unproven = [f for f in figures if not proven.issuperset(_DIGITS.findall(f))]
        if unproven:
            yield CvRemark(
                kind=RemarkKind.CHIFFRE,
                excerpt=line,
                message=f"« {unproven[0]} » n'apparaît dans aucune de tes preuves. "
                "Saurais-tu expliquer d'où vient ce chiffre en entretien ?",
            )

    lowered = unicodedata.normalize("NFC", line).lower().replace("\u2019", "'")
    cliche = next((c for c in _CLICHES if c in lowered), None)
    if cliche:
        yield CvRemark(
            kind=RemarkKind.CLICHE,
            excerpt=line,
            message=f"« {cliche} » se lit sur la plupart des CV. "
            "Quel exemple concret le montrerait ?",
        )
    adjectives = {m.group().lower() for m in _ADJECTIVES.finditer(line)}
    if len(adjectives) >= 2:
        yield CvRemark(
            kind=RemarkKind.ADJECTIFS,
            excerpt=line,
            message="Plusieurs qualités à la suite, sans fait derrière. "
            "Laquelle peux-tu illustrer par une réalisation ?",
        )


def _whole_cv(text: str, blocks: list[CvBlock]) -> Iterator[CvRemark]:
    if not blocks:
        return
    if "@" not in text:
        yield _global("Aucune adresse e-mail repérée : un recruteur doit pouvoir te répondre.")
    if not any(b.kind == BlockKind.SECTION for b in blocks):
        yield _global(
            "Aucun titre de partie repéré (Expérience, Formation...). Les logiciels de tri "
            "et les recruteurs s'en servent pour se repérer."
        )
    if any(unicodedata.category(c) == "So" and c not in "\u00a9\u00ae\u2605\u2606" for c in text):
        yield _global(
            "Ton CV contient des icônes ou des émojis. Le PDF les retire : "
            "certains logiciels de tri les lisent mal."
        )


def _global(message: str) -> CvRemark:
    return CvRemark(kind=RemarkKind.LISIBILITE, message=message)
