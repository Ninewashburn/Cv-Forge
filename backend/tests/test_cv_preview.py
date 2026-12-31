"""Mise en page et relecture du CV : rien ne se perd, rien ne s'invente."""

import re

import pytest

from app.services import cv_layout, pdf_service

CV = """Łukasz Kováč - Développeur Fullstack
Caen · lukasz@mail.fr · 06 12 34 56 78

EXPÉRIENCE
Développeur fullstack - Atelier Numérique (2023-2026)
- API REST en Spring Boot, base PostgreSQL
- Budget suivi : 10 000 €

Développeur junior - WebFabrik (mars 2022 - juin 2023)
Lyon, CDD
- Corrections de bugs

Compétences
Langages : Java, PHP

FORMATION
2022 : Titre professionnel CDA"""


def _words(text: str) -> list[str]:
    return sorted(re.findall(r"\w+", text))


def _kinds(text: str) -> list[tuple[str, str, str]]:
    return [(b.kind.value, b.text, b.aside) for b in cv_layout.layout(text)]


# ------------------------------------------------------------- mise en page

def test_layout_recognises_the_structure():
    assert _kinds(CV) == [
        ("name", "Łukasz Kováč", ""),
        ("headline", "Développeur Fullstack", ""),
        ("contact", "Caen · lukasz@mail.fr · 06 12 34 56 78", ""),
        ("section", "EXPÉRIENCE", ""),
        ("entry", "Développeur fullstack - Atelier Numérique", "2023-2026"),
        ("bullet", "API REST en Spring Boot, base PostgreSQL", ""),
        ("bullet", "Budget suivi : 10 000 €", ""),
        ("entry", "Développeur junior - WebFabrik", "mars 2022 - juin 2023"),
        ("text", "Lyon, CDD", ""),
        ("bullet", "Corrections de bugs", ""),
        ("section", "Compétences", ""),
        ("text", "Langages : Java, PHP", ""),
        ("section", "FORMATION", ""),
        ("entry", "Titre professionnel CDA", "2022"),
    ]


def test_layout_never_loses_or_adds_a_word():
    rendered = " ".join(f"{b.text} {b.aside}" for b in cv_layout.layout(CV))
    assert _words(rendered) == _words(CV)


def test_date_glued_by_pdf_import_does_not_cut_a_word():
    text = "EXPÉRIENCE\nDéveloppeur - URSSAF AuvergneJuin 2025 - Novembre 2025"
    assert _kinds(text)[1] == (
        "entry", "Développeur - URSSAF Auvergne", "Juin 2025 - Novembre 2025"
    )


def test_line_cut_by_page_width_is_joined():
    text = (
        "PROFIL\nDéveloppeur attaché aux tests, à la clarté du code et surtout à la\n"
        "qualité des livraisons."
    )
    assert len(cv_layout.layout(text)) == 2


@pytest.mark.parametrize("text", ["", "\n\n", "x", "EXPÉRIENCE", "- seule puce"])
def test_layout_and_pdf_survive_odd_texts(text):
    cv_layout.layout(text)
    assert pdf_service.render_cv(text).startswith(b"%PDF")


# --------------------------------------------------------------------- PDF

def _pdf_text(client, text: str) -> str:
    offer = client.post("/api/offers", json={"raw_text": "Développeur Angular"}).json()
    variant = client.post(
        f"/api/offers/{offer['id']}/variants", json={"adapted_text": text}
    ).json()
    pdf = client.get(f"/api/variants/{variant['id']}/pdf")
    assert pdf.status_code == 200
    extracted = client.post(
        "/api/extract", files={"file": ("cv.pdf", pdf.content, "application/pdf")}
    )
    return extracted.json()["text"]


def test_pdf_keeps_every_word_and_every_accent(client):
    assert _words(_pdf_text(client, CV)) == _words(CV)


