'use strict';

const assert = require('node:assert/strict');
require('../js/production-snapshot-guard.js');

const evaluate = global.CancioneroProductionSnapshotGuard.evaluate;
const expectedIds = ['official-1', 'official-2', 'community-1', 'community-2'];
const localSongs = [
  { id: 'community-1', firestoreId: 'community-1', title: 'Comunitaria 1' },
  { id: 'community-2', firestoreId: 'community-2', title: 'Comunitaria 2' }
];
const makeSnapshot = (ids, metadata = { fromCache: false, hasPendingWrites: false }) => ({
  metadata,
  docs: ids.map(id => ({ id, data: () => ({ title: 'Remota ' + id }) }))
});

function run(snapshot, options = {}) {
  return evaluate({
    snapshot,
    localSongs: options.localSongs ?? localSongs,
    expectedIds: options.expectedIds ?? expectedIds,
    pendingOperations: options.pendingOperations || []
  });
}
function rejects(snapshot, reason, options = {}) {
  const result = run(snapshot, options);
  assert.equal(result.accepted, false);
  assert.equal(result.reason, reason);
  assert.deepEqual(result.songs, options.localSongs ?? localSongs,
    'Un snapshot rechazado debe devolver intacta la última copia local.');
  return result;
}

rejects(makeSnapshot(expectedIds, { fromCache: true, hasPendingWrites: false }), 'not-server-confirmed');
rejects(makeSnapshot(expectedIds, { fromCache: false, hasPendingWrites: true }),
  'snapshot-has-pending-writes-or-unknown-metadata');
rejects(makeSnapshot(expectedIds, { fromCache: false }), 'snapshot-has-pending-writes-or-unknown-metadata');
rejects(makeSnapshot([]), 'below-expected-document-count');
rejects(makeSnapshot(['official-1', 'official-2', 'community-1', 'unrelated-extra']),
  'missing-protected-or-official-ids');
rejects(makeSnapshot(expectedIds.slice(0, 3)), 'below-expected-document-count');

// No basta con alcanzar un mínimo numérico: deben estar presentes todos los IDs base.
const expected737Ids = Array.from({ length: 737 }, (_, i) => 'expected-' + i);
const expected737Complete = run(makeSnapshot(expected737Ids), {
  localSongs: [],
  expectedIds: expected737Ids
});
assert.equal(expected737Complete.accepted, true);
assert.equal(expected737Complete.expectedCount, 737);
assert.equal(expected737Complete.songs.length, 737);

const extra = run(makeSnapshot([...expectedIds, 'community-new']));
assert.equal(extra.accepted, true);
assert.equal(extra.details.extraRemoteDocuments, 1);

// Una operación pendiente solo explica una ausencia si está ligada a UID y operationId.
const localOnly = [{ id: 'local-unsynced', firestoreId: 'local-unsynced' }];
rejects(makeSnapshot(expectedIds), 'remote-missing-local-song', { localSongs: localOnly });
const validPending = run(makeSnapshot(expectedIds), {
  localSongs: localOnly,
  pendingOperations: [{
    type: 'set', firestoreId: 'local-unsynced', authUid: 'google-user-A', operationId: 'op-A'
  }]
});
assert.equal(validPending.accepted, true);
rejects(makeSnapshot(expectedIds), 'remote-missing-local-song', {
  localSongs: localOnly,
  pendingOperations: [{ firestoreId: 'local-unsynced' }]
});

// IDs esperados duplicados o ausentes no autorizan reconciliación.
rejects(makeSnapshot(expectedIds), 'duplicate-expected-id', {
  expectedIds: [...expectedIds, 'official-1']
});
rejects(makeSnapshot(expectedIds), 'expected-id-set-missing-or-invalid', { expectedIds: [] });

const duplicateRemote = makeSnapshot([...expectedIds, 'official-1']);
rejects(duplicateRemote, 'duplicate-remote-id');

const invalid = run({
  metadata: { fromCache: false, hasPendingWrites: false },
  docs: expectedIds.map((id, index) => ({ id, data: () => index === 0 ? null : ({}) }))
});
assert.equal(invalid.accepted, false);
assert.equal(invalid.reason, 'invalid-document-data');

const throws = makeSnapshot(expectedIds);
throws.docs[0].data = () => { throw new Error('read failed'); };
rejects(throws, 'document-read-failed');

rejects(makeSnapshot(expectedIds), 'local-song-without-id', {
  localSongs: [{ title: 'Sin ID' }]
});

console.log('Production Firestore snapshot guard tests passed.');
