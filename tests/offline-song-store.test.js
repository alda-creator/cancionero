const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function run() {
  // Simulador pequeño de IndexedDB: ejecuta solicitudes de forma asíncrona
  // y mantiene activa la transacción mientras una petición crea otras peticiones.
  class FakeTransaction {
    constructor(database, names) {
      this.database = database;
      this.names = Array.isArray(names) ? names : [names];
      this.pending = 0;
      this.finished = false;
      this.completionScheduled = false;
      this.oncomplete = null;
      this.onabort = null;
      this.onerror = null;
      this.error = null;
    }
    objectStore(name) {
      if (!this.names.includes(name)) throw new Error('Object store fuera de la transacción: ' + name);
      const data = this.database.stores.get(name);
      const keyPath = this.database.keyPaths.get(name);
      return {
        getAll: () => this.request(() => Array.from(data.values()).map(value => ({ ...value }))),
        get: key => this.request(() => data.has(key) ? { ...data.get(key) } : undefined),
        put: value => this.request(() => {
          const key = value[keyPath];
          if (key === undefined) throw new Error('Falta la clave ' + keyPath);
          data.set(key, { ...value });
          return key;
        }),
        add: value => this.request(() => {
          const key = value[keyPath];
          if (key === undefined) throw new Error('Falta la clave ' + keyPath);
          if (data.has(key)) throw new Error('Clave duplicada: ' + key);
          data.set(key, { ...value });
          return key;
        }),
        delete: key => this.request(() => data.delete(key)),
        clear: () => this.request(() => data.clear())
      };
    }
    request(action) {
      const request = { result: undefined, error: null, onsuccess: null, onerror: null };
      this.pending++;
      queueMicrotask(() => {
        try {
          request.result = action();
          if (request.onsuccess) request.onsuccess({ target: request });
        } catch (error) {
          request.error = error;
          this.error = error;
          if (request.onerror) request.onerror({ target: request });
          if (this.onabort) this.onabort();
        } finally {
          this.pending--;
          this.maybeComplete();
        }
      });
      return request;
    }
    maybeComplete() {
      if (this.pending || this.finished || this.completionScheduled) return;
      this.completionScheduled = true;
      queueMicrotask(() => {
        this.completionScheduled = false;
        if (this.pending || this.finished) return;
        this.finished = true;
        if (this.oncomplete) this.oncomplete();
      });
    }
  }

  class FakeDatabase {
    constructor() {
      this.stores = new Map();
      this.keyPaths = new Map();
      this.objectStoreNames = { contains: name => this.stores.has(name) };
    }
    createObjectStore(name, options) {
      this.stores.set(name, new Map());
      this.keyPaths.set(name, options.keyPath);
    }
    transaction(names) { return new FakeTransaction(this, names); }
  }

  const databases = new Map();
  const fakeIndexedDB = {
    open(name) {
      const request = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        let database = databases.get(name);
        const isNew = !database;
        if (!database) {
          database = new FakeDatabase();
          databases.set(name, database);
        }
        request.result = database;
        if (isNew && request.onupgradeneeded) request.onupgradeneeded({ target: request });
        if (request.onsuccess) request.onsuccess({ target: request });
      });
      return request;
    }
  };

  const legacySongs = [
    { id: 'official-1', title: 'Himno original', rawText: 'letra' },
    { id: 'official-2', title: 'Segundo himno', rawText: 'letra 2' }
  ];
  const legacyPending = [
    { type: 'set', firestoreId: 'community-1', authUid: 'google-user-a', data: { id: 'community-1', title: 'Pendiente' } }
  ];
  const values = new Map([
    ['church_songs', JSON.stringify(legacySongs)],
    ['church_firestore_pending_sync_v1', JSON.stringify(legacyPending)]
  ]);
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
  const context = vm.createContext({
    window: { indexedDB: fakeIndexedDB, localStorage },
    console
  });
  const source = fs.readFileSync('js/offline-song-store.js', 'utf8');
  vm.runInContext(source, context, { filename: 'offline-song-store.js' });
  const store = context.window.CancioneroOfflineStore;

  const first = await store.initialize();
  assert.equal(first.songs.length, 2, 'Debe migrar todas las canciones heredadas');
  assert.equal(first.pending.length, 1, 'Debe migrar la cola heredada');
  assert.equal(first.pending[0].authUid, 'google-user-a', 'Debe conservar el propietario de la operación');
  assert.equal(values.get('church_songs'), JSON.stringify(legacySongs), 'Debe conservar intacto el respaldo del catálogo');
  assert.equal(values.get('church_firestore_pending_sync_v1'), JSON.stringify(legacyPending), 'Debe conservar intacto el respaldo de la cola');

  // La migración se ejecuta una sola vez. El respaldo permanece intacto,
  // pero ya no puede resucitar registros eliminados ni importar datos obsoletos.
  await store.putSong({ id: 'official-1', title: 'Versión local actualizada' });
  const staleLegacyBackup = JSON.stringify([
    { id: 'official-1', title: 'Versión heredada antigua' },
    { id: 'official-2', title: 'Segundo himno', rawText: 'letra 2' },
    { id: 'official-3', title: 'Himno agregado después', rawText: 'letra 3' }
  ]);
  values.set('church_songs', staleLegacyBackup);
  const second = await store.initialize();
  assert.equal(second.songs.length, 2, 'La migración completada no debe reimportar cambios del respaldo');
  assert.equal(second.songs.find(song => song.id === 'official-1').title, 'Versión local actualizada', 'No debe sobrescribir un registro ya presente');
  assert.ok(!second.songs.some(song => song.id === 'official-3'), 'No debe volver a consultar el respaldo como fuente viva');

  // Canción y cola se guardan juntas; la cola conserva authUid hasta confirmación.
  const queuedSong = { id: 'community-2', title: 'Guardado offline' };
  const operation = { type: 'set', firestoreId: 'community-2', authUid: 'google-user-b', data: queuedSong };
  await store.saveSongAndQueue(queuedSong, operation);
  assert.ok((await store.getAllSongs()).some(song => song.id === 'community-2'));
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'community-2' && item.authUid === 'google-user-b'));
  await assert.rejects(
    store.saveSongAndQueue({ id: 'community-2', title: 'Intento de otra cuenta' }, {
      type: 'set', firestoreId: 'community-2', authUid: 'google-user-a',
      data: { id: 'community-2', title: 'Intento de otra cuenta' }
    }),
    /otra cuenta/
  );
  assert.equal((await store.getAllSongs()).find(song => song.id === 'community-2').title, 'Guardado offline',
    'Una cuenta distinta no debe sobrescribir la canción pendiente');
  await assert.rejects(
    store.deleteSongAndQueue('community-2', {
      type: 'delete', firestoreId: 'community-2', authUid: 'google-user-a'
    }),
    /otra cuenta/
  );
  assert.equal((await store.getAllSongs()).find(song => song.id === 'community-2').title, 'Guardado offline',
    'Una cuenta distinta no debe eliminar la canción pendiente');
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'community-2' && item.authUid === 'google-user-b'),
    'El intento de borrado no debe alterar la cola de otra cuenta');
  await store.removePending('community-2', 'google-user-a');
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'community-2' && item.authUid === 'google-user-b'),
    'Una cuenta distinta no debe eliminar la cola pendiente');
  await store.removePending('community-2', 'google-user-b');
  assert.ok(!(await store.getAllPending()).some(item => item.firestoreId === 'community-2'));
  await store.removePending('community-1', 'google-user-a');
  await store.deleteSong('official-2');
  const afterRemovalReload = await store.initialize();
  assert.ok(!afterRemovalReload.songs.some(song => song.id === 'official-2'), 'Un canto eliminado no debe reaparecer al reiniciar');
  assert.ok(!afterRemovalReload.pending.some(item => item.firestoreId === 'community-1'), 'Una operación completada no debe reaparecer al reiniciar');
  assert.equal(values.get('church_songs'), staleLegacyBackup, 'El respaldo antiguo debe permanecer byte por byte como estaba antes de eliminar');
  assert.equal(values.get('church_firestore_pending_sync_v1'), JSON.stringify(legacyPending), 'El respaldo de cola sigue intacto después de sincronizar');

  const deleteOperation = { type: 'delete', firestoreId: 'official-2', authUid: 'google-user-a' };
  await store.deleteSongAndQueue('official-2', deleteOperation);
  assert.ok(!(await store.getAllSongs()).some(song => song.id === 'official-2'));
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'official-2'));

  await store.saveSongAndQueue(
    { id: 'community-3', title: 'Cambio concurrente' },
    { type: 'set', firestoreId: 'community-3', authUid: 'google-user-b', data: { id: 'community-3', title: 'Cambio concurrente' } }
  );
  await store.replaceSongs([{ id: 'snapshot-1', title: 'Snapshot remoto' }]);
  const replaced = await store.getAllSongs();
  assert.equal(replaced.length, 2, 'El snapshot debe reemplazar el catálogo y conservar únicamente el cambio pendiente. IDs: ' + replaced.map(song => song.id).join(','));
  assert.ok(replaced.some(song => song.id === 'snapshot-1'));
  assert.ok(replaced.some(song => song.id === 'community-3' && song.title === 'Cambio concurrente'),
    'Un snapshot no debe borrar una escritura local concurrente');
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'official-2'), 'Reemplazar el catálogo no debe borrar la cola');

  const mergeResult = await store.mergeBackupData(
    [{ id: 'backup-song-1', title: 'Canción restaurada', rawText: 'Letra' }],
    [{
      type: 'set', firestoreId: 'backup-pending-1', authUid: 'google-user-c',
      operationId: 'backup-operation-1',
      data: { id: 'backup-pending-1', title: 'Cambio restaurado' }
    }]
  );
  assert.equal(mergeResult.addedSongs, 1);
  assert.equal(mergeResult.addedPending, 1);
  assert.ok((await store.getAllSongs()).some(song => song.id === 'backup-song-1'));
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'backup-pending-1'));
  const duplicateMerge = await store.mergeBackupData(
    [{ id: 'backup-song-1', title: 'No debe sobrescribir' }],
    [{
      type: 'set', firestoreId: 'backup-pending-1', authUid: 'google-user-c',
      operationId: 'new-backup-operation',
      data: { id: 'backup-pending-1', title: 'No debe sustituir la cola local' }
    }]
  );
  assert.equal(duplicateMerge.skippedSongs, 1);
  assert.equal(duplicateMerge.skippedPending, 1);
  assert.equal((await store.getAllSongs()).find(song => song.id === 'backup-song-1').title, 'Canción restaurada');
  await store.removePending('backup-pending-1', 'backup-operation-1');
  assert.ok(!(await store.getAllPending()).some(item => item.firestoreId === 'backup-pending-1'),
    'La sincronización puede retirar una operación por operationId sin eliminar una operación posterior.');

  // Regresión de producción: las instalaciones anteriores a v1.6.53
  // ya tenían "metadata". La versión nueva debe leerlas sin borrar ni recrear IDB.
  const legacyDatabase = new FakeDatabase();
  legacyDatabase.createObjectStore('songs', { keyPath: 'storageKey' });
  legacyDatabase.createObjectStore('pendingSync', { keyPath: 'firestoreId' });
  legacyDatabase.createObjectStore('metadata', { keyPath: 'key' });
  legacyDatabase.stores.get('songs').set('official-legacy', {
    storageKey: 'official-legacy', id: 'official-legacy', title: 'Himno conservado'
  });
  legacyDatabase.stores.get('metadata').set('legacyMigrationV1', {
    key: 'legacyMigrationV1', completed: true, songCount: 686
  });
  databases.set('cancionero_offline', legacyDatabase);
  const legacyContext = vm.createContext({
    window: { indexedDB: fakeIndexedDB, localStorage },
    console
  });
  vm.runInContext(source, legacyContext, { filename: 'offline-song-store-legacy-schema.js' });
  const legacyState = await legacyContext.window.CancioneroOfflineStore.initialize();
  assert.equal(legacyState.songs.length, 1, 'Debe recuperar canciones de IndexedDB productivo con almacén metadata');
  assert.equal(legacyState.songs[0].title, 'Himno conservado');
  assert.equal(legacyState.migration.alreadyMigrated, true, 'Debe respetar la marca de migración existente');

  console.log('IndexedDB migration, idempotency, legacy backups, atomic save/queue, account ownership, delete, snapshot and additive backup merge tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
