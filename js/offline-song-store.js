/* IndexedDB para catálogo y cola offline de producción.
 * La migración es aditiva e idempotente: nunca elimina las claves heredadas.
 * Las claves church_songs y church_firestore_pending_sync_v1 se conservan como respaldo.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'cancionero_offline';
  const DB_VERSION = 2;
  const SONGS_STORE = 'songs';
  const PENDING_STORE = 'pendingSync';
  const META_STORE = 'metadata';
  const LEGACY_MIGRATION_MARKER = 'legacyMigrationV1';
  const LEGACY_SONGS_KEY = 'church_songs';
  const LEGACY_PENDING_KEY = 'church_firestore_pending_sync_v1';
  let dbPromise;

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Error de IndexedDB.'));
    });
  }
  function transactionDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('Falló la transacción local.'));
    });
  }
  function openDatabase() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) return reject(new Error('IndexedDB no está disponible en este navegador.'));
      const request = global.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SONGS_STORE)) db.createObjectStore(SONGS_STORE, { keyPath: 'storageKey' });
        if (!db.objectStoreNames.contains(PENDING_STORE)) db.createObjectStore(PENDING_STORE, { keyPath: 'firestoreId' });
        if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('No se pudo abrir IndexedDB.'));
      request.onblocked = () => reject(new Error('IndexedDB está bloqueado por otra versión abierta de Cancionero.'));
    }).catch(error => { dbPromise = null; throw error; });
    return dbPromise;
  }
  function songKey(song) {
    const id = song && (song.firestoreId || song.id);
    if (id === undefined || id === null || String(id) === '') throw new Error('Canción sin identificador.');
    return String(id);
  }
  function normalizeSong(song) { return { ...song, storageKey: songKey(song) }; }
  async function getAllSongs() {
    const db = await openDatabase();
    const tx = db.transaction(SONGS_STORE, 'readonly');
    const rows = await requestResult(tx.objectStore(SONGS_STORE).getAll());
    return rows.map(({ storageKey, ...song }) => song);
  }
  async function getAllPending() {
    const db = await openDatabase();
    const tx = db.transaction(PENDING_STORE, 'readonly');
    return requestResult(tx.objectStore(PENDING_STORE).getAll());
  }
  async function migrateLegacyData() {
    const db = await openDatabase();

    // La marca vive en IndexedDB, no en localStorage. Una vez verificada la
    // migración, el respaldo antiguo deja de ser una fuente de importación.
    // Esto evita resucitar cantos eliminados o pendientes ya sincronizados.
    {
      const tx = db.transaction(META_STORE, 'readonly');
      const marker = await requestResult(tx.objectStore(META_STORE).get(LEGACY_MIGRATION_MARKER));
      if (marker && marker.completed === true) {
        return { migratedSongs: 0, migratedPending: 0, backupsPreserved: true, alreadyMigrated: true };
      }
    }

    let legacySongs = [], legacyPending = [];
    // Las claves antiguas son respaldos: nunca se modifican ni eliminan aquí.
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

    const tx = db.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    const songsStore = tx.objectStore(SONGS_STORE);
    const pendingStore = tx.objectStore(PENDING_STORE);

    const songsRequest = songsStore.getAll();
    songsRequest.onsuccess = () => {
      const existing = new Set((songsRequest.result || []).map(row => String(row.storageKey)));
      for (const song of legacySongs) {
        const key = songKey(song);
        if (!existing.has(key)) {
          songsStore.put(normalizeSong(song));
          existing.add(key);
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
          pendingStore.put({ ...item, firestoreId: key });
          existing.add(key);
        }
      }
    };

    await done;
    const [storedSongs, storedPending] = await Promise.all([getAllSongs(), getAllPending()]);
    const storedSongIds = new Set(storedSongs.map(songKey));
    const storedPendingIds = new Set(storedPending.map(item => String(item.firestoreId)));
    const missingSongs = legacySongs.filter(song => !storedSongIds.has(songKey(song)));
    const missingPending = legacyPending.filter(item => item && item.firestoreId && !storedPendingIds.has(String(item.firestoreId)));
    if (missingSongs.length || missingPending.length) {
      throw new Error('La migración quedó incompleta. Los datos heredados siguen intactos y se puede reintentar.');
    }

    // La marca se escribe únicamente después de comprobar todos los IDs.
    // Si el navegador se cierra antes de esta escritura, la migración puede
    // repetirse de forma aditiva sin perder ni sobrescribir registros.
    const markerTx = db.transaction(META_STORE, 'readwrite');
    const markerDone = transactionDone(markerTx);
    markerTx.objectStore(META_STORE).put({
      key: LEGACY_MIGRATION_MARKER,
      completed: true,
      completedAt: Date.now(),
      songCount: legacySongs.length,
      pendingCount: legacyPending.filter(item => item && item.firestoreId).length
    });
    await markerDone;

    return {
      migratedSongs: legacySongs.length,
      migratedPending: legacyPending.filter(item => item && item.firestoreId).length,
      backupsPreserved: true,
      alreadyMigrated: false
    };
  }
  async function initialize() {
    await openDatabase();
    const migration = await migrateLegacyData();
    const [songs, pending] = await Promise.all([getAllSongs(), getAllPending()]);
    return { songs, pending, migration };
  }
  async function replaceSongs(songs) {
    const db = await openDatabase();
    const tx = db.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    const songsStore = tx.objectStore(SONGS_STORE);
    const pendingStore = tx.objectStore(PENDING_STORE);
    songsStore.clear();
    songs.forEach(song => songsStore.put(normalizeSong(song)));

    // El snapshot remoto y la cola local se aplican en una misma transacción.
    // Así un guardado concurrente no puede desaparecer entre leer la cola y
    // reemplazar el catálogo completo.
    const pendingRequest = pendingStore.getAll();
    pendingRequest.onsuccess = () => {
      for (const operation of pendingRequest.result || []) {
        const id = String(operation.firestoreId);
        songsStore.delete(id);
        if (operation.type === 'set' && operation.data) {
          songsStore.put(normalizeSong({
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
    const db = await openDatabase();
    const tx = db.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    const songsStore = tx.objectStore(SONGS_STORE);
    const pendingStore = tx.objectStore(PENDING_STORE);
    const result = { addedSongs: 0, skippedSongs: 0, addedPending: 0, skippedPending: 0 };

    songs.forEach(song => {
      if (!song || !(song.id || song.firestoreId)) {
        result.skippedSongs++;
        return;
      }
      const normalizedSong = {
        ...song,
        id: song.id || song.firestoreId,
        firestoreId: song.firestoreId || song.id
      };
      const record = normalizeSong(normalizedSong);
      const request = songsStore.get(record.storageKey);
      request.onsuccess = () => {
        if (request.result) {
          result.skippedSongs++;
          return;
        }
        songsStore.add(record);
        result.addedSongs++;
      };
    });

    pending.forEach(operation => {
      const key = String(operation && operation.firestoreId || '');
      if (!key || !operation.operationId || !operation.authUid) {
        result.skippedPending++;
        return;
      }
      const request = pendingStore.get(key);
      request.onsuccess = () => {
        if (request.result) {
          // El respaldo nunca reemplaza una operación local existente.
          result.skippedPending++;
          return;
        }
        pendingStore.add({ ...operation, firestoreId: key });
        result.addedPending++;
      };
    });

    await done;
    return result;
  }

  async function putSong(song) {
    const db = await openDatabase(), tx = db.transaction(SONGS_STORE, 'readwrite');
    tx.objectStore(SONGS_STORE).put(normalizeSong(song));
    await transactionDone(tx);
  }
  async function saveSongAndQueue(song, operation) {
    if (!operation || !operation.firestoreId || !operation.authUid) throw new Error('Operación pendiente sin identificador o propietario.');
    const db = await openDatabase(), tx = db.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    let ownershipConflict = false;
    const pendingStore = tx.objectStore(PENDING_STORE);
    const check = pendingStore.get(String(operation.firestoreId));
    check.onsuccess = () => {
      const existing = check.result;
      if (existing && existing.authUid !== operation.authUid) {
        ownershipConflict = true;
        return;
      }
      tx.objectStore(SONGS_STORE).put(normalizeSong(song));
      pendingStore.put({ ...operation, firestoreId: String(operation.firestoreId) });
    };
    await done;
    if (ownershipConflict) throw new Error('El canto conserva una operación pendiente de otra cuenta; no se modificó.');
  }
  async function deleteSongAndQueue(id, operation) {
    if (!operation || !operation.firestoreId || !operation.authUid) throw new Error('Operación pendiente sin identificador o propietario.');
    const db = await openDatabase(), tx = db.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    const done = transactionDone(tx);
    let ownershipConflict = false;
    const pendingStore = tx.objectStore(PENDING_STORE);
    const check = pendingStore.get(String(operation.firestoreId));
    check.onsuccess = () => {
      const existing = check.result;
      if (existing && existing.authUid !== operation.authUid) {
        // No emitir escrituras si otra cuenta es propietaria de la cola.
        // Dejar que la transacción vacía complete normalmente y reportar el conflicto.
        ownershipConflict = true;
        return;
      }
      tx.objectStore(SONGS_STORE).delete(String(id));
      pendingStore.put({ ...operation, firestoreId: String(operation.firestoreId) });
    };
    await done;
    if (ownershipConflict) throw new Error('El canto conserva una operación pendiente de otra cuenta; no se eliminó.');
  }
  async function deleteSong(id) {
    const db = await openDatabase(), tx = db.transaction(SONGS_STORE, 'readwrite');
    tx.objectStore(SONGS_STORE).delete(String(id));
    await transactionDone(tx);
  }
  async function putPending(operation) {
    if (!operation || !operation.firestoreId) throw new Error('Operación pendiente sin identificador.');
    const db = await openDatabase(), tx = db.transaction(PENDING_STORE, 'readwrite');
    tx.objectStore(PENDING_STORE).put(operation);
    await transactionDone(tx);
  }
  async function removePending(id, expectedIdentity = null) {
    const db = await openDatabase(), tx = db.transaction(PENDING_STORE, 'readwrite');
    const done = transactionDone(tx);
    const store = tx.objectStore(PENDING_STORE);
    const check = store.get(String(id));
    check.onsuccess = () => {
      const existing = check.result;
      // Se aceptan ambos contratos: UID (versiones productivas previas) o
      // operationId (protege frente a una escritura concurrente más reciente).
      if (existing && (expectedIdentity === null ||
          existing.authUid === expectedIdentity ||
          existing.operationId === expectedIdentity)) {
        store.delete(String(id));
      }
    };
    await done;
  }
  global.CancioneroOfflineStore = {
    initialize, getAllSongs, getAllPending, replaceSongs, mergeBackupData, putSong,
    saveSongAndQueue, deleteSongAndQueue, deleteSong, putPending, removePending
  };
})(window);
