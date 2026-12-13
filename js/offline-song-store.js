/* Almacenamiento offline del catálogo y de la cola de sincronización.
 * IndexedDB evita serializar cientos de canciones en una única clave localStorage.
 * Las claves heredadas se conservan hasta verificar la migración completa.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'cancionero_offline';
  const DB_VERSION = 2;
  const SONGS_STORE = 'songs';
  const PENDING_STORE = 'pendingSync';
  const META_STORE = 'meta';
  const LEGACY_MIGRATION_MARKER = 'legacyMigrationV1';
  const LEGACY_SONGS_KEY = 'church_songs';
  const LEGACY_PENDING_KEY = 'church_firestore_pending_sync_v1';
  let dbPromise;

  function createOperationId() {
    return 'op_' + (global.crypto && typeof global.crypto.randomUUID === 'function' ? global.crypto.randomUUID() : Date.now().toString(36) + '_' + Math.random().toString(36).slice(2));
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Error de IndexedDB.'));
    });
  }

  function transactionDone(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () =>
        reject(transaction.error || new Error('No se pudo completar la transacción local.'));
    });
  }

  function openDatabase() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('Este navegador no permite almacenamiento local IndexedDB.'));
        return;
      }
      const request = global.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(SONGS_STORE)) {
          database.createObjectStore(SONGS_STORE, { keyPath: 'storageKey' });
        }
        if (!database.objectStoreNames.contains(PENDING_STORE)) {
          database.createObjectStore(PENDING_STORE, { keyPath: 'firestoreId' });
        }
        if (!database.objectStoreNames.contains(META_STORE)) {
          database.createObjectStore(META_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('No se pudo abrir el almacenamiento local.'));
      request.onblocked = () => reject(new Error('El almacenamiento local está ocupado por otra versión de Cancionero.'));
    }).catch(error => {
      dbPromise = null;
      throw error;
    });
    return dbPromise;
  }

  // Producción histórica creó el almacén "metadata"; la versión 1.6.53
  // empezó a buscar "meta" sin subir DB_VERSION. Detectamos el esquema real
  // para abrir instalaciones existentes y también las creadas por v1.6.53.
  function getMetadataStoreName(database) {
    if (database.objectStoreNames.contains('metadata')) return 'metadata';
    if (database.objectStoreNames.contains(META_STORE)) return META_STORE;
    throw new Error('No se encontró el almacén de metadatos de Cancionero.');
  }

  function songRecord(song) {
    const key = song && (song.firestoreId || song.id);
    if (!key) throw new Error('No se puede almacenar una canción sin identificador.');
    return { ...song, storageKey: String(key) };
  }

  async function countStore(database, storeName) {
    const tx = database.transaction(storeName, 'readonly');
    return requestResult(tx.objectStore(storeName).count());
  }

  async function migrateLegacyData() {
    const database = await openDatabase();
    const metadataStoreName = getMetadataStoreName(database);
    const markerTx = database.transaction(metadataStoreName, 'readonly');
    const marker = await requestResult(markerTx.objectStore(metadataStoreName).get(LEGACY_MIGRATION_MARKER));
    if (marker && marker.completed === true) {
      return { migratedSongs: 0, migratedPending: 0, backupsPreserved: true, alreadyMigrated: true };
    }
    let legacySongs = [];
    let legacyPending = [];
    const rawSongs = global.localStorage.getItem(LEGACY_SONGS_KEY);
    if (rawSongs !== null) {
      const parsed = JSON.parse(rawSongs);
      if (!Array.isArray(parsed)) throw new Error('El catálogo heredado no tiene un formato válido; se conserva intacto.');
      legacySongs = parsed;
    }
    const rawPending = global.localStorage.getItem(LEGACY_PENDING_KEY);
    if (rawPending !== null) {
      const parsed = JSON.parse(rawPending);
      if (!Array.isArray(parsed)) throw new Error('La cola heredada no tiene un formato válido; se conserva intacta.');
      legacyPending = parsed;
    }
    const tx = database.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    const songsStore = tx.objectStore(SONGS_STORE);
    const pendingStore = tx.objectStore(PENDING_STORE);
    const songsRequest = songsStore.getAll();
    songsRequest.onsuccess = () => {
      const existing = new Set((songsRequest.result || []).map(row => String(row.storageKey)));
      for (const song of legacySongs) {
        const key = song && (song.firestoreId || song.id);
        if (key === undefined || key === null || String(key) === '') { tx.abort(); return; }
        if (!existing.has(String(key))) {
          songsStore.put(songRecord(song));
          existing.add(String(key));
        }
      }
    };
    const pendingRequest = pendingStore.getAll();
    pendingRequest.onsuccess = () => {
      const existing = new Set((pendingRequest.result || []).map(row => String(row.firestoreId)));
      for (const item of legacyPending) {
        if (!item || !item.firestoreId) continue;
        const key = String(item.firestoreId);
        if (!existing.has(key)) {
          pendingStore.put({ ...item, firestoreId: key, operationId: item.operationId || createOperationId() });
          existing.add(key);
        }
      }
    };
    await done;
    const [storedSongs, storedPending] = await Promise.all([getAllSongs(), getAllPending()]);
    const storedSongIds = new Set(storedSongs.map(song => String(song.firestoreId || song.id)));
    const storedPendingIds = new Set(storedPending.map(item => String(item.firestoreId)));
    const missingSongs = legacySongs.filter(song => !storedSongIds.has(String(song.firestoreId || song.id)));
    const missingPending = legacyPending.filter(item => item && item.firestoreId && !storedPendingIds.has(String(item.firestoreId)));
    if (missingSongs.length || missingPending.length) {
      throw new Error('La migración quedó incompleta. Los datos heredados siguen intactos y se puede reintentar.');
    }
    const completeTx = database.transaction(metadataStoreName, 'readwrite');
    const complete = transactionDone(completeTx);
    completeTx.objectStore(metadataStoreName).put({
      key: LEGACY_MIGRATION_MARKER, completed: true, completedAt: Date.now(),
      songCount: legacySongs.length,
      pendingCount: legacyPending.filter(item => item && item.firestoreId).length
    });
    await complete;
    return {
      migratedSongs: legacySongs.length,
      migratedPending: legacyPending.filter(item => item && item.firestoreId).length,
      backupsPreserved: true,
      alreadyMigrated: false
    };
  }

  async function initialize() {
    const database = await openDatabase();
    const migration = await migrateLegacyData(database);
    const [songs, pending] = await Promise.all([getAllSongs(), getAllPending()]);
    return { songs, pending, migration };
  }

  async function getAllSongs() {
    const database = await openDatabase();
    const tx = database.transaction(SONGS_STORE, 'readonly');
    const records = await requestResult(tx.objectStore(SONGS_STORE).getAll());
    return records.map(({ storageKey, ...song }) => song);
  }

  async function replaceSongs(songs) {
    const database = await openDatabase();
    const tx = database.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    const songsStore = tx.objectStore(SONGS_STORE);
    const pendingStore = tx.objectStore(PENDING_STORE);
    songsStore.clear();
    songs.forEach(song => songsStore.put(songRecord(song)));
    const pendingRequest = pendingStore.getAll();
    pendingRequest.onsuccess = () => {
      for (const operation of pendingRequest.result || []) {
        const id = String(operation.firestoreId);
        songsStore.delete(id);
        if (operation.type === 'set' && operation.data) {
          songsStore.put(songRecord({
            ...operation.data,
            id: operation.data.id || id,
            firestoreId: operation.data.firestoreId || id
          }));
        }
      }
    };
    await done;
  }

  async function mergeBackupData(songs, pending) {
    if (!Array.isArray(songs) || !Array.isArray(pending)) {
      throw new Error('El contenido del respaldo no es válido.');
    }
    const database = await openDatabase();
    const tx = database.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    const songStore = tx.objectStore(SONGS_STORE);
    const pendingStore = tx.objectStore(PENDING_STORE);
    const result = {
      addedSongs: 0,
      skippedSongs: 0,
      addedPending: 0,
      skippedPending: 0
    };

    songs.forEach(song => {
      const normalizedSong = {
        ...song,
        id: song.id || song.firestoreId,
        firestoreId: song.firestoreId || song.id
      };
      const record = songRecord(normalizedSong);
      const request = songStore.get(record.storageKey);
      request.onsuccess = () => {
        if (request.result) {
          result.skippedSongs++;
          return;
        }
        songStore.add(record);
        result.addedSongs++;
      };
    });

    pending.forEach(operation => {
      const key = String(operation.firestoreId || '');
      if (!key || !operation.operationId || !operation.authUid) {
        result.skippedPending++;
        return;
      }
      const request = pendingStore.get(key);
      request.onsuccess = () => {
        if (request.result) {
          // Nunca sustituimos una operación local, aunque el archivo sea más reciente.
          result.skippedPending++;
          return;
        }
        pendingStore.add(operation);
        result.addedPending++;
      };
    });

    await done;
    return result;
  }

  async function putSong(song) {
    const database = await openDatabase();
    const tx = database.transaction(SONGS_STORE, 'readwrite');
    tx.objectStore(SONGS_STORE).put(songRecord(song));
    await transactionDone(tx);
  }

  async function saveSongAndQueue(song, operation) {
    if (!operation || !operation.firestoreId || !operation.authUid) {
      throw new Error('El cambio pendiente debe conservar el identificador y la cuenta que lo originó.');
    }
    const database = await openDatabase();
    const tx = database.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    let identityConflict = false;
    const done = transactionDone(tx).catch(error => {
      if (identityConflict) {
        throw new Error('Esta canción tiene un cambio pendiente de otra cuenta. Inicia sesión con esa cuenta para sincronizarlo antes de continuar.');
      }
      throw error;
    });
    const pendingStore = tx.objectStore(PENDING_STORE);
    const request = pendingStore.get(String(operation.firestoreId));
    request.onsuccess = () => {
      const existing = request.result;
      // La comprobación y la escritura ocurren dentro de la misma transacción
      // IndexedDB, evitando carreras entre pestañas o instalaciones abiertas.
      if (existing && existing.authUid !== operation.authUid) {
        identityConflict = true;
        tx.abort();
        return;
      }
      tx.objectStore(SONGS_STORE).put(songRecord(song));
      pendingStore.put(operation);
    };
    await done;
  }

  async function deleteSong(id) {
    const database = await openDatabase();
    const tx = database.transaction(SONGS_STORE, 'readwrite');
    tx.objectStore(SONGS_STORE).delete(String(id));
    await transactionDone(tx);
  }

  async function deleteSongAndQueue(id, operation) {
    if (!operation || !operation.firestoreId || !operation.authUid) {
      throw new Error('La eliminación pendiente debe conservar el identificador y la cuenta que la originó.');
    }
    const database = await openDatabase();
    const tx = database.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    let identityConflict = false;
    const done = transactionDone(tx).catch(error => {
      if (identityConflict) {
        throw new Error('Esta canción tiene un cambio pendiente de otra cuenta. Sincronízalo antes de eliminarla.');
      }
      throw error;
    });
    const pendingStore = tx.objectStore(PENDING_STORE);
    const request = pendingStore.get(String(operation.firestoreId));
    request.onsuccess = () => {
      const existing = request.result;
      if (existing && existing.authUid !== operation.authUid) {
        identityConflict = true;
        tx.abort();
        return;
      }
      tx.objectStore(SONGS_STORE).delete(String(id));
      pendingStore.put(operation);
    };
    await done;
  }

  async function getAllPending() {
    const database = await openDatabase();
    const tx = database.transaction(PENDING_STORE, 'readwrite');
    const pendingStore = tx.objectStore(PENDING_STORE);
    const request = pendingStore.getAll();
    const done = transactionDone(tx);
    const operations = await new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const records = request.result.map(operation =>
          operation.operationId ? operation : { ...operation, operationId: createOperationId() }
        );
        records.forEach((operation, index) => {
          if (!request.result[index].operationId) pendingStore.put(operation);
        });
        resolve(records);
      };
      request.onerror = () => reject(request.error || new Error('No se pudo leer la cola de sincronización.'));
    });
    await done;
    return operations;
  }

  async function putPending(operation) {
    if (!operation || !operation.firestoreId || !operation.authUid) {
      throw new Error('La operación pendiente debe conservar el identificador y la cuenta que la originó.');
    }
    const database = await openDatabase();
    const tx = database.transaction(PENDING_STORE, 'readwrite');
    let identityConflict = false;
    const done = transactionDone(tx).catch(error => {
      if (identityConflict) {
        throw new Error('Esta canción tiene un cambio pendiente de otra cuenta. Inicia sesión con esa cuenta para sincronizarlo antes de continuar.');
      }
      throw error;
    });
    const store = tx.objectStore(PENDING_STORE);
    const request = store.get(String(operation.firestoreId));
    request.onsuccess = () => {
      const existing = request.result;
      // Incluso las escrituras auxiliares deben respetar la identidad que
      // ya ocupa la clave, incluyendo operaciones legacy sin UID.
      if (existing && existing.authUid !== operation.authUid) {
        identityConflict = true;
        tx.abort();
        return;
      }
      store.put(operation);
    };
    await done;
  }

  async function removePending(firestoreId, expectedIdentity = null) {
    const database = await openDatabase();
    const tx = database.transaction(PENDING_STORE, 'readwrite');
    const pendingStore = tx.objectStore(PENDING_STORE);
    const request = pendingStore.get(String(firestoreId));
    request.onsuccess = () => {
      const existing = request.result;
      if (existing && (expectedIdentity === null || existing.authUid === expectedIdentity || existing.operationId === expectedIdentity)) pendingStore.delete(String(firestoreId));
    };
    await transactionDone(tx);
  }

  global.CancioneroOfflineStore = {
    initialize, getAllSongs, replaceSongs, mergeBackupData, putSong, saveSongAndQueue, deleteSong, deleteSongAndQueue,
    getAllPending, putPending, removePending
  };
})(window);
