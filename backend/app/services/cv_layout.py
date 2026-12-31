"""Mise en page d'un CV collé en texte brut : on repère sa structure, jamais plus.

Le texte de l'utilisateur est la source de vérité : ce module ne reformule rien
et n'ajoute rien. Il dit seulement « cette ligne est un titre », « celle-ci une
puce », pour que l'aperçu à l'écran et le PDF se ressemblent (les deux partent
d'ici). Seuls disparaissent les signes de mise en forme : tiret d'une puce,
parenthèses autour d'une date, tiret entre le nom et le titre.
"""

from __future__ import annotations

import re
import unicodedata

from app.schemas.cv import BlockKind, CvBlock

_BULLET = re.compile(
    r"^\s*(?:[-*\u2022\u00b7\u2013\u2014\u25aa\u25cf\u2023\u2043]|o(?=\s))\s*(?=\S)"
)
_CONTACT = re.compile(
    r"@|https?://|www\.|linkedin\.com|github\.com|(?:\+?\d[\s.\-]?){9,}", re.IGNORECASE
)
_NAME_SPLIT = re.compile(r"\s+[-|\u2013\u2014\u00b7]\s+")

_YEAR = r"(?:19|20)\d{2}"
_MONTH = (
    r"(?:janv(?:ier)?|f\u00e9v(?:rier)?|fevrier|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao\u00fbt|aout"
    r"|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d\u00e9c(?:embre)?|decembre)\.?"
)
_POINT = rf"(?:(?:{_MONTH}\s+|\d{{1,2}}/)?{_YEAR})"
_NOW = r"(?:aujourd'hui|aujourd\u2019hui|pr\u00e9sent|en cours|actuel(?:lement)?|ce jour)"
_PERIOD = rf"{_POINT}(?:\s*(?:-|\u2013|\u2014|/|\u00e0|au)\s*(?:{_POINT}|{_NOW}))?"
_DATE = rf"\(?(?P<date>(?:depuis\s+)?{_PERIOD})\)?"
_DASH = r"\-\u2013\u2014"
_DATE_END = re.compile(rf"^(?P<title>.+?)[\s,:|{_DASH}]*{_DATE}$", re.IGNORECASE)
_DATE_START = re.compile(rf"^{_DATE}\s*[:|{_DASH}]\s*(?P<title>.+)$", re.IGNORECASE)

# Premier mot (sans accent) des titres de sections courants. Miroir de
# SECTION_FIRST_WORDS dans text-highlight.ts : garder les deux identiques.
_SECTION_WORDS = {
    "experience", "experiences", "competence", "competences", "formation", "formations",
    "diplome", "diplomes", "langue", "langues", "profil", "resume", "contact",
    "coordonnees", "projet", "projets", "certification", "certifications", "interets",
    "centres", "loisirs", "activites", "references", "atouts", "savoir-etre", "savoir-faire",
}
_PARTICLES = {"de", "du", "da", "van", "von", "el"}
_MAX_ENTRY = 120
# En dessous, une ligne qui se termine sans point est une vraie fin de ligne,
# pas une phrase coupée par la largeur de la page (cas des PDF importés).
_WRAP_WIDTH = 60


