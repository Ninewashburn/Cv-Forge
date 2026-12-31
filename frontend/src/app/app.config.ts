import { ApplicationConfig, ErrorHandler, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { healthInterceptor, VisibleErrorHandler } from './core/app-status';
import { browserEngineInterceptor } from './core/browser-engine/browser-engine.interceptor';

/** Édition navigateur : Python dans l'onglet, et adresses en #/atelier pour
 *  fonctionner dans n'importe quel dossier d'un hébergement statique. */
const inBrowser = environment.inBrowser;

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), ...(inBrowser ? [withHashLocation()] : [])),
    // Intercepteur : détecte un serveur local arrêté. ErrorHandler : aucune
    // erreur ne reste enfouie dans la console (bandeau visible).
    provideHttpClient(
      withFetch(),
      withInterceptors([healthInterceptor, ...(inBrowser ? [browserEngineInterceptor] : [])]),
    ),
    { provide: ErrorHandler, useClass: VisibleErrorHandler },
  ],
};
