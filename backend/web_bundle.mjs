// Assemble bibliothèques et backend en une seule archive, déjà compilée.
// Appelé par build_web.py : node web_bundle.mjs <moteur> <sources> <archive>
//
// Dans l'onglet, traduire le code Python à chaque ouverture prenait près de
// 3 secondes. On le fait ici une fois, avec le même Python (Pyodide sous Node),
// et seulement pour les modules réellement chargés au démarrage.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [engine, sources, output] = process.argv.slice(2);
const { loadPyodide } = await import(pathToFileURL(join(engine, 'pyodide.mjs')).href);
const python = await loadPyodide({ indexURL: engine });

for (const name of readdirSync(sources)) {
  const content = new Uint8Array(readFileSync(join(sources, name)));
  python.unpackArchive(content, 'zip', { extractDir: '/cvforge' });
}

const archive = await python.runPythonAsync(`
import importlib.util, io, os, py_compile, sys, zipfile

ROOT = "/cvforge"
sys.path.insert(0, ROOT)
os.makedirs("/data", exist_ok=True)
import web_bridge  # démarre l'application : charge tout ce qui sert au lancement

# Les plus lourdes : on retire leur documentation et leur source une fois compilées.
# Liste explicite, car certaines bibliothèques (anyio) relisent leur propre source.
LIGHTENED = tuple(f"{ROOT}/{name}/" for name in ("sqlalchemy", "fontTools", "pydantic", "pypdf", "fpdf"))
for module in list(sys.modules.values()):
    path = getattr(module, "__file__", None) or ""
    if not path.startswith(ROOT) or not path.endswith(".py"):
        continue
    lightened = path.startswith(LIGHTENED)
    py_compile.compile(
        path,
        optimize=2 if lightened else 0,
        cfile=importlib.util.cache_from_source(path),
        invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH,
    )
    if lightened:
        open(path, "w").close()  # le fichier doit exister, mais n'est plus jamais lu

buffer = io.BytesIO()
with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for folder, _, files in sorted(os.walk(ROOT)):
        for name in sorted(files):
            if not name.endswith((".pyi", ".c", ".pyx")) and "/tests" not in folder:
                path = os.path.join(folder, name)
                # Date fixe : même code, même archive, donc même empreinte.
                info = zipfile.ZipInfo(os.path.relpath(path, ROOT), (2020, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                archive.writestr(info, open(path, "rb").read())
buffer.getvalue()
`);
const content = archive.toJs();

// Contrôle : un Python neuf doit démarrer et répondre avec cette archive seule.
const check = await loadPyodide({ indexURL: engine });
check.unpackArchive(content, 'zip', { extractDir: '/cvforge' });
const status = await check.runPythonAsync(`
import os, sys
sys.path.insert(0, "/cvforge")
os.makedirs("/data", exist_ok=True)
import web_bridge
(await web_bridge.handle("GET", "/api/profile", "", "application/json", b""))[0]
`);
if (status !== 200) throw new Error(`L'archive ne démarre pas (réponse ${status}).`);

writeFileSync(output, content);
