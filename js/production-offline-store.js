/* Almacenamiento offline de PRODUCCIÓN.
 * Aislado del laboratorio y deliberadamente no integrado todavía con index.html.
 * Las claves church_* se leen, pero nunca se eliminan ni se modifican.
 * La cola heredada queda en legacyPending: no existe API para sincronizarla.
 */
(function (global) {
  'use strict';

  const DEFAULTS = Object.freeze({
    dbName: 'cancionero_prod_offline',
    dbVersion: 1,
    legacySongsKey: 'church_songs',
    legacyPendingKey: 'church_firestore_pending_sync_v1'
  });

  function createStore(options) {
    const config = Object.assign({}, DEFAULTS, options || {});
    const idb = config.indexedDB || global.indexedDB;
    const storage = config.storage || global.localStorage;
    let dbPromise = null;

    function requestResult(request) {
      return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Error al leer IndexedDB.'));
      });
    }

    function transactionDone(tx) {
      return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('La transacción local fue cancelada.'));
      });
    }

    function openDatabase() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve, reject) => {
        if (!idb) {
          reject(new Error('IndexedDB no está disponible; la copia anterior se conserva intacta.'));
          return;
        }
        const request = idb.open(config.dbName, config.dbVersion);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('songs')) {
            db.createObjectStore('songs', { keyPath: 'storageKey' });
          }
          if (!db.objectStoreNames.contains('pendingSync')) {
            db.createObjectStore('pendingSync', { keyPath: 'firestoreId' });
          }
          if (!db.objectStoreNames.contains('legacyPending')) {
            db.createObjectStore('legacyPending', { keyPath: 'legacyKey' });
          }
          if (!db.objectStoreNames.contains('meta')) {
            db.createObjectStore('meta', { keyPath: 'key' });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => db.close();
          resolve(db);
        };
        request.onerror = () => reject(request.error || new Error('No se pudo abrir IndexedDB.'));
        request.onblocked = () => reject(new Error('IndexedDB está ocupado por otra versión de Cancionero.'));
      }).catch(error => {
        dbPromise = null;
        throw error;
      });
      return dbPromise;
    }

    function parseLegacyArray(key, label) {
      let raw;
      try {
        raw = storage.getItem(key);
      } catch (error) {
        throw new Error('No se pudo leer ' + label + '; no se modificó ningún dato local.');
      }
      if (raw === null) return { present: false, items: [] };
      if (raw === '') return { present: true, items: [] };
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        throw new Error(label + ' contiene JSON inválido; se conserva intacto y no se migra.');
      }
      if (!Array.isArray(parsed)) {
        throw new Error(label + ' no tiene el formato de lista esperado; se conserva intacto.');
      }
      return { present: true, items: parsed };
    }

    function getSongKey(song) {
      const value = song && (song.firestoreId || song.id);
      if (typeof value !== 'string' && typeof value !== 'number') {
        throw new Error('La copia local contiene una canción sin ID; se cancela la migración completa.');
      }
      const key = String(value).trim();
      if (!key) throw new Error('La copia local contiene un ID vacío; se cancela la migración completa.');
      return key;
    }

    async function count(db, storeName) {
      const tx = db.transaction(storeName, 'readonly');
      const done = transactionDone(tx);
      const value = await requestResult(tx.objectStore(storeName).count());
      await done;
      return value;
    }

    async function migrateLegacyData() {
      const db = await openDatabase();
      const songsSource = parseLegacyArray(config.legacySongsKey, 'church_songs');
      const queueSource = parseLegacyArray(config.legacyPendingKey, 'la cola antigua de sincronización');
      const legacySongs = songsSource.items;
      const legacyQueue = queueSource.items;
      // Si todavía no existe la copia de canciones, no se marca la migración
      // como completada: puede aparecer después de una primera lectura remota.
      if (!songsSource.present) {
        return { alreadyVerified: false, skipped: true, reason: 'La clave church_songs aún no existe.' };
      }
      const seen = new Set();
      const normalizedSongs = legacySongs.map(song => {
        const key = getSongKey(song);
        if (seen.has(key)) {
          throw new Error('Hay IDs repetidos en church_songs (' + key + '); no se importó ningún registro.');
        }
        seen.add(key);
        return Object.assign({}, song, { storageKey: key });
      });

      const readTx = db.transaction(['meta', 'songs', 'legacyPending'], 'readonly');
      const readDone = transactionDone(readTx);
      const markerRequest = readTx.objectStore('meta').get('legacy-production-v1');
      const marker = await requestResult(markerRequest);
      await readDone;
      if (marker && marker.verified === true) {
        return {
          alreadyVerified: true,
          songsImported: marker.songsImported,
          legacyPendingPreserved: marker.legacyPendingPreserved
        };
      }

      const tx = db.transaction(['songs', 'legacyPending'], 'readwrite');
      const songsStore = tx.objectStore('songs');
      const queueStore = tx.objectStore('legacyPending');
      normalizedSongs.forEach(song => songsStore.put(song));
      legacyQueue.forEach((operation, index) => {
        // Toda la cola de la versión anterior se trata como no atribuible.
        // Se conserva el objeto íntegro y no se copia a pendingSync.
        queueStore.put({
          legacyKey: 'legacy_' + String(index).padStart(8, '0'),
          sourceKey: config.legacyPendingKey,
          reviewOnly: true,
          reason: 'La cola anterior no acredita de forma fiable el UID que originó la operación.',
          operation
        });
      });
      await transactionDone(tx);

      const [storedSongs, storedLegacyQueue] = await Promise.all([
        count(db, 'songs'),
        count(db, 'legacyPending')
      ]);
      if (storedSongs < normalizedSongs.length || storedLegacyQueue < legacyQueue.length) {
        throw new Error('La verificación de IndexedDB quedó incompleta. Las claves church_* permanecen intactas.');
      }
      const markerTx = db.transaction('meta', 'readwrite');
      markerTx.objectStore('meta').put({
        key: 'legacy-production-v1',
        verified: true,
        songsImported: normalizedSongs.length,
        legacyPendingPreserved: legacyQueue.length,
        completedAt: new Date().toISOString()
      });
      await transactionDone(markerTx);
      return {
        alreadyVerified: false,
        songsImported: normalizedSongs.length,
        legacyPendingPreserved: legacyQueue.length
      };
    }

    async function getAllSongs() {
      const db = await openDatabase();
      const tx = db.transaction('songs', 'readonly');
      const done = transactionDone(tx);
      const rows = await requestResult(tx.objectStore('songs').getAll());
      await done;
      return rows.map(row => {
        const copy = Object.assign({}, row);
        delete copy.storageKey;
        return copy;
      });
    }

    async function getLegacyPending() {
      const db = await openDatabase();
      const tx = db.transaction('legacyPending', 'readonly');
      const done = transactionDone(tx);
      const rows = await requestResult(tx.objectStore('legacyPending').getAll());
      await done;
      return rows;
    }

    async function getPendingForAccount(authUid) {
      if (typeof authUid !== 'string' || !authUid) throw new Error('Se requiere UID para consultar la cola sincronizable.');
      const db = await openDatabase();
      const tx = db.transaction('pendingSync', 'readonly');
      const done = transactionDone(tx);
      const rows = await requestResult(tx.objectStore('pendingSync').getAll());
      await done;
      return rows.filter(item => item.authUid === authUid && !!item.operationId);
    }

    async function saveSongAndQueue(song, operation) {
      if (!operation || !operation.firestoreId || !operation.authUid || !operation.operationId) {
        throw new Error('Toda operación nueva debe incluir firestoreId, authUid y operationId.');
      }
      const key = getSongKey(song);
      if (key !== String(operation.firestoreId)) {
        throw new Error('El ID de la canción no coincide con el ID de la operación.');
      }
      const db = await openDatabase();
      const tx = db.transaction(['songs', 'pendingSync'], 'readwrite');
      const pending = tx.objectStore('pendingSync');
      const request = pending.get(String(operation.firestoreId));
      request.onsuccess = () => {
        const current = request.result;
        if (current && current.authUid !== operation.authUid) {
          tx.abort();
          return;
        }
        tx.objectStore('songs').put(Object.assign({}, song, { storageKey: key }));
        pending.put(Object.assign({}, operation, { firestoreId: String(operation.firestoreId) }));
      };
      await transactionDone(tx);
    }

    // Solo confirma una operación después de una respuesta positiva del
    // servidor y si la cuenta activa sigue siendo la misma que la originó.
    // Si la respuesta se perdió, no se llama con serverConfirmed=true:
    // la operación permanece disponible para reintento idempotente.
    async function acknowledgePending(firestoreId, expectedOperationId, operationAuthUid, getActiveAuthUid, serverConfirmed) {
      if (!firestoreId || !expectedOperationId || !operationAuthUid || typeof getActiveAuthUid !== 'function') {
        throw new Error('Se requiere ID, operationId, UID de origen y función para consultar la cuenta activa.');
      }
      if (serverConfirmed !== true) {
        throw new Error('No se puede confirmar una operación sin confirmación explícita del servidor.');
      }
      if (operationAuthUid !== getActiveAuthUid()) {
        throw new Error('La cuenta activa cambió; la operación pendiente se conserva.');
      }
      const db = await openDatabase();
      const tx = db.transaction('pendingSync', 'readwrite');
      const store = tx.objectStore('pendingSync');
      const request = store.get(String(firestoreId));
      let acknowledged = false;
      request.onsuccess = () => {
        const current = request.result;
        if (operationAuthUid !== getActiveAuthUid()) {
          try { tx.abort(); } catch (_) {}
          return;
        }
        if (current && current.operationId === expectedOperationId &&
            current.authUid === operationAuthUid) {
          store.delete(String(firestoreId));
          acknowledged = true;
        }
      };
      await transactionDone(tx);
      return { acknowledged };
    }

    // Alias seguro para compatibilidad interna: también exige confirmación
    // del servidor y la identidad de la cuenta que sigue activa.
    async function removePending(firestoreId, expectedOperationId, operationAuthUid, getActiveAuthUid, serverConfirmed) {
      return acknowledgePending(firestoreId, expectedOperationId, operationAuthUid, getActiveAuthUid, serverConfirmed);
    }

    // Aplica un snapshot ya aceptado por SnapshotGuard en una sola
    // transacción. La cola legacy no participa y nunca se sincroniza.
    async function reconcileAcceptedSnapshot(guardResult) {
      if (!guardResult || guardResult.accepted !== true || !Array.isArray(guardResult.songs)) {
        throw new Error('Solo se puede reconciliar un snapshot aceptado por el validador.');
      }

      const remoteById = new Map();
      guardResult.songs.forEach(song => {
        const id = getSongKey(song);
        if (remoteById.has(id)) throw new Error('El snapshot aceptado contiene IDs repetidos.');
        remoteById.set(id, Object.assign({}, song, { storageKey: id }));
      });

      const db = await openDatabase();
      const tx = db.transaction(['songs', 'pendingSync'], 'readwrite');
      const done = transactionDone(tx);
      const songsStore = tx.objectStore('songs');
      const pendingStore = tx.objectStore('pendingSync');
      const localRequest = songsStore.getAll();
      const pendingRequest = pendingStore.getAll();
      let applied = false;

      function applyWhenReady() {
        if (applied || localRequest.readyState !== 'done' || pendingRequest.readyState !== 'done') return;
        applied = true;
        try {
          const localRows = localRequest.result || [];
          const pendingRows = pendingRequest.result || [];
          const localById = new Map(localRows.map(row => [String(row.storageKey), row]));

          pendingRows.forEach(operation => {
            if (!operation || !operation.firestoreId ||
                typeof operation.authUid !== 'string' || !operation.authUid ||
                typeof operation.operationId !== 'string' || !operation.operationId) {
              throw new Error('Hay una operación pendiente sin identidad autenticada; se cancela la reconciliación.');
            }
            const id = String(operation.firestoreId);
            if (operation.type === 'delete') {
              remoteById.delete(id);
              return;
            }
            if (operation.type !== 'set' || !operation.data ||
                typeof operation.data !== 'object' || Array.isArray(operation.data)) {
              throw new Error('Hay una operación pendiente no reconocida; se conserva la copia local.');
            }
            const base = remoteById.get(id) || localById.get(id);
            const merged = Object.assign({}, base || {}, operation.data, {
              id: (base && base.id) || id,
              firestoreId: id,
              storageKey: id
            });
            remoteById.set(id, merged);
          });

          // Las canciones locales sin operación pendiente deben seguir
          // existiendo en el snapshot; de lo contrario no se autoriza borrar.
          localRows.forEach(row => {
            const id = String(row.storageKey);
            if (!remoteById.has(id) && !pendingRows.some(op =>
              op && String(op.firestoreId) === id && op.type === 'delete')) {
              throw new Error('El snapshot omite una canción local sin eliminación pendiente: ' + id);
            }
          });

          songsStore.clear();
          remoteById.forEach(song => songsStore.put(song));
        } catch (error) {
          try { tx.abort(); } catch (_) {}
          // La transacción abortada mantiene intacta la última copia local.
          return;
        }
      }

      localRequest.onsuccess = applyWhenReady;
      pendingRequest.onsuccess = applyWhenReady;
      localRequest.onerror = () => { try { tx.abort(); } catch (_) {} };
      pendingRequest.onerror = () => { try { tx.abort(); } catch (_) {} };
      try {
        await done;
      } catch (error) {
        throw error;
      }
      return {
        applied: true,
        songsStored: await count(db, 'songs'),
        pendingPreserved: await count(db, 'pendingSync'),
        legacyPendingPreserved: await count(db, 'legacyPending')
      };
    }

    async function getStatus() {
      const db = await openDatabase();
      const [songs, pending, legacyPending] = await Promise.all([
        count(db, 'songs'), count(db, 'pendingSync'), count(db, 'legacyPending')
      ]);
      return { dbName: config.dbName, songs, pending, legacyPending };
    }

    return Object.freeze({
      openDatabase, migrateLegacyData, getAllSongs, getLegacyPending,
      getPendingForAccount, saveSongAndQueue, acknowledgePending, removePending, reconcileAcceptedSnapshot, getStatus
    });
  }

  global.CancioneroProductionOfflineStore = createStore();
  global.CancioneroProductionOfflineStoreFactory = createStore;
})(window);
