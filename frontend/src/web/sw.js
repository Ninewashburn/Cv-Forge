// CVForge hors ligne : une copie du site est gardée sur l'appareil.
// VERSION et FILES sont remplis par backend/build_web.py.
const VERSION = 'cvforge-__VERSION__';
const FILES = ['__FILES__'];
const PREFIX = 'cvforge-';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' })))),
  );
});

// La nouvelle version ne prend la main qu'une fois l'ancienne fermée : jamais
// une page d'une version avec le moteur d'une autre.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(PREFIX) && name !== VERSION)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const page = event.request.mode === 'navigate';
  event.respondWith(
    caches
      .open(VERSION)
      .then((cache) => cache.match(page ? 'index.html' : event.request, { ignoreSearch: true }))
      .then((saved) => saved ?? fetch(event.request)),
  );
});
