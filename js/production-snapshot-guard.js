/* Guard de snapshots Firestore para producción.
 * No muta el catálogo local. Solo acepta un snapshot cuando contiene todos
 * los IDs base explícitamente esperados y procede de una lectura de servidor.
 */
(function (global) {
  'use strict';

  function evaluateProductionSnapshot(options) {
    const input = options || {};
    const snapshot = input.snapshot;
    const localSongs = Array.isArray(input.localSongs) ? input.localSongs : [];
    const pendingOperations = Array.isArray(input.pendingOperations) ? input.pendingOperations : [];
    const expectedIds = Array.isArray(input.expectedIds) ? input.expectedIds : [];

    function reject(reason, details) {
      return {
        accepted: false,
        reason,
        details: details || {},
        songs: localSongs.slice(),
        remoteCount: snapshot && Array.isArray(snapshot.docs) ? snapshot.docs.length : null,
        expectedCount: expectedIds.length
      };
    }

    if (!expectedIds.length || expectedIds.some(id => typeof id !== 'string' || !id.trim())) {
      return reject('expected-id-set-missing-or-invalid');
    }
    const expectedSet = new Set(expectedIds.map(id => id.trim()));
    if (expectedSet.size !== expectedIds.length) return reject('duplicate-expected-id');

    if (!snapshot || !Array.isArray(snapshot.docs)) {
      return reject('invalid-snapshot', { message: 'No se recibió una lista válida de documentos.' });
    }
    if (!snapshot.metadata || snapshot.metadata.fromCache !== false) {
      return reject('not-server-confirmed', { fromCache: snapshot.metadata && snapshot.metadata.fromCache });
    }
    if (snapshot.metadata.hasPendingWrites !== false) {
      return reject('snapshot-has-pending-writes-or-unknown-metadata');
    }
    if (snapshot.docs.length < expectedSet.size) {
      return reject('below-expected-document-count', {
        received: snapshot.docs.length,
        required: expectedSet.size
      });
    }

    const remoteIds = new Set();
    const remoteSongs = [];
    for (const doc of snapshot.docs) {
      if (!doc || typeof doc.id !== 'string' || !doc.id.trim() || typeof doc.data !== 'function') {
        return reject('invalid-document', { id: doc && doc.id });
      }
      const id = doc.id.trim();
      if (remoteIds.has(id)) return reject('duplicate-remote-id', { id });
      remoteIds.add(id);
      let data;
      try {
        data = doc.data();
      } catch (error) {
        return reject('document-read-failed', { id, message: String(error && error.message || error) });
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return reject('invalid-document-data', { id });
      }
      remoteSongs.push(Object.assign({}, data, { id: data.id || id, firestoreId: id }));
    }

    const missingExpected = [];
    expectedSet.forEach(id => { if (!remoteIds.has(id)) missingExpected.push(id); });
    if (missingExpected.length) {
      return reject('missing-protected-or-official-ids', {
        missingCount: missingExpected.length,
        missingIds: missingExpected
      });
    }

    const pendingIds = new Set();
    pendingOperations.forEach(operation => {
      // Solo una operación autenticada e identificable puede explicar una
      // diferencia local. La cola heredada nunca debe llegar a este argumento.
      if (operation && operation.firestoreId &&
          typeof operation.authUid === 'string' && operation.authUid &&
          typeof operation.operationId === 'string' && operation.operationId) {
        pendingIds.add(String(operation.firestoreId));
      }
    });

    const localIds = new Set();
    for (const song of localSongs) {
      const id = song && (song.firestoreId || song.id);
      const stableId = id === undefined || id === null ? '' : String(id).trim();
      if (!stableId) return reject('local-song-without-id');
      if (localIds.has(stableId)) return reject('duplicate-local-id', { id: stableId });
      localIds.add(stableId);
      if (!remoteIds.has(stableId) && !pendingIds.has(stableId)) {
        return reject('remote-missing-local-song', { id: stableId });
      }
    }

    return {
      accepted: true,
      reason: 'server-snapshot-contains-all-expected-ids',
      details: {
        received: remoteSongs.length,
        requiredIds: expectedSet.size,
        extraRemoteDocuments: remoteSongs.length - expectedSet.size,
        localSongsRetainedByRemoteOrAuthenticatedPendingQueue: localSongs.length
      },
      songs: remoteSongs,
      remoteCount: remoteSongs.length,
      expectedCount: expectedSet.size
    };
  }

  global.CancioneroProductionSnapshotGuard = Object.freeze({ evaluate: evaluateProductionSnapshot });
})(typeof window !== 'undefined' ? window : globalThis);
