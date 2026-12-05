/* Guard de snapshots Firestore para producción.
 * No muta el catálogo local. Devuelve una decisión; el llamador solo puede
 * reemplazar la copia persistente cuando accepted === true.
 */
(function (global) {
  'use strict';

  const DEFAULT_MINIMUM_DOCUMENTS = 737; // 686 oficiales + 51 comunitarias protegidas.

  function getStableId(song) {
    const value = song && (song.firestoreId || song.id);
    return value === undefined || value === null ? '' : String(value).trim();
  }

  function evaluateProductionSnapshot(options) {
    const input = options || {};
    const snapshot = input.snapshot;
    const localSongs = Array.isArray(input.localSongs) ? input.localSongs : [];
    const pendingOperations = Array.isArray(input.pendingOperations) ? input.pendingOperations : [];
    const minimumDocuments = Number.isInteger(input.minimumDocuments) && input.minimumDocuments >= 0
      ? input.minimumDocuments
      : DEFAULT_MINIMUM_DOCUMENTS;

    function reject(reason, details) {
      return {
        accepted: false,
        reason,
        details: details || {},
        songs: localSongs.slice(),
        remoteCount: snapshot && Array.isArray(snapshot.docs) ? snapshot.docs.length : null,
        minimumDocuments
      };
    }

    if (!snapshot || !Array.isArray(snapshot.docs)) {
      return reject('invalid-snapshot', { message: 'No se recibió una lista válida de documentos.' });
    }
    if (!snapshot.metadata || snapshot.metadata.fromCache !== false) {
      return reject('not-server-confirmed', { fromCache: snapshot.metadata && snapshot.metadata.fromCache });
    }
    if (snapshot.metadata.hasPendingWrites === true) {
      return reject('snapshot-has-pending-writes');
    }
    if (snapshot.docs.length === 0) {
      return reject('empty-snapshot');
    }
    if (snapshot.docs.length < minimumDocuments) {
      return reject('below-minimum-document-count', {
        received: snapshot.docs.length,
        required: minimumDocuments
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
        data = doc.data() || {};
      } catch (error) {
        return reject('document-read-failed', { id, message: String(error && error.message || error) });
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return reject('invalid-document-data', { id });
      }
      remoteSongs.push(Object.assign({}, data, {
        id: data.id || id,
        firestoreId: id
      }));
    }

    const pendingIds = new Set();
    pendingOperations.forEach(operation => {
      if (operation && operation.firestoreId) pendingIds.add(String(operation.firestoreId));
    });

    const localIds = new Set();
    for (const song of localSongs) {
      const id = getStableId(song);
      if (!id) return reject('local-song-without-id');
      if (localIds.has(id)) return reject('duplicate-local-id', { id });
      localIds.add(id);
      if (!remoteIds.has(id) && !pendingIds.has(id)) {
        return reject('remote-missing-local-song', { id });
      }
    }

    return {
      accepted: true,
      reason: 'server-snapshot-complete',
      details: {
        received: remoteSongs.length,
        minimumDocuments,
        localSongsRetainedByRemoteOrPendingQueue: localSongs.length
      },
      songs: remoteSongs,
      remoteCount: remoteSongs.length,
      minimumDocuments
    };
  }

  global.CancioneroProductionSnapshotGuard = Object.freeze({
    DEFAULT_MINIMUM_DOCUMENTS,
    evaluate: evaluateProductionSnapshot
  });
})(typeof window !== 'undefined' ? window : globalThis);
