"""Export PDF - fpdf2, mis en page mais facile à lire pour les logiciels de tri.

Une seule colonne, du vrai texte, les caractères d'origine : la police Inter
est embarquée et couvre les alphabets latin (Łukasz, Nguyễn...), grec et
cyrillique. Aucune dépendance système, aucun réseau.
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from fontTools.ttLib import TTFont
from fpdf import FPDF
from fpdf.enums import XPos, YPos
from sqlalchemy.orm import Session

from app.schemas.cv import BlockKind, CvBlock
from app.services import cv_layout
from app.services.offer_service import get_offer
from app.services.variant_service import get_variant

_FONTS = Path(__file__).resolve().parents[1] / "assets" / "fonts"
_REGULAR = _FONTS / "Inter-400Regular.ttf"
_SEMIBOLD = _FONTS / "Inter-600SemiBold.ttf"

_INK = (29, 34, 38)
_GREY = (86, 96, 106)
_RULE = (190, 197, 203)
_MARGIN = 19
_BULLET_INDENT = 4.5


class UnsupportedTextError(ValueError):
    """Le texte contient des lettres que le PDF ne sait pas écrire."""


@lru_cache(maxsize=1)
def _known_characters() -> frozenset[int]:
    return frozenset(TTFont(_REGULAR, lazy=True).getBestCmap())


def _printable(text: str) -> str:
    """Retire les émojis et icônes, mais jamais une lettre en silence : mieux
    vaut refuser l'export que d'envoyer un nom abîmé à un recruteur."""
    text = unicodedata.normalize("NFC", text).replace("\t", " ")
    unknown = {c for c in text if c != "\n" and ord(c) not in _known_characters()}
    letters = sorted(c for c in unknown if unicodedata.category(c)[0] in "LN")
    if letters:
        raise UnsupportedTextError(
            f"Le PDF ne sait pas encore écrire ces caractères : {' '.join(letters[:10])}. "
            "Écris-les en alphabet latin, puis relance le téléchargement."
        )
    return "".join(c for c in text if c not in unknown)


def _filename(title: str) -> str:
    ascii_title = unicodedata.normalize("NFD", title).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^A-Za-z0-9]+", "-", ascii_title).strip("-")[:60]
    return f"cv-adapte-{slug or 'offre'}.pdf"


def variant_pdf(session: Session, variant_id: str) -> tuple[bytes, str]:
    """PDF du texte « après » validé. Retourne (contenu, nom de fichier)."""
    variant = get_variant(session, variant_id)
    offer = get_offer(session, variant.offer_id)
    return render_cv(variant.adapted_text or ""), _filename(offer.title)


def render_cv(text: str) -> bytes:
    blocks = cv_layout.layout(_printable(text))
    pdf = FPDF(format="A4")
    pdf.set_margins(_MARGIN, 17, _MARGIN)
    pdf.set_auto_page_break(True, margin=15)
    pdf.add_font("Inter", "", _REGULAR)
    pdf.add_font("Inter", "B", _SEMIBOLD)
    name = next((b.text for b in blocks if b.kind == BlockKind.NAME), "")
    pdf.set_title(f"CV {name}".strip())
    pdf.set_lang("fr-FR")
    pdf.add_page()
    for index, block in enumerate(blocks):
        _keep_with_next(pdf, block, blocks[index + 1:index + 2])
        _DRAW[block.kind](pdf, block)
    return bytes(pdf.output())


def _keep_with_next(pdf: FPDF, block: CvBlock, following: list[CvBlock]) -> None:
    """Un titre ne reste jamais seul en bas de page."""
    if block.kind in (BlockKind.SECTION, BlockKind.ENTRY) and following:
        needed = 24 if block.kind == BlockKind.SECTION else 13
        if pdf.will_page_break(needed):
            pdf.add_page()


def _paragraph(pdf: FPDF, text: str, *, size: float, height: float, style: str = "",
               color: tuple[int, int, int] = _INK, width: float = 0) -> None:
    pdf.set_font("Inter", style, size)
    pdf.set_text_color(*color)
    pdf.multi_cell(width, height, text, align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def _name(pdf: FPDF, block: CvBlock) -> None:
    _paragraph(pdf, block.text, size=22, height=10, style="B")


def _headline(pdf: FPDF, block: CvBlock) -> None:
    _paragraph(pdf, block.text, size=12.5, height=6.5)
    pdf.ln(0.8)


def _contact(pdf: FPDF, block: CvBlock) -> None:
    _paragraph(pdf, block.text, size=9.5, height=5, color=_GREY)


def _section(pdf: FPDF, block: CvBlock) -> None:
    pdf.ln(5.5)
    _paragraph(pdf, block.text, size=12, height=6, style="B")
    pdf.set_draw_color(*_RULE)
    pdf.set_line_width(0.25)
    y = pdf.get_y() + 0.6
    pdf.line(_MARGIN, y, pdf.w - _MARGIN, y)
    pdf.ln(2.2)


def _entry(pdf: FPDF, block: CvBlock) -> None:
    pdf.ln(1.6)
    top = pdf.get_y()
    aside_width = 0.0
    if block.aside:
        pdf.set_font("Inter", "", 9.5)
        aside_width = pdf.get_string_width(block.aside) + 4
    _paragraph(pdf, block.text, size=10.5, height=5.4, style="B", width=pdf.epw - aside_width)
    if block.aside:
        bottom = pdf.get_y()
        pdf.set_font("Inter", "", 9.5)
        pdf.set_text_color(*_GREY)
        pdf.set_xy(pdf.w - _MARGIN - aside_width, top)
        pdf.cell(aside_width, 5.4, block.aside, align="R")
        pdf.set_xy(_MARGIN, bottom)
    pdf.ln(0.5)


def _bullet(pdf: FPDF, block: CvBlock) -> None:
    if pdf.will_page_break(5.2):
        pdf.add_page()
    pdf.set_font("Inter", "", 10)
    pdf.set_text_color(*_GREY)
    pdf.cell(_BULLET_INDENT, 5.2, "\u2022")
    pdf.set_left_margin(_MARGIN + _BULLET_INDENT)
    _paragraph(pdf, block.text, size=10, height=5.2)
    pdf.set_left_margin(_MARGIN)
    pdf.set_x(_MARGIN)
    pdf.ln(0.4)


def _text(pdf: FPDF, block: CvBlock) -> None:
    _paragraph(pdf, block.text, size=10, height=5.2)
    pdf.ln(0.6)


_DRAW = {
    BlockKind.NAME: _name,
    BlockKind.HEADLINE: _headline,
    BlockKind.CONTACT: _contact,
    BlockKind.SECTION: _section,
    BlockKind.ENTRY: _entry,
    BlockKind.BULLET: _bullet,
    BlockKind.TEXT: _text,
}
