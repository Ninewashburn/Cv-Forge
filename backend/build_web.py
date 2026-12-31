"""Construit l'édition navigateur de CVForge en une commande.

    python build_web.py

Résultat : frontend/dist/cvforge-web/browser/, un dossier de fichiers statiques
à déposer sur n'importe quel hébergement (GitHub Pages, Vercel...). Aucun
serveur Python nécessaire. Étapes : (1) récupère Pyodide et les bibliothèques,
(2) embarque le backend, (3) construit l'interface Angular.
"""

from __future__ import annotations

import io
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
FRONTEND = BACKEND.parent / "frontend"
ENGINE = FRONTEND / "web-engine"

# Versions figées : elles vont ensemble (Pyodide 314 = Python 3.14).
PYODIDE = "pyodide@314.0.8"
PYODIDE_FILES = (
    "pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm",
    "pyodide-lock.json", "python_stdlib.zip",
)
# Seule bibliothèque compilée : elle publie une version WebAssembly sur PyPI.
WASM_WHEELS = ("pydantic-core==2.50.5",)
PURE_WHEELS = (
    "pydantic==2.14.4", "typing-extensions==4.16.0", "typing-inspection==0.4.5",
    "annotated-types==0.9.0", "annotated-doc==0.0.7",
    "fastapi==0.170.9", "starlette==1.11.2", "opentelemetry-api==1.46.2",
    "anyio==4.17.0", "idna==3.22", "python-multipart==0.0.37",
    "sqlalchemy==2.1.10", "alembic==1.20.1", "mako==1.4.3",
    "fpdf2==2.9.0", "fonttools==4.69.1", "defusedxml==0.7.1", "pypdf==6.21.4",
)
MARKUPSAFE = "markupsafe==3.0.4"


def _run(cmd: list[str], cwd: Path) -> None:
    print(f"\n> {' '.join(cmd)}")
    subprocess.run(cmd, cwd=cwd, check=True)


def _pip_download(target: Path, *args: str) -> None:
    _run(
        [sys.executable, "-m", "pip", "download", "-q", "--no-deps", "-d", str(target), *args],
        cwd=BACKEND,
    )


def _fetch_pyodide(npm: str) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        _run([npm, "pack", PYODIDE, "--silent", "--pack-destination", tmp], cwd=Path(tmp))
        with tarfile.open(next(Path(tmp).glob("*.tgz"))) as archive:
            for name in PYODIDE_FILES:
                content = archive.extractfile(f"package/{name}")
                assert content is not None
                (ENGINE / name).write_bytes(content.read())


def _fetch_wheels() -> list[str]:
    wheels = ENGINE / "wheels"
    common = ("--only-binary=:all:", "--python-version", "3.14", "--platform")
    _pip_download(wheels, *common, "any", *PURE_WHEELS)
    _pip_download(wheels, *common, "pyemscripten_2026_0_wasm32", "--implementation", "cp",
                  "--abi", "cp314", *WASM_WHEELS)
    return sorted(path.name for path in wheels.glob("*.whl"))


def _pack_sources() -> None:
    """backend.zip : l'application, plus MarkupSafe en Python pur (sa version
    compilée n'existe pas pour le navigateur, le repli officiel suffit)."""
    with zipfile.ZipFile(ENGINE / "backend.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        archive.write(BACKEND / "web_bridge.py", "web_bridge.py")
        archive.write(BACKEND / "alembic.ini", "alembic.ini")
        for folder in ("app", "alembic"):
            for path in sorted((BACKEND / folder).rglob("*")):
                if path.is_file() and "__pycache__" not in path.parts:
                    archive.write(path, path.relative_to(BACKEND).as_posix())
        with tempfile.TemporaryDirectory() as tmp:
            _pip_download(Path(tmp), "--no-binary=:all:", MARKUPSAFE)
            source = next(Path(tmp).glob("*.tar.gz")).read_bytes()
        with tarfile.open(fileobj=io.BytesIO(source)) as sdist:
            for member in sdist.getmembers():
                if "/src/markupsafe/" in member.name and member.name.endswith(".py"):
                    content = sdist.extractfile(member)
                    assert content is not None
                    archive.writestr(f"markupsafe/{Path(member.name).name}", content.read())


def main() -> None:
    npm = shutil.which("npm")
    if npm is None:
        raise SystemExit("npm est introuvable : installe Node.js, puis relance.")
    if not (FRONTEND / "node_modules").is_dir():
        raise SystemExit(f"Lance d'abord : cd {FRONTEND} && npm install")

    shutil.rmtree(ENGINE, ignore_errors=True)
    (ENGINE / "wheels").mkdir(parents=True)
    _fetch_pyodide(npm)
    wheels = _fetch_wheels()
    _pack_sources()
    (ENGINE / "manifest.json").write_text(json.dumps({"wheels": wheels}), encoding="utf-8")

    _run([npm, "run", "build:web"], cwd=FRONTEND)
    print(f"\nÉdition navigateur prête : {FRONTEND / 'dist' / 'cvforge-web' / 'browser'}")


if __name__ == "__main__":
    main()
