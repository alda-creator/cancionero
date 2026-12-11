'use strict';
const assert = require('node:assert/strict');
const Backup = require('../js/backup-manager.js');
const fs = require('node:fs');
const app = fs.readFileSync('index.html', 'utf8');

const projectId = 'cancionero-iglesia-7560f';
const song = { id: 'community-1', firestoreId: 'community-1', title: 'Canto comunitario', rawText: 'Letra' };
const pending = {
  type: 'set',
  firestoreId: 'community-2',
  authUid: 'google-uid-1',
  operationId: 'op-1',
  data: { id: 'community-2', title: 'Canto pendiente', rawText: 'Letra' }
};
const settings = {
  church_song_set: '["community-1"]',
  church_notation: 'latino',
  church_song_set_transpose_v1: '{"community-1":2}',
  church_song_set_sequences_v1: '{"community-1":[{"instanceId":"seq-1","blockId":"block-1"}]}',
  ignored: 'no debe exportarse'
};

const created = Backup.createBackup({ projectId, songs: [song], pending: [pending], settings });
const parsed = Backup.parseBackup(created.json, projectId);
assert.equal(parsed.songs.length, 1);
assert.equal(parsed.pending[0].authUid, 'google-uid-1');
assert.equal(parsed.settings.church_notation, 'latino');
assert.equal(parsed.settings.church_song_set, '["community-1"]');
assert.equal(parsed.settings.church_song_set_transpose_v1, '{"community-1":2}');
assert.equal(parsed.settings.church_song_set_sequences_v1, '{"community-1":[{"instanceId":"seq-1","blockId":"block-1"}]}');
assert.equal(Object.prototype.hasOwnProperty.call(parsed.settings, 'ignored'), false);
assert.match(created.filename, /^cancionero-respaldo-\d{4}-\d{2}-\d{2}\.json$/);

assert.throws(() => Backup.parseBackup(created.json, 'otro-proyecto'), /otro proyecto/);
assert.throws(() => Backup.parseBackup('{mal json', projectId), /JSON válido/);
assert.throws(() => Backup.parseBackup('x'.repeat(Backup.maxBytes + 1), projectId), /20 MB/);

const duplicate = JSON.parse(created.json);
duplicate.songs.push({ ...song });
assert.throws(() => Backup.parseBackup(JSON.stringify(duplicate), projectId), /duplicadas/);

const invalidSettings = JSON.parse(created.json);
invalidSettings.settings.church_song_set = '{invalid';
assert.throws(() => Backup.parseBackup(JSON.stringify(invalidSettings), projectId), /JSON válido/);

const missingIdentity = JSON.parse(created.json);
missingIdentity.pending[0].authUid = '';
assert.throws(() => Backup.parseBackup(JSON.stringify(missingIdentity), projectId), /identidad original/);

const prototypePayload = JSON.parse(created.json);
prototypePayload.songs[0].extra = JSON.parse('{"__proto__":{"polluted":true}}');
assert.throws(() => Backup.parseBackup(JSON.stringify(prototypePayload), projectId), /propiedad no permitida/);


const invalidNotation = JSON.parse(created.json);
invalidNotation.settings.church_notation = 'solfeo';
assert.throws(() => Backup.parseBackup(JSON.stringify(invalidNotation), projectId), /notación.*no es válida/i);

const duplicateSetIds = JSON.parse(created.json);
duplicateSetIds.settings.church_song_set = '["community-1","community-1"]';
assert.throws(() => Backup.parseBackup(JSON.stringify(duplicateSetIds), projectId), /identificadores no válidos/);

const invalidTranspose = JSON.parse(created.json);
invalidTranspose.settings.church_song_set_transpose_v1 = '{"community-1":49}';
assert.throws(() => Backup.parseBackup(JSON.stringify(invalidTranspose), projectId), /tonos.*no válidos/i);

const invalidSequence = JSON.parse(created.json);
invalidSequence.settings.church_song_set_sequences_v1 = '{"community-1":[{"instanceId":"","blockId":"block-1"}]}';
assert.throws(() => Backup.parseBackup(JSON.stringify(invalidSequence), projectId), /secuencias.*no válidos/i);

const duplicatePending = JSON.parse(created.json);
duplicatePending.pending.push({ ...pending, operationId: 'op-2' });
assert.throws(() => Backup.parseBackup(JSON.stringify(duplicatePending), projectId), /más de un cambio pendiente/);

const deleteFromOtherUser = { ...pending, type: 'delete', authUid: 'another-user' };
assert.equal(Backup.pendingBelongsToSession(deleteFromOtherUser, 'google-uid-1', true), false);
assert.equal(Backup.pendingBelongsToSession(deleteFromOtherUser, 'another-user', false), false);
assert.equal(Backup.pendingBelongsToSession(deleteFromOtherUser, 'another-user', true), true);

assert.equal(Backup.isOfficialSong({ id: 'official_himnario-id7_1', title: 'Oficial' }), true);
assert.equal(Backup.isOfficialSong({ id: 'community-1', isOfficial: true }), true);
assert.equal(Backup.isOfficialSong({ id: 'community-1', officialCatalog: { number: 1 } }), true);
assert.equal(Backup.isOfficialSong(song), false);

