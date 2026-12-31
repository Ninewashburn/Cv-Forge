import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { describeError } from '../api/errors';
import { toHttpEvent } from './browser-engine.interceptor';

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).slice().buffer;
const get = new HttpRequest('GET', '/api/offers');

/** L'édition navigateur doit répondre exactement comme le serveur local. */
describe('toHttpEvent', () => {
  it('décode le JSON, accents compris', () => {
    const body = bytes('[{"title":"Développeur"}]');
    const event = toHttpEvent(get, { id: 1, status: 200, contentType: 'application/json', body });
    expect(event.body).toEqual([{ title: 'Développeur' }]);
  });

  it('accepte une réponse vide (suppression, restauration)', () => {
    const event = toHttpEvent(get, { id: 1, status: 204, contentType: '', body: bytes('') });
    expect(event.body).toBeNull();
  });

  it('rend un fichier quand un fichier est demandé', async () => {
    const pdf = new HttpRequest('GET', '/api/variants/1/pdf', { responseType: 'blob' });
    const event = toHttpEvent(pdf, {
      id: 1,
      status: 200,
      contentType: 'application/pdf',
      body: bytes('%PDF'),
    });
    expect((event.body as Blob).type).toBe('application/pdf');
  });

  it('garde la phrase du backend en cas d erreur', () => {
    const body = bytes('{"detail":"Ce PDF est illisible."}');
    let caught: unknown;
    try {
      toHttpEvent(get, { id: 1, status: 400, contentType: 'application/json', body });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(HttpErrorResponse);
    expect(describeError(caught, 'repli')).toBe('Ce PDF est illisible.');
  });
});
