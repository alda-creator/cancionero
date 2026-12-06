const fs = require('fs');
const assert = require('assert');

const index = fs.readFileSync('index.html', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');

for (const key of [
  'church_songs',
  'church_song_set',
  'church_notation',
  'church_firestore_pending_sync_v1',
  'church_song_set_transpose_v1',
  'church_song_set_sequences_v1'
]) {
  assert(index.includes(key), `Falta la clave local de producción: ${key}`);
}
assert(!index.includes('cancionero_lab_'), 'Producción no debe usar claves locales del laboratorio');
assert(index.includes('projectId: "cancionero-iglesia-7560f"'));
assert(index.includes("const USE_ANONYMOUS_FIREBASE_AUTH = firebaseConfig.projectId === 'cancionero-pruebas'"));

assert(serviceWorker.includes("const CACHE_NAME = 'cancionero-cache-v13'"));
assert(serviceWorker.includes("const LEGACY_CACHE_NAMES = ['cancionero-cache-v10']"));
assert(serviceWorker.includes("cacheName.startsWith('cancionero-cache-')"));
assert(!serviceWorker.includes("cancionero-lab-cache-"));


assert(index.includes('function readCachedSongsForMiSet()'));
assert(index.includes('const cachedSetSongs = readCachedSongsForMiSet()'));
assert(!index.includes('cleanedSetIds'));
assert(index.includes('window.CancioneroCatalogOrder.adjacentFilter(currentCatalogFilter, direction)'));
assert(index.includes('editor-catalog-assignment'));
assert(index.includes('function updateCatalogNumberLimit()'));
assert(index.includes('function returnAfterSongSave()'));
assert(index.includes('saveSongInFlight'));
assert(index.includes('await queueFirestoreSync({ type: \'set\', firestoreId, data: songData })'));
assert(index.includes('function readCachedSongsForMiSet()'));
assert(index.includes("loadLocalSongs();\n    if (!songsCollection || !navigator.onLine)"));
assert(index.includes('data-row-split-id'));
assert(index.includes('const draft = ensureStructuredDraft();\n    if (!draft || !window.ChordModel'));
assert(index.includes('v1.3.34 · División contextual corregida'));
assert(index.includes("navigator.serviceWorker.addEventListener('controllerchange'"));
assert(serviceWorker.includes('fetchWithTimeout(request, timeoutMs = 2500)'));
assert(serviceWorker.includes('isValidAppShellResponse(networkResponse)'));
assert(serviceWorker.includes("cache.put('./index.html', patchedResponse.clone())"));
assert(!index.includes('cancionero_lab_'));
assert(!index.includes('himnoteca-importer.js'));
assert(!index.includes('offline-song-store.js'));
assert(!index.includes('migracion-oficial.html'));
assert(!index.includes('auditoria-produccion.html'));
assert(!index.includes('simulacion-migracion.html'));
assert(!serviceWorker.includes('cancionero-lab-cache-'));

console.log('Production Firebase, storage isolation, protected Mi Set, catalog tools exclusion and v1.5.1 checks passed.');
