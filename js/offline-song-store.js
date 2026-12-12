/* Almacenamiento offline del catálogo y de la cola de sincronización.
 * IndexedDB evita serializar cientos de canciones en una única clave localStorage.
 * Las claves heredadas se conservan hasta verificar la migración completa.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'cancionero_lab_offline';
  const DB_VERSION = 1;
  const SONGS_STORE = 'songs';
  const PENDING_STORE = 'pendingSync';
  const LEGACY_SONGS_KEY = 'cancionero_lab_songs';
  const LEGACY_PENDING_KEY = 'cancionero_lab_firestore_pending_sync_v1';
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

  function songRecord(song) {
    const key = song && (song.firestoreId || song.id);
    if (!key) throw new Error('No se puede almacenar una canción sin identificador.');
    return { ...song, storageKey: String(key) };
  }

  async function countStore(database, storeName) {
    const tx = database.transaction(storeName, 'readonly');
    return requestResult(tx.objectStore(storeName).count());
  }

  async function migrateLegacyData(database) {
    let legacySongs = [];
    let legacyPending = [];
    try {
      const rawSongs = global.localStorage.getItem(LEGACY_SONGS_KEY);
      if (rawSongs) {
        const parsed = JSON.parse(rawSongs);
        if (Array.isArray(parsed)) legacySongs = parsed;
      }
    } catch (error) {
      console.warn('No se pudo leer la copia anterior de canciones; se conserva intacta.', error);
    }
    try {
      const rawPending = global.localStorage.getItem(LEGACY_PENDING_KEY);
      if (rawPending) {
        const parsed = JSON.parse(rawPending);
        if (Array.isArray(parsed)) legacyPending = parsed;
      }
    } catch (error) {
      console.warn('No se pudo leer la cola anterior; se conserva intacta.', error);
    }

    const [songCount, pendingCount] = await Promise.all([
      countStore(database, SONGS_STORE),
      countStore(database, PENDING_STORE)
    ]);
    const migrateSongs = songCount === 0 && legacySongs.length > 0;
    const migratePending = pendingCount === 0 && legacyPending.length > 0;
    if (!migrateSongs && !migratePending) return { migratedSongs: false, migratedPending: false };

    const stores = [];
    if (migrateSongs) stores.push(SONGS_STORE);
    if (migratePending) stores.push(PENDING_STORE);
    const tx = database.transaction(stores, 'readwrite');
    if (migrateSongs) {
      const store = tx.objectStore(SONGS_STORE);
      legacySongs.forEach(song => store.put(songRecord(song)));
    }
    if (migratePending) {
      const store = tx.objectStore(PENDING_STORE);
      legacyPending.forEach(item => {
        if (item && item.firestoreId) store.put({ ...item, operationId: item.operationId || createOperationId() });
      });
    }
    await transactionDone(tx);

    // Verificamos persistencia antes de retirar las claves grandes heredadas.
    const [verifiedSongs, verifiedPending] = await Promise.all([
      countStore(database, SONGS_STORE),
      countStore(database, PENDING_STORE)
    ]);
    if (migrateSongs && verifiedSongs < legacySongs.length) {
      throw new Error('La migración local de canciones quedó incompleta; se conserva la copia anterior.');
    }
    if (migratePending && verifiedPending < legacyPending.filter(item => item && item.firestoreId).length) {
      throw new Error('La migración de cambios pendientes quedó incompleta; se conserva la cola anterior.');
    }
    try {
      if (migrateSongs) global.localStorage.removeItem(LEGACY_SONGS_KEY);
      if (migratePending) global.localStorage.removeItem(LEGACY_PENDING_KEY);
    } catch (error) {
      console.warn('La migración se verificó, pero no se pudo liberar el almacenamiento anterior.', error);
    }
    return { migratedSongs: migrateSongs, migratedPending: migratePending };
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
    const tx = database.transaction(SONGS_STORE, 'readwrite');
    const store = tx.objectStore(SONGS_STORE);
    store.clear();
    songs.forEach(song => store.put(songRecord(song)));
    await transactionDone(tx);
  }

  // Incorpora un respaldo sin reemplazar canciones ni operaciones existentes.
  // Todas las comprobaciones y altas se ejecutan en una única transacción IDB.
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

  async function removePending(firestoreId, expectedOperationId) {
    const database = await openDatabase();
    const tx = database.transaction(PENDING_STORE, 'readwrite');
    const pendingStore = tx.objectStore(PENDING_STORE);
    const request = pendingStore.get(String(firestoreId));
    request.onsuccess = () => {
      const current = request.result;
      if (current && current.operationId === expectedOperationId) pendingStore.delete(String(firestoreId));
    };
    await transactionDone(tx);
  }

  global.CancioneroOfflineStore = {
    initialize, getAllSongs, replaceSongs, mergeBackupData, putSong, saveSongAndQueue, deleteSong, deleteSongAndQueue,
    getAllPending, putPending, removePending
  };
})(window);
