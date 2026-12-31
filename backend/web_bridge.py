"""Pont entre le navigateur et l'application FastAPI (édition navigateur).

Dans cette édition il n'y a aucun serveur : Python tourne dans l'onglet grâce à
Pyodide (WebAssembly). Le worker Angular appelle ``handle()`` avec une requête,
qui traverse l'application FastAPI exactement comme si elle venait du réseau.
Routes, validation, services et base SQLite sont donc les mêmes que dans l'exe.
"""

from __future__ import annotations

import os

# Doit précéder l'import de l'application : resolve_data_dir() lit cette variable.
os.environ.setdefault("CVFORGE_DATA", "/data")

import anyio.to_thread


async def _run_inline(func, *args, **_options):
    """WebAssembly n'a pas de threads : FastAPI en ouvre un par route synchrone,
    on exécute donc la fonction directement. Sans risque ici : un seul
    utilisateur, et le worker traite les requêtes une par une."""
    return func(*args)


anyio.to_thread.run_sync = _run_inline

from app.core.db import run_migrations  # noqa: E402
from app.main import app  # noqa: E402

run_migrations()


async def handle(
    method: str, path: str, query: str, content_type: str, body: bytes
) -> tuple[int, str, bytes]:
    """Exécute une requête et renvoie (statut, type de contenu, corps)."""
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": query.encode(),
        "root_path": "",
        "client": ("navigateur", 0),
        "server": ("cvforge", 80),
        "headers": [(b"host", b"cvforge"), (b"content-type", content_type.encode())],
    }
    pending = [{"type": "http.request", "body": body, "more_body": False}]
    status, response_type, chunks = 500, "application/json", []

    async def receive() -> dict:
        return pending.pop() if pending else {"type": "http.disconnect"}

    async def send(message: dict) -> None:
        nonlocal status, response_type
        if message["type"] == "http.response.start":
            status = message["status"]
            headers = {k.lower(): v for k, v in message.get("headers", [])}
            response_type = headers.get(b"content-type", b"").decode()
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    try:
        await app(scope, receive, send)
    except Exception:
        # Starlette relève l'erreur APRÈS avoir envoyé la réponse 500 rédigée
        # dans main.py : on garde cette réponse, sinon on laisse remonter.
        if not chunks:
            raise
    return status, response_type, b"".join(chunks)
