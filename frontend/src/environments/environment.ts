/**
 * Configuration d'environnement.
 *
 * `apiBaseUrl = '/api'` fonctionne dans tous les modes :
 * - dev : `ng serve` (4200) proxifie `/api` vers `localhost:8000` (proxy.conf.json) ;
 * - application locale : FastAPI sert le build Angular ET l'API sur la même origine ;
 * - édition navigateur (`environment.web.ts`) : les appels sont traités dans l'onglet.
 * Aucune URL absolue en dur - jamais d'appel réseau vers l'extérieur.
 */
export const environment = {
  production: false,
  apiBaseUrl: '/api',
  /** Vrai dans l'édition navigateur : pas de serveur, Python tourne dans l'onglet. */
  inBrowser: false,
};
