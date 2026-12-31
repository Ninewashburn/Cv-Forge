import type { EngineRequest, EngineResponse } from './protocol';

/**
 * Édition navigateur : exécute le backend Python de CVForge dans l'onglet.
 * Dans un worker, pour que l'interface reste fluide pendant le démarrage.
 * La base SQLite et les pièces jointes vivent dans /data, recopié dans le
 * stockage du navigateur (IndexedDB) après chaque requête.
 */

interface PyResult {
  toJs(): [number, string, Uint8Array<ArrayBuffer>];
  destroy(): void;
}
type Handle = (
  method: string,
  path: string,
  query: string,
  contentType: string,
  body: unknown,
) => Promise<PyResult>;

/** La petite partie de Pyodide utilisée ici. */
interface Pyodide {
  FS: {
    mkdirTree(path: string): void;
    mount(type: unknown, options: object, path: string): void;
    syncfs(fromStorage: boolean, done: (error: unknown) => void): void;
    filesystems: { IDBFS: unknown };
  };
  unpackArchive(content: ArrayBuffer, format: string, options: object): void;
  runPythonAsync(code: string): Promise<unknown>;
  toPy(value: unknown): unknown;
}

const ALREADY_OPEN =
  'CVForge est déjà ouvert dans un autre onglet. Ferme-le, puis recharge cette page : ' +
  "deux onglets en même temps écraseraient le travail l'un de l'autre.";
const START_FAILED =
  "CVForge n'a pas pu démarrer dans ce navigateur. Vérifie ta connexion, puis recharge la page.";
const SAVE_FAILED =
  "Le navigateur a refusé d'enregistrer. Son espace est peut-être plein : " +
  'enregistre une sauvegarde ZIP avant de fermer cette page.';

const base = new URL('engine/', self.name);
let python: Pyodide;

const ready = start();
ready.catch(() => undefined); // l'échec est renvoyé à chaque requête, pas perdu
let queue: Promise<unknown> = Promise.resolve();

// Une requête à la fois : SQLite et la copie vers le navigateur ne se croisent jamais.
addEventListener('message', ({ data }: MessageEvent<EngineRequest>) => {
  queue = queue.then(() => answer(data));
});

async function answer(request: EngineRequest): Promise<void> {
  let response: EngineResponse;
  try {
    const handle = await ready;
    const result = await handle(
      request.method,
      request.path,
      request.query,
      request.contentType,
      python.toPy(new Uint8Array(request.body)),
    );
    const [status, contentType, bytes] = result.toJs();
    result.destroy();
    await syncStorage(false);
    // slice() : copie indépendante, que l'on peut transférer sans la mémoire Python.
    response = { id: request.id, status, contentType, body: bytes.slice().buffer };
  } catch (error) {
    response = failure(request.id, error);
  }
  self.postMessage(response, { transfer: [response.body] });
}

async function start(): Promise<Handle> {
  await lockTab();
  try {
    const { loadPyodide } = await import(new URL('pyodide.mjs', base).href);
    // Le téléchargement des bibliothèques avance pendant que Python démarre.
    const [interpreter, archive] = await Promise.all([
      loadPyodide({ indexURL: base.href }) as Promise<Pyodide>,
      downloadPython(),
    ]);
    python = interpreter;
    python.unpackArchive(archive, 'zip', { extractDir: '/cvforge' });
    python.FS.mkdirTree('/data');
    python.FS.mount(python.FS.filesystems.IDBFS, {}, '/data');
    await syncStorage(true);
    return (await python.runPythonAsync(`
import sys
sys.path.insert(0, "/cvforge")
import web_bridge
async def handle(method, path, query, content_type, body):
    return await web_bridge.handle(method, path, query, content_type, bytes(body))
handle
`)) as Handle;
  } catch (error) {
    console.error(error);
    throw new Error(START_FAILED, { cause: error });
  }
}

/** Bibliothèques et backend, assemblés par backend/build_web.py. */
async function downloadPython(): Promise<ArrayBuffer> {
  const manifest = await fetch(new URL('manifest.json', base), { cache: 'no-cache' });
  const { python: name } = (await manifest.json()) as { python: string };
  const archive = await fetch(new URL(name, base));
  if (!archive.ok) throw new Error(`${name} : ${archive.status}`);
  return archive.arrayBuffer();
}

/** Réserve CVForge à cet onglet. Attend un peu : lors d'un rechargement,
 *  l'ancienne page met un instant à rendre la main. */
function lockTab(): Promise<void> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request('cvforge', { signal: AbortSignal.timeout(3000) }, () => {
        resolve();
        return new Promise<never>(() => undefined); // gardé jusqu'à la fermeture
      })
      .catch(() => reject(new Error(ALREADY_OPEN)));
  });
}

function syncStorage(fromStorage: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    python.FS.syncfs(fromStorage, (error) =>
      error ? reject(new Error(SAVE_FAILED, { cause: error })) : resolve(),
    );
  });
}

function failure(id: number, error: unknown): EngineResponse {
  const known = [ALREADY_OPEN, START_FAILED, SAVE_FAILED];
  const message = error instanceof Error && known.includes(error.message) ? error.message : null;
  const body = new TextEncoder().encode(JSON.stringify({ detail: message })).buffer;
  return { id, status: 503, contentType: 'application/json', body };
}
