"""Outils et assistance : lisibilité, relance, message, préparation d'entretien."""

import sqlite3
from pathlib import Path

from alembic.config import Config

from alembic import command
from app.core import db as core_db

BACKEND = Path(__file__).resolve().parents[1]

CV = """Łukasz Kováč
lukasz@mail.fr

EXPÉRIENCE
Développeur - Alpha (2021-2024)
- Applications Angular

FORMATION
CDA (2021)"""


def _checks(client, text: str) -> dict[str, bool]:
    response = client.post("/api/cv/readability", json={"text": text})
    assert response.status_code == 200
    return {c["label"]: c["passed"] for c in response.json()}


def _application(client) -> dict:
    offer = client.post("/api/offers", json={"raw_text": "Développeur Angular"}).json()
    return client.post("/api/applications", json={"offer_id": offer["id"]}).json()


def test_a_well_built_cv_passes_every_check(client):
    assert all(_checks(client, CV).values())


def test_checks_say_what_is_missing(client):
    checks = _checks(client, "développeur\nje code depuis longtemps")
    assert not checks["Parties reconnaissables"]
    assert not checks["Nom et e-mail en tête"]
    assert not checks["Expériences datées"]
    assert checks["Texte lisible par une machine"]


def test_a_very_long_cv_is_flagged(client):
    long_cv = CV + "\n- Une réalisation de plus" * 200
    assert not _checks(client, long_cv)["Longueur raisonnable"]


def test_unprintable_letters_are_explained(client):
    response = client.post("/api/cv/readability", json={"text": "\u738b"})
    assert response.status_code == 422
    assert "\u738b" in response.json()["detail"]


def test_application_file_is_kept(client):
    application = _application(client)
    assert application["remind_on"] is None
    assert application["interview"]["pitch"] == ""
    url = f"/api/applications/{application['id']}"
    client.patch(url, json={"remind_on": "2027-01-08", "message": "Bonjour"})
    client.patch(url, json={"interview": {"pitch": "Je suis développeur."}})
    saved = client.get(url).json()
    assert saved["remind_on"] == "2027-01-08"
    assert saved["message"] == "Bonjour"  # une mise à jour partielle n'efface rien
    assert saved["interview"]["pitch"] == "Je suis développeur."
    assert client.patch(url, json={"remind_on": None}).json()["remind_on"] is None


def test_message_prompt_forbids_inventing(client):
    offer = client.post("/api/offers", json={"raw_text": "Développeur Angular"}).json()
    response = client.post(
        f"/api/offers/{offer['id']}/copilot-prompt", json={"text": CV, "kind": "ecrire"}
    )
    prompt = response.json()["prompt"]
    assert "INTERDIT d'inventer" in prompt
    assert "Łukasz" in prompt


def test_applications_from_the_first_version_survive_the_update(tmp_path, monkeypatch):
    """Une base V1 avec une candidature passe au nouveau schéma sans rien perdre."""
    monkeypatch.setenv("CVFORGE_DATA", str(tmp_path))
    core_db.reset_engine()
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    command.upgrade(config, "4449d05f663e")
    with sqlite3.connect(tmp_path / "cvforge.db") as base:
        base.execute(
            "INSERT INTO offer (id, created_at, updated_at, title, company, raw_text, keywords,"
            " required_skills, optional_skills, responsibilities)"
            " VALUES ('o', '2026-07-01', '2026-07-01', 'Dev', '', 'x', '[]', '[]', '[]', '[]')"
        )
        base.execute(
            "INSERT INTO application (id, created_at, updated_at, offer_id, status, sent_at, notes)"
            " VALUES ('a', '2026-07-01', '2026-07-01', 'o', 'entretien', '2026-07-01', 'note')"
        )
    command.upgrade(config, "head")
    with sqlite3.connect(tmp_path / "cvforge.db") as base:
        row = base.execute(
            "SELECT status, notes, remind_on, message, interview FROM application"
        ).fetchone()
    assert row == ("entretien", "note", None, "", "{}")
