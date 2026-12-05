'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('js/production-offline-store.js', 'utf8');

// El adaptador es exclusivo de producción y no reutiliza claves del laboratorio.
assert.match(source, /dbName: 'cancionero_prod_offline'/);
assert.match(source, /legacySongsKey: 'church_songs'/);
assert.match(source, /legacyPendingKey: 'church_firestore_pending_sync_v1'/);
assert.doesNotMatch(source, /cancionero_lab_/);

// La migración conserva las claves anteriores y separa la cola no atribuible.
assert.match(source, /createObjectStore\('legacyPending', \{ keyPath: 'legacyKey' \}\)/);
assert.match(source, /reviewOnly: true/);
assert.match(source, /No se acredita de forma fiable el UID/);
assert.doesNotMatch(source, /removeItem\(/);
assert.doesNotMatch(source, /legacyPending[\s\S]{0,500}pendingSync\.put/);

// No marca la migración antes de escribir y verificar las cantidades.
assert.match(source, /await transactionDone\(tx\)[\s\S]*?count\(db, 'songs'\)[\s\S]*?count\(db, 'legacyPending'\)[\s\S]*?markerTx\.objectStore\('meta'\)\.put/);
assert.match(source, /if \(!songsSource\.present\)[\s\S]*?skipped: true/);
assert.match(source, /Hay IDs repetidos en church_songs/);

// La cola nueva exige identidad explícita y nunca expone operaciones de otra cuenta.
assert.match(source, /!operation\.authUid \|\| !operation\.operationId/);
assert.match(source, /rows\.filter\(item => item\.authUid === authUid && !!item\.operationId\)/);
assert.match(source, /current\.operationId === expectedOperationId && current\.authUid === authUid/);

// Guardado de canción y operación es atómico.
assert.match(source, /transaction\(\['songs', 'pendingSync'\], 'readwrite'\)/);

console.log('Production offline adapter static safety checks passed.');
