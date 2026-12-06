const CACHE_NAME = 'cancionero-cache-v15';
const LEGACY_CACHE_NAMES = ['cancionero-cache-v10'];
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './js/peerjs.min.js',
  './js/chord-model.js',
  './js/key-detector.js',
  './js/song-adapter.js',
  './js/song-document.js',
  './js/catalog-order.js',
  './js/catalog-assignment.js',
  './js/offline-song-store.js',
  './js/song-list-state.js',
  './director-fix.js'
];

const DIRECTOR_FIX_TAG = '<script src="./director-fix.js"></script>';

async function fetchWithTimeout(request, timeoutMs = 2500) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function isValidAppShellResponse(response) {
  if (!response || response.status !== 200) return false;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return false;
  try {
    return new URL(response.url).origin === self.location.origin;
  } catch (_) {
    return false;
  }
}

async function injectDirectorFix(response) {
  if (!response || !response.ok) return response;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  const html = await response.text();
  if (html.includes('director-fix.js')) return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  });

  const patchedHtml = html.replace(/<\/body>/i, `${DIRECTOR_FIX_TAG}\n</body>`);
  return new Response(patchedHtml, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  });
}

// Instalación: precargamos los recursos necesarios para que la PWA siga
// funcionando sin conexión. El index queda cacheado ya con el hotfix.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([
      './manifest.json',
      './js/peerjs.min.js',
      './js/chord-model.js',
      './js/key-detector.js',
      './js/song-adapter.js',
      './js/song-document.js',
  './js/catalog-order.js',
      './js/catalog-assignment.js',
      './js/offline-song-store.js',
      './js/song-list-state.js',
      './director-fix.js'
    ]);

    const indexResponse = await fetchWithTimeout(new Request(new URL('./index.html', self.registration.scope).href, { cache: 'no-store' }), 5000);
    if (!isValidAppShellResponse(indexResponse)) throw new Error('No se pudo validar la página principal durante la actualización.');
    const patchedIndex = await injectDirectorFix(indexResponse);
    await cache.put('./index.html', patchedIndex.clone());
    await cache.put('./', patchedIndex.clone());

    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => Promise.all(
      cacheNames
        .filter((cacheName) =>
          cacheName.startsWith('cancionero-cache-') ||
          LEGACY_CACHE_NAMES.includes(cacheName)
        )
        .filter((cacheName) => cacheName !== CACHE_NAME)
        .map((cacheName) => caches.delete(cacheName))
    ))
  );
  self.clients.claim();
});

// Navegación / index.html: red primero para que una nueva versión publicada
// no quede atrapada en una copia antigua del Service Worker. Si no hay red,
// usamos la copia almacenada para conservar el funcionamiento offline.
//
// Recursos estáticos: caché primero + actualización en segundo plano.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  const isNavigation = request.mode === 'navigate';
  const isAppShell = requestUrl.pathname.endsWith('/index.html');
  const isAuditPage = requestUrl.pathname.endsWith('/auditoria-produccion.html');
  const isMigrationSimulation = requestUrl.pathname.endsWith('/simulacion-migracion.html');
  const isMigrationTool = requestUrl.pathname.endsWith('/migracion-oficial.html');

  // Las herramientas independientes de auditoría/simulación no deben recibir el App Shell de la PWA.
  if (isAuditPage || isMigrationSimulation || isMigrationTool) {
    event.respondWith(fetch(request));
    return;
  }

  if (isNavigation || isAppShell) {
    event.respondWith(
      fetchWithTimeout(request, 2500)
        .then(async (networkResponse) => {
          if (!isValidAppShellResponse(networkResponse)) throw new Error('La red no devolvió el App Shell del mismo origen.');
          const patchedResponse = await injectDirectorFix(networkResponse);
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) =>
              Promise.all([
                cache.put(request, patchedResponse.clone()),
                cache.put('./index.html', patchedResponse.clone()),
                cache.put('./', patchedResponse.clone())
              ])
            )
          );
          return patchedResponse;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(request) || await caches.match('./index.html') || await caches.match('./');
          if (cachedResponse) return cachedResponse;
          return new Response('Cancionero no está disponible todavía sin conexión. Conéctate una vez para guardar la aplicación.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) =>
                cache.put(request, networkResponse.clone())
              )
            );
          }
          return networkResponse;
        })
        .catch(() => undefined);

      return cachedResponse || fetchPromise;
    })
  );
});