def test_pdf_removes_emojis_but_keeps_the_rest(client):
    text = _pdf_text(client, "\U0001f4e7 lukasz@mail.fr\nCœur de métier")
    assert "lukasz@mail.fr" in text
    assert "Cœur de métier" in text


def test_pdf_refuses_to_damage_a_name(client):
    offer = client.post("/api/offers", json={"raw_text": "Développeur Angular"}).json()
    variant = client.post(
        f"/api/offers/{offer['id']}/variants", json={"adapted_text": "\u738b\u5c0f\u660e"}
    ).json()
    response = client.get(f"/api/variants/{variant['id']}/pdf")
    assert response.status_code == 422
    assert "\u738b" in response.json()["detail"]


# ---------------------------------------------------------------- relecture

def _remarks(client, text: str) -> list[tuple[str, str]]:
    response = client.post("/api/cv/preview", json={"text": text})
    assert response.status_code == 200
    return [(r["kind"], r["excerpt"]) for r in response.json()["remarks"]]


def test_a_factual_cv_gets_no_remark(client):
    assert _remarks(client, CV.replace("- Budget suivi : 10 000 €\n", "")) == []


@pytest.mark.parametrize(
    ("line", "kind"),
    [
        ("Angular 80 %", "niveau"),
        ("Anglais : 4/5", "niveau"),
        ("- Délais réduits de 30 %", "chiffre"),
        ("- Budget de 10 000 €", "chiffre"),
        ("Passionnée par le numérique", "cliche"),
        ("Dynamique, motivée et rigoureuse", "adjectifs"),
    ],
)
def test_review_spots_what_a_recruiter_will_not_believe(client, line, kind):
    remarks = _remarks(client, f"a@mail.fr\nPROFIL\n{line}")
    assert [k for k, _ in remarks] == [kind]


def test_a_figure_backed_by_a_proof_is_accepted(client):
    text = "a@mail.fr\nPROFIL\n- Délais réduits de 30 %"
    client.post(
        "/api/proofs", json={"type": "note", "title": "Délais", "content": "30 % mesurés"}
    )
    assert _remarks(client, text) == []


# --------------------------------------------------- brouillon et versions

def test_draft_is_kept_between_sessions(client):
    assert client.get("/api/draft").json()["cv_text"] == ""
    draft = {"offer_text": "o", "cv_text": "c", "linkedin_text": "", "adapted_text": "a"}
    assert client.put("/api/draft", json=draft).status_code == 204
    assert client.get("/api/draft").json() == draft


def test_variant_remembers_confirmed_additions_and_their_proof(client):
    offer = client.post("/api/offers", json={"raw_text": "Développeur Docker"}).json()
    proof = client.post("/api/proofs", json={"type": "note", "title": "Docker"}).json()
    body = {
        "adapted_text": "Docker et Kubernetes",
        "additions": [{"text": "Docker", "proof_id": proof["id"]}, {"text": "Kubernetes"}],
    }
    variant = client.post(f"/api/offers/{offer['id']}/variants", json=body).json()
    assert [(s["text"], s["source_proof_ids"]) for s in variant["sentences"]] == [
        ("Docker", [proof["id"]]),
        ("Kubernetes", []),
    ]
    assert "sans preuve" in variant["sentences"][1]["reason"]


def test_a_corrected_cv_does_not_erase_the_one_already_sent(client):
    offer = client.post("/api/offers", json={"raw_text": "Développeur Docker"}).json()
    url = f"/api/offers/{offer['id']}/variants"
    first = client.post(url, json={"adapted_text": "Version 1"}).json()
    application = client.post(
        "/api/applications", json={"offer_id": offer["id"], "variant_id": first["id"]}
    ).json()
    second = client.post(url, json={"adapted_text": "Version 2"}).json()
    updated = client.patch(
        f"/api/applications/{application['id']}", json={"variant_id": second["id"]}
    ).json()
    assert updated["variant_id"] == second["id"]
    assert [v["adapted_text"] for v in client.get(url).json()] == ["Version 1", "Version 2"]