assert.equal(Backup.pendingBelongsToSession(pending, 'google-uid-1', false), true);
assert.equal(Backup.pendingBelongsToSession(pending, 'another-user', false), false);
assert.equal(Backup.pendingBelongsToSession({
  ...pending, firestoreId: 'official_himnario-id7_2',
  data: { id: 'official_himnario-id7_2', title: 'Oficial', isOfficial: true }
}, 'google-uid-1', true), false);
assert.equal(Backup.pendingBelongsToSession({
  ...pending, type: 'delete'
}, 'google-uid-1', false), false);
assert.equal(Backup.pendingBelongsToSession({
  ...pending, type: 'delete'
}, 'google-uid-1', true), true);

assert.match(app, /songsCollection\.get\(\{ source: 'server' \}\)/,
  'La restauración debe comparar contra una lectura confirmada del servidor.');
assert.match(app, /remoteIds\.has\(firestoreId\)[\s\S]*?localIds\.has\(firestoreId\)[\s\S]*?pendingIds\.has\(firestoreId\)/,
  'No debe recrear una canción que ya exista en Firebase, en el dispositivo o en la cola.');
assert.match(app, /mergeBackupData\(\s*communitySongs, pendingToRestore\s*\)/,
  'La restauración debe fusionar sin reemplazar el almacenamiento local.');
assert.match(app, /title\.appendChild\(document\.createTextNode\(String\(song\.title \|\| ''\)\)\)/,
  'El título restaurado debe renderizarse como texto, no como HTML.');
assert.match(app, /author\.textContent = String\(song\.author/,
  'El autor restaurado debe renderizarse como texto, no como HTML.');
assert.match(app, /info\.addEventListener\('click', \(\) => openSong\(song\.id\)\)/,
  'La apertura de canciones debe usar listeners y no atributos inline con IDs externos.');
assert.match(app, /info\.addEventListener\('keydown'/,
  'Las entradas de canciones deben ser accesibles mediante teclado.');
assert.match(app, /key === 'church_song_set'[\s\S]*?songSetIds = JSON\.parse\(incoming\)/,
  'Mi Set debe actualizarse también en memoria después de restaurar sus preferencias.');
assert.match(app, /useLatinoNotation = incoming === 'latino'/,
  'La notación restaurada debe aplicarse a la sesión actual.');
assert.match(app, /Conéctate a Internet para comprobar qué canciones faltan en Firebase/,
  'La restauración debe detenerse sin conexión antes de hacer cambios no verificables.');

assert.deepEqual(Backup.getRestoreSyncStatus(2), {
  pendingCount: 2,
  message: 'Restauración local terminada; sincronización pendiente: 2 cambios. Se conservaron en este dispositivo y se reintentará cuando sea posible.'
}, 'Una restauración con operaciones en cola debe informar que la sincronización sigue pendiente.');
assert.deepEqual(Backup.getRestoreSyncStatus(0), {
  pendingCount: 0,
  message: 'Restauración terminada y sincronizada.'
}, 'Solo una cola vacía debe producir el mensaje de sincronización completa.');
assert.deepEqual(Backup.getRestoreSyncStatus(-1), Backup.getRestoreSyncStatus(0),
  'Los conteos inválidos o negativos no deben producir un estado pendiente falso.');
assert.match(app, /getRestoreSyncStatus\(remainingRestored\)/,
  'La interfaz debe mostrar el estado calculado por la función probada.');

console.log('Backup format, project isolation, validation, and restore permission tests passed.');

assert.match(app, /let localRestoreCommitted = false[\s\S]*?localRestoreCommitted = true[\s\S]*?La restauración local quedó guardada/,
  'Un error posterior a la fusión local no debe reportarse como si se hubieran perdido los datos restaurados.');
assert.match(app, /const pendingAfterSync = await window\.CancioneroOfflineStore\.getAllPending\(\)[\s\S]*?const remainingRestored = window\.CancioneroBackupManager[\s\S]*?\.countRestoredOperationsStillPending\(pendingToRestore, pendingAfterSync\)[\s\S]*?getRestoreSyncStatus\(remainingRestored\)[\s\S]*?setBackupStatus\(restoreSyncStatus\.message/,
  'La interfaz debe mostrar el estado de sincronización calculado después de revisar la cola pendiente.');


// A single local queue slot exists per firestoreId. A different operationId
// must not make a still-pending local operation look synchronized.
const restoredOperation = {
  firestoreId: 'community-restore-1',
  authUid: 'google-uid-1',
  operationId: 'backup-operation'
};
const existingLocalOperation = {
  firestoreId: 'community-restore-1',
  authUid: 'google-uid-1',
  operationId: 'local-operation'
};
assert.equal(Backup.countRestoredOperationsStillPending(
  [restoredOperation], [existingLocalOperation]
), 1, 'Una operación local con otro operationId sigue contando como pendiente para ese documento.');
assert.equal(Backup.countRestoredOperationsStillPending(
  [restoredOperation], []
), 0, 'Una operación ausente de la cola ya no está pendiente.');
assert.equal(Backup.countRestoredOperationsStillPending(
  [restoredOperation], [{ firestoreId: 'another-song', operationId: 'other-op' }]
), 0, 'Una operación pendiente de otra canción no afecta el estado de esta restauración.');
assert.equal(Backup.countRestoredOperationsStillPending(
  [restoredOperation, { firestoreId: 'community-restore-2' }],
  [existingLocalOperation, { firestoreId: 'community-restore-2', operationId: 'different-op' }]
), 2, 'Todas las canciones restauradas que sigan en la cola deben contarse.');
assert.match(app, /countRestoredOperationsStillPending\(pendingToRestore, pendingAfterSync\)/,
  'El estado final debe usar el conteo conservador por ID de documento.');
