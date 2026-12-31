import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AppStatus } from '../app-status';
import type { EngineRequest, EngineResponse } from './protocol';

/** Dialogue avec le worker : une promesse par requête, retrouvée par son numéro. */
@Injectable({ providedIn: 'root' })
export class BrowserEngine {
  private readonly pending = new Map<number, (response: EngineResponse) => void>();
  private readonly worker: Worker;
  private readonly status = inject(AppStatus);
  private nextId = 0;

  constructor() {
    // Le nom transmet l'adresse de la page : le worker y trouve le dossier engine/.
    this.worker = new Worker(new URL('./engine.worker', import.meta.url), {
      type: 'module',
      name: document.baseURI,
    });
    this.worker.onmessage = ({ data }: MessageEvent<EngineResponse>) => {
      if (this.status.preparing()) {
        this.status.preparing.set(false);
        // Après le démarrage seulement, pour ne pas lui disputer la connexion.
        void navigator.serviceWorker?.register('sw.js').catch(() => undefined);
      }
      this.pending.get(data.id)?.(data);
      this.pending.delete(data.id);
    };
    // Demande au navigateur de ne pas effacer les données s'il manque de place.
    void navigator.storage?.persist?.();
  }

  async send(req: HttpRequest<unknown>): Promise<EngineResponse> {
    // Response sait encoder JSON comme formulaire avec fichier, en-tête compris.
    const encoded = new Response(req.serializeBody());
    const contentType =
      req.body instanceof FormData
        ? (encoded.headers.get('content-type') ?? '')
        : 'application/json';
    const message: EngineRequest = {
      id: this.nextId++,
      method: req.method,
      path: req.url,
      query: req.params.toString(),
      contentType,
      body: await encoded.arrayBuffer(),
    };
    return new Promise((resolve) => {
      this.pending.set(message.id, resolve);
      this.worker.postMessage(message, [message.body]);
    });
  }
}

/** Édition navigateur : les appels /api vont au Python de l'onglet, pas au réseau. */
export const browserEngineInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBaseUrl)) return next(req);
  const engine = inject(BrowserEngine);
  return from(engine.send(req).then((response) => toHttpEvent(req, response))) as Observable<
    HttpEvent<unknown>
  >;
};

/** Traduit la réponse comme HttpClient l'aurait fait ; lève HttpErrorResponse si échec. */
export function toHttpEvent(
  req: HttpRequest<unknown>,
  { status, contentType, body }: EngineResponse,
): HttpResponse<unknown> {
  const url = req.urlWithParams;
  if (status >= 400) {
    throw new HttpErrorResponse({ status, url, error: parseJson(body) });
  }
  const content =
    req.responseType === 'blob' ? new Blob([body], { type: contentType }) : parseJson(body);
  return new HttpResponse({ status, url, body: content });
}

function parseJson(body: ArrayBuffer): unknown {
  return body.byteLength ? JSON.parse(new TextDecoder().decode(body)) : null;
}
