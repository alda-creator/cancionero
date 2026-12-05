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
    )
  );
  assert.equal((await store.getAllSongs()).find(song => song.id === 'community-1').title,
    'Cambio nuevo autenticado');

  // Dos cuentas pueden tener operaciones distintas en el mismo dispositivo.
  const operationB = {
    type: 'set', firestoreId: 'community-2', authUid: 'google-user-B',
    operationId: 'operation-B-2', data: { title: 'Cambio de B' }
  };
  await store.saveSongAndQueue(
    { id: 'community-2', firestoreId: 'community-2', title: 'Cambio de B' },
    operationB
  );
  assert.deepEqual(await store.getPendingForAccount('google-user-B'), [operationB]);
  assert.deepEqual(await store.getPendingForAccount('google-user-A'), [operation]);

  // Cambio de cuenta durante el vuelo: B no puede confirmar la operación de A.
  await assert.rejects(
    store.acknowledgePending('community-1', operation.operationId,
      'google-user-A', () => 'google-user-B', true),
    /cuenta activa cambió/
  );
  // Respuesta perdida o error remoto: la cola no se puede vaciar.
  await assert.rejects(
    store.acknowledgePending('community-1', operation.operationId,
      'google-user-A', () => 'google-user-A', false),
    /sin confirmación explícita/
  );
  assert.deepEqual(await store.getPendingForAccount('google-user-A'), [operation],
    'La operación sobrevive a la pérdida de confirmación y puede reintentarse con el mismo ID.');

  // La cuenta cambia después de iniciar la confirmación, mientras IndexedDB
  // resuelve la lectura: la identidad se vuelve a consultar dentro de la transacción.
  let identityChecks = 0;
  await assert.rejects(
    store.acknowledgePending('community-1', operation.operationId,
      'google-user-A', () => (++identityChecks === 1 ? 'google-user-A' : 'google-user-B'), true)
  );
  assert.deepEqual(await store.getPendingForAccount('google-user-A'), [operation],
    'Un cambio de cuenta durante la confirmación no debe retirar la operación.');

  const staleAcknowledgement = await store.acknowledgePending('community-1', 'operation-antigua',
    'google-user-A', () => 'google-user-A', true);
  assert.equal(staleAcknowledgement.acknowledged, false,
    'Un operationId distinto no puede confirmar una operación que ya no coincide.');
  assert.deepEqual(await store.getPendingForAccount('google-user-A'), [operation],
    'Un operationId distinto no puede retirar la operación actual.');

  // Solo una confirmación del servidor para la cuenta y operación exactas la retira.
  await store.acknowledgePending('community-1', operation.operationId,
    'google-user-A', () => 'google-user-A', true);
  assert.deepEqual(await store.getPendingForAccount('google-user-A'), []);
  assert.deepEqual(await store.getPendingForAccount('google-user-B'), [operationB]);

  await assert.rejects(
    store.removePending('community-2', operationB.operationId,
      'google-user-B', () => 'google-user-B', false),
    /sin confirmación explícita/
  );
  await store.removePending('community-2', operationB.operationId,
    'google-user-B', () => 'google-user-B', true);
  assert.deepEqual(await store.getPendingForAccount('google-user-B'), []);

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

  // Reconciliación atómica: snapshot remoto + cambios autenticados pendientes.
  const reconcileStore = createStore({
    dbName: 'cancionero_prod_offline_test_reconcile',
    indexedDB: global.indexedDB,
    storage: createStorage({})
  });
  await reconcileStore.migrateLegacyData().catch(() => {});
  await reconcileStore.saveSongAndQueue(
    { id: 'community-1', firestoreId: 'community-1', title: 'Edición local pendiente', lyrics: 'Letra local' },
    {
      type: 'set', firestoreId: 'community-1', authUid: 'user-A',
      operationId: 'set-A', data: { title: 'Edición local pendiente', lyrics: 'Letra local' }
    }
  );
  await reconcileStore.saveSongAndQueue(
    { id: 'community-2', firestoreId: 'community-2', title: 'Marcada para borrar' },
    {
      type: 'delete', firestoreId: 'community-2', authUid: 'user-B',
      operationId: 'delete-B', data: {}
    }
  );
  const acceptedSnapshot = {
    accepted: true,
    songs: [
      { id: 'community-1', firestoreId: 'community-1', title: 'Versión servidor' },
      { id: 'community-2', firestoreId: 'community-2', title: 'Versión servidor 2' },
      { id: 'official-1', firestoreId: 'official-1', title: 'Oficial' }
    ]
  };
  const reconciled = await reconcileStore.reconcileAcceptedSnapshot(acceptedSnapshot);
  assert.equal(reconciled.applied, true);
  const reconciledSongs = await reconcileStore.getAllSongs();
  assert.equal(reconciledSongs.length, 2);
  assert.equal(reconciledSongs.find(song => song.id === 'community-1').title,
    'Edición local pendiente');
  assert.equal(reconciledSongs.some(song => song.id === 'community-2'), false,
    'Una eliminación autenticada pendiente se conserva en la vista local.');
  assert.equal(reconciledSongs.some(song => song.id === 'official-1'), true);
  assert.equal((await reconcileStore.getPendingForAccount('user-A')).length, 1);
  assert.equal((await reconcileStore.getPendingForAccount('user-B')).length, 1);

  await assert.rejects(
    reconcileStore.reconcileAcceptedSnapshot({ accepted: false, songs: [] }),
    /snapshot aceptado/
  );

  // Una operación de tipo desconocido aborta la transacción y deja intacta
  // la copia local previa, sin limpiar ni reescribir parcialmente el catálogo.
  const beforeRejectedReconcile = await reconcileStore.getAllSongs();
  await reconcileStore.saveSongAndQueue(
    { id: 'community-1', firestoreId: 'community-1', title: 'No aplicar' },
    {
      type: 'unknown', firestoreId: 'community-1', authUid: 'user-A',
      operationId: 'unknown-A', data: { title: 'No aplicar' }
    }
  ).catch(() => {});
  // La cola ya contiene set-A para el mismo ID, por lo que la operación
  // desconocida no puede reemplazarla; probamos el rechazo con otra base aislada.
  const invalidStore = createStore({
    dbName: 'cancionero_prod_offline_test_invalid_reconcile',
    indexedDB: global.indexedDB,
    storage: createStorage({})
  });
  await invalidStore.saveSongAndQueue(
    { id: 'local-1', firestoreId: 'local-1', title: 'Local intacta' },
    {
      type: 'unknown', firestoreId: 'local-1', authUid: 'user-A',
      operationId: 'unknown-op', data: { title: 'No aplicar' }
    }
  );
  const invalidBefore = await invalidStore.getAllSongs();
  await assert.rejects(invalidStore.reconcileAcceptedSnapshot(acceptedSnapshot));
  assert.deepEqual(await invalidStore.getAllSongs(), invalidBefore);
  assert.deepEqual(await reconcileStore.getLegacyPending(), []);

  console.log('Production offline IndexedDB behavior tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
