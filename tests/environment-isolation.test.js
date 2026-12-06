const fs = require('fs');
const assert = require('assert');

const index = fs.readFileSync('index.html', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const offlineStore = fs.readFileSync('js/offline-song-store.js', 'utf8');

for (const key of [
  'church_song_set',
  'church_notation',
  'church_song_set_transpose_v1',
  'church_song_set_sequences_v1'
]) {
  assert(index.includes(key), `Falta la preferencia local de producción: ${key}`);
}
for (const key of ['church_songs', 'church_firestore_pending_sync_v1']) {
  assert(offlineStore.includes(key), `Falta la clave heredada para migración: ${key}`);
}
assert(index.includes('window.CancioneroOfflineStore.initialize()'));
assert(index.includes('saveSongAndQueue'), 'El guardado debe persistir canción y cola en IndexedDB');
assert(!index.includes("localStorage.setItem('church_songs'"), 'El catálogo ya no debe escribirse en localStorage');
assert(!index.includes("localStorage.getItem('church_songs'"), 'El catálogo ya no debe leerse desde localStorage');
assert(offlineStore.includes('global.indexedDB.open(DB_NAME, DB_VERSION)'));
assert(offlineStore.includes('backupsPreserved: true'));
assert(!index.includes('cancionero_lab_'), 'Producción no debe usar claves locales del laboratorio');
assert(index.includes('projectId: "cancionero-iglesia-7560f"'));
assert(index.includes('GoogleAuthProvider'), 'Producción conserva el inicio de sesión Google');

assert(serviceWorker.includes("const CACHE_NAME = 'cancionero-cache-v15'"));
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
assert(index.includes("await queueFirestoreSync({ type: 'set', firestoreId, data: songData }, localSongData)"));
assert(index.includes('function readCachedSongsForMiSet()'));
assert(index.includes('await loadLocalSongs();'));
assert(index.includes('await ensureOfflineStoreReady();'));
assert(index.includes('await window.CancioneroOfflineStore.replaceSongs(songs)'));
assert(index.includes('data-row-split-id'));
assert(index.includes('const draft = ensureStructuredDraft();\n    if (!draft || !window.ChordModel'));
assert(index.includes('v1.5.2 · Guardado online sin duplicados'));
assert(index.includes("navigator.serviceWorker.addEventListener('controllerchange'"));
assert(serviceWorker.includes('fetchWithTimeout(request, timeoutMs = 2500)'));
assert(serviceWorker.includes('isValidAppShellResponse(networkResponse)'));
assert(serviceWorker.includes("cache.put('./index.html', patchedResponse.clone())"));
assert(!index.includes('cancionero_lab_'));
assert(!index.includes('himnoteca-importer.js'));
assert(index.includes('./js/offline-song-store.js'));
assert(index.includes('./js/song-list-state.js'));
assert(serviceWorker.includes('./js/song-list-state.js'));
assert(index.includes('CancioneroSongListState.upsert(songs, localSongData, firestoreId)'));
assert(!index.includes('migracion-oficial.html'));
assert(!index.includes('auditoria-produccion.html'));
assert(!index.includes('simulacion-migracion.html'));
assert(!serviceWorker.includes('cancionero-lab-cache-'));


for (const path of [
  'auditoria-produccion.html',
  'simulacion-migracion.html',
  'migracion-oficial.html',
  'data/manifiesto-migracion-oficial-686.json'
]) {
  assert(!fs.existsSync(path), `La herramienta interna no debe publicarse desde la raíz: ${path}`);
}
for (const path of [
  '.github/dev-tools/auditoria-produccion.html',
  '.github/dev-tools/simulacion-migracion.html',
  '.github/dev-tools/migracion-oficial.html',
  '.github/dev-tools/data/manifiesto-migracion-oficial-686.json'
]) {
  assert(fs.existsSync(path), `Debe conservarse la herramienta interna en desarrollo: ${path}`);
}

console.log('Production Firebase, IndexedDB migration, offline queue, storage isolation, protected Mi Set, catalog tools exclusion and cache v14 checks passed.');
