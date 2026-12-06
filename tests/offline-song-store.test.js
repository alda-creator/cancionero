const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function run() {
  assert(globalThis.indexedDB, 'Node 22 debe proporcionar IndexedDB para estas pruebas');
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('cancionero_offline');
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('La base de datos de pruebas quedó bloqueada'));
  });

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
    window: { indexedDB, localStorage },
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

  // Una migración repetida agrega faltantes, pero no sobrescribe datos ya existentes.
  await store.putSong({ id: 'official-1', title: 'Versión local actualizada' });
  values.set('church_songs', JSON.stringify([
    { id: 'official-1', title: 'Versión heredada antigua' },
    { id: 'official-2', title: 'Segundo himno', rawText: 'letra 2' },
    { id: 'official-3', title: 'Himno faltante', rawText: 'letra 3' }
  ]));
  const second = await store.initialize();
  assert.equal(second.songs.length, 3, 'La segunda migración debe completar IDs faltantes');
  assert.equal(second.songs.find(song => song.id === 'official-1').title, 'Versión local actualizada', 'No debe sobrescribir un registro ya presente');
  assert.ok(second.songs.some(song => song.id === 'official-3'), 'Debe agregar el nuevo registro heredado');

  // Canción y cola se guardan juntas; la cola conserva authUid hasta confirmación.
  const queuedSong = { id: 'community-2', title: 'Guardado offline' };
  const operation = { type: 'set', firestoreId: 'community-2', authUid: 'google-user-b', data: queuedSong };
  await store.saveSongAndQueue(queuedSong, operation);
  assert.ok((await store.getAllSongs()).some(song => song.id === 'community-2'));
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'community-2' && item.authUid === 'google-user-b'));
  await store.removePending('community-2');
  assert.ok(!(await store.getAllPending()).some(item => item.firestoreId === 'community-2'));

  const deleteOperation = { type: 'delete', firestoreId: 'official-2', authUid: 'google-user-a' };
  await store.deleteSongAndQueue('official-2', deleteOperation);
  assert.ok(!(await store.getAllSongs()).some(song => song.id === 'official-2'));
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'official-2'));

  await store.replaceSongs([{ id: 'snapshot-1', title: 'Snapshot remoto' }]);
  const replaced = await store.getAllSongs();
  assert.equal(replaced.length, 1, 'El snapshot debe reemplazar el catálogo persistido');
  assert.equal(replaced[0].id, 'snapshot-1');
  assert.ok((await store.getAllPending()).some(item => item.firestoreId === 'official-2'), 'Reemplazar el catálogo no debe borrar la cola');

  console.log('IndexedDB migration, idempotency, legacy backups, atomic save/queue, account ownership, delete and snapshot tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
