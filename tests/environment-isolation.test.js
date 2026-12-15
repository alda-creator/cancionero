const fs = require('node:fs');
const assert = require('node:assert/strict');

const index = fs.readFileSync('index.html', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const offlineStore = fs.readFileSync('js/offline-song-store.js', 'utf8');
const rules = fs.readFileSync('firestore.rules', 'utf8');

for (const key of [
  'church_song_set',
  'church_notation',
  'church_song_set_transpose_v1',
  'church_song_set_sequences_v1'
]) assert.ok(index.includes(key), 'Falta la preferencia productiva: ' + key);

for (const key of ['church_songs', 'church_firestore_pending_sync_v1']) {
  assert.ok(offlineStore.includes(key), 'Falta la clave heredada de producción: ' + key);
}
assert.ok(index.includes('projectId: "cancionero-iglesia-7560f"'));
assert.ok(index.includes('authDomain: "cancionero-iglesia-7560f.firebaseapp.com"'));
assert.ok(!index.includes('cancionero-pruebas'));
assert.ok(!index.includes('cancionero_lab_'));
assert.ok(!index.includes('(PRUEBAS)'));
assert.ok(index.includes('v1.7.1 · Producción'));
const authUiMatch = index.match(/function updateAuthUI\(\) \{([\s\S]*?)\n  \}/);
assert.ok(authUiMatch, 'Debe existir updateAuthUI para inicializar la interfaz de cuenta.');
assert.ok(!/\bimportPanel\b/.test(authUiMatch[1]), 'updateAuthUI no debe referirse al importador retirado: esa referencia interrumpe el arranque completo.');
assert.ok(index.includes('window.CancioneroOfflineStore.initialize()'));
assert.ok(index.includes('saveSongAndQueue'));
assert.ok(index.includes('deleteSongAndQueue'));
assert.ok(index.includes('await window.CancioneroOfflineStore.removePending(operation.firestoreId, operation.operationId)'));
assert.ok(index.includes('await window.CancioneroOfflineStore.mergeBackupData('));
assert.ok(index.includes("localStorage.getItem('church_song_set'"));
assert.ok(index.includes("localStorage.getItem('church_notation'"));
assert.ok(!index.includes("localStorage.setItem('church_songs'"));
assert.ok(!index.includes("localStorage.getItem('church_songs'"));

assert.ok(offlineStore.includes("const DB_NAME = 'cancionero_offline'"));
assert.ok(offlineStore.includes('const DB_VERSION = 2'));
assert.ok(offlineStore.includes("const LEGACY_MIGRATION_MARKER = 'legacyMigrationV1'"));
assert.ok(offlineStore.includes('async function mergeBackupData'));
assert.ok(offlineStore.includes('existing.authUid === expectedIdentity'));
assert.ok(offlineStore.includes('existing.operationId === expectedIdentity'));

assert.ok(serviceWorker.includes("const CACHE_NAME = 'cancionero-cache-v20'"));
assert.ok(serviceWorker.includes("const LEGACY_CACHE_NAMES = ['cancionero-cache-v10', 'cancionero-cache-v19']"));
assert.ok(serviceWorker.includes("cacheName.startsWith('cancionero-cache-')"));
assert.ok(!serviceWorker.includes('cancionero-lab-cache-'));
for (const asset of [
  './projection.html',
  './assets/role-director.svg',
  './assets/role-musician.svg',
  './assets/role-projection.svg',
  './js/backup-manager.js',
  './js/chord-diagrams.js'
]) assert.ok(serviceWorker.includes("'" + asset + "'"), 'El Service Worker debe precargar ' + asset);
assert.ok(index.includes('./js/backup-manager.js'));
assert.ok(index.includes('src="assets/role-director.svg"'));
assert.ok(index.includes('src="assets/role-musician.svg"'));
assert.ok(index.includes('src="assets/role-projection.svg"'));
assert.ok(!index.includes('himnoteca-importer.js'));
assert.ok(!index.includes('HIMNOTECA_PROXY_URL'));
assert.ok(!index.includes('id="himnoteca-import-panel"'));
assert.ok(!serviceWorker.includes('himnoteca-importer.js'));
assert.ok(!index.includes('auditoria-produccion.html'));
assert.ok(!index.includes('migracion-oficial.html'));

assert.ok(rules.includes('match /liveRooms/{roomCode}'));
assert.ok(rules.includes('match /livePresence/{presenceId}'));
assert.ok(index.includes('const FIRESTORE_LIVE_IDENTITY_ENABLED = true;'),
  'La identidad verificada debe estar activa después de habilitar las reglas restrictivas en producción.');
for (const functionName of [
  'async function publishDirectorRoomPresence',
  'function cleanupDirectorRoomPresence',
  'function cleanupMusicianPresence',
  'async function publishMusicianIdentity',
  'async function verifyMusicianIdentity'
]) {
  const start = index.indexOf(functionName);
  assert.ok(start >= 0, 'Debe existir la función protegida: ' + functionName);
  const next = index.indexOf('\n  function ', start + functionName.length);
  const section = index.slice(start, next > start ? next : start + 1600);
  assert.ok(section.includes('FIRESTORE_LIVE_IDENTITY_ENABLED'),
    'La operación Firestore opcional debe respetar la bandera productiva: ' + functionName);
}
assert.ok(index.includes('La identificación es complementaria: una falla de Firestore nunca'));
assert.ok(index.includes('Conectado con el Director · identidad no verificada'));

for (const path of [
  'projection.html',
  'assets/role-director.svg',
  'assets/role-musician.svg',
  'assets/role-projection.svg',
  'js/backup-manager.js'
]) assert.ok(fs.existsSync(path), 'Falta recurso productivo: ' + path);

for (const path of [
  'auditoria-produccion.html',
  'simulacion-migracion.html',
  'migracion-oficial.html',
  'data/manifiesto-migracion-oficial-686.json'
]) assert.ok(!fs.existsSync(path), 'Una herramienta interna no debe publicarse: ' + path);

for (const path of [
  '.github/dev-tools/auditoria-produccion.html',
  '.github/dev-tools/simulacion-migracion.html',
  '.github/dev-tools/migracion-oficial.html',
  '.github/dev-tools/data/manifiesto-migracion-oficial-686.json'
]) assert.ok(fs.existsSync(path), 'Debe conservarse la herramienta interna: ' + path);

console.log('Production Firebase identity, existing IndexedDB, storage, rules, assets and release isolation checks passed.');