def _plain(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def is_section(line: str) -> bool:
    title = line.strip().rstrip(":").strip()
    if not 3 <= len(title) <= 40 or title[-1] in ".;!?," or _CONTACT.search(title):
        return False
    words = _plain(title).split()
    if len(words) <= 4 and words[0] in _SECTION_WORDS:
        return True
    letters = [c for c in title if c.isalpha()]
    return len(letters) >= 5 and title == title.upper() and not any(c.isdigit() for c in title)


def _is_name(text: str) -> bool:
    words = text.split()
    return (
        1 < len(words) <= 5
        and not any(c.isdigit() for c in text)
        and not _CONTACT.search(text)
        and _plain(words[0]) not in _SECTION_WORDS | {"curriculum", "cv"}
        and all(w[0].isupper() or w.lower() in _PARTICLES for w in words)
    )


def layout(text: str) -> list[CvBlock]:
    """Découpe le texte en blocs typés, dans l'ordre exact du texte."""
    lines = text.replace("\r\n", "\n").split("\n")
    blocks: list[CvBlock] = []
    in_header = True  # tout ce qui précède le premier titre de section
    previous_raw = ""

    def add(kind: BlockKind, content: str, aside: str = "") -> None:
        blocks.append(CvBlock(kind=kind, text=content.strip(), aside=aside.strip()))

    for index, raw in enumerate(lines):
        line = raw.strip()
        if not line:
            previous_raw = ""
            continue
        if not blocks and _add_identity(line, add):
            previous_raw = raw
            continue
        if is_section(line):
            in_header = False
            add(BlockKind.SECTION, line.rstrip(":"))
        elif bullet := _BULLET.match(raw):
            add(BlockKind.BULLET, raw[bullet.end():])
        elif _continues(line, previous_raw, blocks):
            blocks[-1].text += f" {line}"
        elif in_header:
            _add_header_line(line, blocks, add)
        elif dated := _dated(line):
            add(BlockKind.ENTRY, *dated)
        elif _is_undated_entry(line, blocks[-1:]) and _next_is_bullet(lines, index):
            add(BlockKind.ENTRY, line)
        else:
            add(BlockKind.TEXT, line)
        previous_raw = raw
    return blocks


def _add_identity(line: str, add) -> bool:
    """Première ligne : « Prénom Nom », éventuellement suivie du métier."""
    parts = _NAME_SPLIT.split(line, maxsplit=1)
    if not _is_name(parts[0]):
        return False
    add(BlockKind.NAME, parts[0])
    if len(parts) == 2:
        kind = BlockKind.CONTACT if _CONTACT.search(parts[1]) else BlockKind.HEADLINE
        add(kind, parts[1])
    return True


def _add_header_line(line: str, blocks: list[CvBlock], add) -> None:
    kinds = [b.kind for b in blocks]
    links = BlockKind.CONTACT in kinds and re.search(r"[|\u00b7]", line)
    if _CONTACT.search(line) or links:
        add(BlockKind.CONTACT, line)
    elif kinds == [BlockKind.NAME] and len(line) <= 90:
        add(BlockKind.HEADLINE, line)
    else:
        add(BlockKind.TEXT, line)


def _dated(line: str) -> tuple[str, str] | None:
    if len(line) > _MAX_ENTRY:
        return None
    match = _DATE_END.match(line) or _DATE_START.match(line)
    if not match:
        return None
    title, date = match["title"], match["date"]
    # « Auvergne » suivi de « Juin 2025 » collé par l'extraction PDF : accepté.
    # Une date qui commencerait au milieu d'un mot en minuscules : refusée.
    if title[-1].isalpha() and date[0].islower() and not line[len(title):][0].isspace():
        return None
    return title, date


def _is_undated_entry(line: str, previous: list[CvBlock]) -> bool:
    """Intitulé sans date, juste avant ses puces. La ligne « Lyon, CDI » placée
    sous un intitulé n'en est pas un, ni « Langages : Java, PHP »."""
    follows_entry = bool(previous) and previous[0].kind == BlockKind.ENTRY
    return len(line) <= _MAX_ENTRY and ":" not in line and line[-1] != "." and not follows_entry


def _continues(line: str, previous_raw: str, blocks: list[CvBlock]) -> bool:
    """Phrase coupée en deux par la largeur de page du PDF d'origine."""
    return (
        bool(blocks)
        and blocks[-1].kind in (BlockKind.BULLET, BlockKind.TEXT)
        and len(previous_raw.strip()) >= _WRAP_WIDTH
        and previous_raw.strip()[-1] not in ".;:!?"
        and line[0].islower()
    )


def _next_is_bullet(lines: list[str], index: int) -> bool:
    following = next((raw for raw in lines[index + 1:] if raw.strip()), "")
    return bool(_BULLET.match(following))
