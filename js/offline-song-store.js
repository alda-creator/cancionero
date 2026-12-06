/* IndexedDB para catálogo y cola offline de producción.
 * La migración es aditiva e idempotente: nunca elimina las claves heredadas.
 * Las claves church_songs y church_firestore_pending_sync_v1 se conservan como respaldo.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'cancionero_offline';
  const DB_VERSION = 1;
  const SONGS_STORE = 'songs';
  const PENDING_STORE = 'pendingSync';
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

    const db = await openDatabase();
    const tx = db.transaction([SONGS_STORE, PENDING_STORE], 'readwrite');
    // Registrar los eventos de finalización antes de emitir solicitudes.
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
    return {
      migratedSongs: legacySongs.length,
      migratedPending: legacyPending.filter(item => item && item.firestoreId).length,
      backupsPreserved: true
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
  async function removePending(id, expectedAuthUid = null) {
    const db = await openDatabase(), tx = db.transaction(PENDING_STORE, 'readwrite');
    const done = transactionDone(tx);
    const store = tx.objectStore(PENDING_STORE);
    const check = store.get(String(id));
    check.onsuccess = () => {
      const existing = check.result;
      if (existing && (expectedAuthUid === null || existing.authUid === expectedAuthUid)) {
        store.delete(String(id));
      }
    };
    await done;
  }
  global.CancioneroOfflineStore = {
    initialize, getAllSongs, getAllPending, replaceSongs, putSong,
    saveSongAndQueue, deleteSongAndQueue, deleteSong, putPending, removePending
  };
})(window);
