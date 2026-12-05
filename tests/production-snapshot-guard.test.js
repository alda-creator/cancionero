'use strict';

const assert = require('node:assert/strict');
require('../js/production-snapshot-guard.js');

const evaluate = global.CancioneroProductionSnapshotGuard.evaluate;
const localSongs = [
  { id: 'community-1', firestoreId: 'community-1', title: 'Comunitaria 1' },
  { id: 'community-2', firestoreId: 'community-2', title: 'Comunitaria 2' }
];
const makeSnapshot = (ids, metadata = { fromCache: false, hasPendingWrites: false }) => ({
  metadata,
  docs: ids.map(id => ({ id, data: () => ({ title: 'Remota ' + id }) }))
});

function rejects(snapshot, reason, options = {}) {
  const result = evaluate({
    snapshot,
    localSongs,
    minimumDocuments: options.minimumDocuments ?? 4,
    pendingOperations: options.pendingOperations || []
  });
  assert.equal(result.accepted, false);
  assert.equal(result.reason, reason);
  assert.deepEqual(result.songs, localSongs,
    'Un snapshot rechazado debe devolver intacta la última copia local.');
  return result;
}

// Snapshot de caché, aunque contenga muchos documentos, nunca sustituye el catálogo.
rejects(makeSnapshot(['a', 'b', 'c', 'd'], { fromCache: true, hasPendingWrites: false }),
  'not-server-confirmed');
rejects(makeSnapshot(['a', 'b', 'c', 'd'], { fromCache: false, hasPendingWrites: true }),
  'snapshot-has-pending-writes');
rejects(makeSnapshot([], { fromCache: false, hasPendingWrites: false }), 'empty-snapshot');
rejects(makeSnapshot(['a', 'b', 'c'], { fromCache: false, hasPendingWrites: false }),
  'below-minimum-document-count');

// El mínimo de producción real es 737: no aceptar una lectura truncada.
const shortProduction = evaluate({
  snapshot: makeSnapshot(Array.from({ length: 686 }, (_, i) => 'song-' + i)),
  localSongs: [],
});
assert.equal(shortProduction.accepted, false);
assert.equal(shortProduction.reason, 'below-minimum-document-count');
assert.equal(shortProduction.minimumDocuments, 737);

// Un servidor confirmado con el catálogo esperado sí puede aceptarse.
const complete = evaluate({
  snapshot: makeSnapshot([
    'community-1', 'community-2',
    ...Array.from({ length: 735 }, (_, i) => 'official-' + i)
  ]),
  localSongs
});
assert.equal(complete.accepted, true);
assert.equal(complete.songs.length, 737);
assert.equal(complete.songs[0].firestoreId, 'community-1');

// No aceptar si desaparece una canción local protegida.
rejects(makeSnapshot([
  'community-1', ...Array.from({ length: 736 }, (_, i) => 'remote-' + i)
]), 'remote-missing-local-song');

// La ausencia local explicada por una operación pendiente se puede reconciliar;
// el llamador deberá superponer la operación pendiente antes de guardar.
const pendingSet = evaluate({
  snapshot: makeSnapshot([
    'community-2', ...Array.from({ length: 736 }, (_, i) => 'remote-' + i)
  ]),
  localSongs,
  pendingOperations: [{ type: 'set', firestoreId: 'community-1', authUid: 'u', operationId: 'op' }]
});
assert.equal(pendingSet.accepted, true);

// También se acepta la ausencia explicada por una eliminación pendiente.
const pendingDelete = evaluate({
  snapshot: makeSnapshot([
    'community-2', ...Array.from({ length: 736 }, (_, i) => 'remote-' + i)
  ]),
  localSongs,
  pendingOperations: [{ type: 'delete', firestoreId: 'community-1', authUid: 'u', operationId: 'op' }]
});
assert.equal(pendingDelete.accepted, true);

// IDs duplicados, documentos inválidos o datos corruptos se rechazan.
const duplicate = makeSnapshot(['community-1', 'community-1', ...Array.from({ length: 735 }, (_, i) => 'x' + i)]);
rejects(duplicate, 'duplicate-remote-id');
const invalid = evaluate({
  snapshot: { metadata: { fromCache: false }, docs: [{ id: 'bad', data: () => null }, ...Array.from({ length: 736 }, (_, i) => ({ id: 'x' + i, data: () => ({}) }))] },
  localSongs: []
});
assert.equal(invalid.accepted, false);
assert.equal(invalid.reason, 'invalid-document-data');

// Si un documento no puede leerse, tampoco se descarta la copia local.
const throws = makeSnapshot(['community-1', ...Array.from({ length: 736 }, (_, i) => 'x' + i)]);
throws.docs[0].data = () => { throw new Error('read failed'); };
rejects(throws, 'document-read-failed');

// Una copia local malformada nunca se sobrescribe.
const badLocal = evaluate({
  snapshot: makeSnapshot(Array.from({ length: 737 }, (_, i) => 'x' + i)),
  localSongs: [{ title: 'Sin ID' }]
});
assert.equal(badLocal.accepted, false);
assert.equal(badLocal.reason, 'local-song-without-id');

console.log('Production Firestore snapshot guard tests passed.');
