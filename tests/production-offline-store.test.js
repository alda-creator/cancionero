'use strict';

const assert = require('node:assert/strict');
require('fake-indexeddb/auto');

global.window = global;

function createStorage(initial) {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    snapshot() { return Object.fromEntries(values.entries()); }
  };
}

require('../js/production-offline-store.js');
const createStore = global.CancioneroProductionOfflineStoreFactory;

async function run() {
  const originalSongs = [
    { id: 'community-1', firestoreId: 'community-1', title: 'Canto comunitario 1', lyrics: 'Letra íntegra 1' },
    { id: 'community-2', firestoreId: 'community-2', title: 'Canto comunitario 2', lyrics: 'Letra íntegra 2' }
  ];
  const originalQueue = [
    { type: 'set', firestoreId: 'community-1', data: { title: 'Edición antigua' } },
    { type: 'delete', firestoreId: 'old-song' }
  ];
  const storage = createStorage({
    church_songs: JSON.stringify(originalSongs),
    church_firestore_pending_sync_v1: JSON.stringify(originalQueue),
    church_song_set: JSON.stringify(['community-1', 'community-2']),
    church_notation: 'latino'
  });
  const before = storage.snapshot();
  const store = createStore({
    dbName: 'cancionero_prod_offline_test_main',
    indexedDB: global.indexedDB,
    storage
  });

  const migration = await store.migrateLegacyData();
  assert.deepEqual(migration, {
    alreadyVerified: false,
    songsImported: 2,
    legacyPendingPreserved: 2
  });

  const songs = await store.getAllSongs();
  assert.equal(songs.length, 2);
  assert.deepEqual(songs, originalSongs, 'Las canciones deben conservar sus campos y contenido.');
  assert.deepEqual(await store.getLegacyPending(), [
    {
      legacyKey: 'legacy_00000000',
      sourceKey: 'church_firestore_pending_sync_v1',
      reviewOnly: true,
      reason: 'La cola anterior no acredita de forma fiable el UID que originó la operación.',
      operation: originalQueue[0]
    },
    {
      legacyKey: 'legacy_00000001',
      sourceKey: 'church_firestore_pending_sync_v1',
      reviewOnly: true,
      reason: 'La cola anterior no acredita de forma fiable el UID que originó la operación.',
      operation: originalQueue[1]
    }
  ]);
  assert.equal((await store.getStatus()).pending, 0,
    'La cola heredada jamás debe aparecer en la cola sincronizable.');
  assert.deepEqual(storage.snapshot(), before,
    'Las claves church_* y las preferencias deben permanecer idénticas.');

  const secondMigration = await store.migrateLegacyData();
  assert.equal(secondMigration.alreadyVerified, true,
    'La migración debe ser idempotente.');
  assert.equal((await store.getAllSongs()).length, 2);
  assert.equal((await store.getLegacyPending()).length, 2);

  // Una operación nueva puede usar el mismo ID que una operación legacy:
  // ambas colas están aisladas y la antigua no bloquea ni se atribuye.
  const operation = {
    type: 'set',
    firestoreId: 'community-1',
    authUid: 'google-user-A',
    operationId: 'operation-A-1',
    data: { title: 'Cambio nuevo autenticado' }
  };
  await store.saveSongAndQueue(
    { id: 'community-1', firestoreId: 'community-1', title: 'Cambio nuevo autenticado' },
    operation
  );
  assert.deepEqual(await store.getPendingForAccount('google-user-A'), [operation]);
  assert.deepEqual(await store.getPendingForAccount('google-user-B'), []);
  assert.equal((await store.getLegacyPending()).length, 2);

  await assert.rejects(
    store.saveSongAndQueue(
      { id: 'community-1', firestoreId: 'community-1', title: 'No debe reemplazar' },
      { ...operation, authUid: 'google-user-B', operationId: 'operation-B-1' }
    ),
    'Una cuenta diferente no debe reemplazar una operación pendiente existente.'
  );
  assert.equal((await store.getAllSongs()).find(song => song.id === 'community-1').title,
    'Cambio nuevo autenticado');

  await store.removePending('community-1', operation.operationId, 'google-user-B');
  assert.equal((await store.getPendingForAccount('google-user-A')).length, 1,
    'Un UID distinto no puede retirar la operación.');
  await store.removePending('community-1', 'operation-antigua', 'google-user-A');
  assert.equal((await store.getPendingForAccount('google-user-A')).length, 1,
    'Un operationId distinto no puede retirar la operación actual.');
  await store.removePending('community-1', operation.operationId, 'google-user-A');
  assert.equal((await store.getPendingForAccount('google-user-A')).length, 0);

  // Si la clave aún no existe, no se marca la migración como terminada.
  const lateStorage = createStorage({});
  const lateStore = createStore({
    dbName: 'cancionero_prod_offline_test_late',
    indexedDB: global.indexedDB,
    storage: lateStorage
  });
  assert.equal((await lateStore.migrateLegacyData()).skipped, true);
  lateStorage.setItem('church_songs', JSON.stringify([{
    id: 'late-song', firestoreId: 'late-song', title: 'Apareció después'
  }]));
  assert.equal((await lateStore.migrateLegacyData()).songsImported, 1);
  assert.equal((await lateStore.getAllSongs()).length, 1);

  // JSON inválido e IDs duplicados cancelan la importación sin tocar la fuente.
  const malformedStorage = createStorage({ church_songs: '{inválido' });
  const malformedStore = createStore({
    dbName: 'cancionero_prod_offline_test_malformed',
    indexedDB: global.indexedDB,
    storage: malformedStorage
  });
  await assert.rejects(malformedStore.migrateLegacyData(), /JSON inválido/);
  assert.equal((await malformedStore.getStatus()).songs, 0);
  assert.equal(malformedStorage.getItem('church_songs'), '{inválido');

  const duplicateStorage = createStorage({
    church_songs: JSON.stringify([
      { id: 'duplicate', title: 'Primera' },
      { id: 'duplicate', title: 'Segunda' }
    ])
  });
  const duplicateStore = createStore({
    dbName: 'cancionero_prod_offline_test_duplicate',
    indexedDB: global.indexedDB,
    storage: duplicateStorage
  });
  await assert.rejects(duplicateStore.migrateLegacyData(), /IDs repetidos/);
  assert.equal((await duplicateStore.getStatus()).songs, 0);

  console.log('Production offline IndexedDB behavior tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
