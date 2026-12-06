const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('js/song-list-state.js', 'utf8');
const context = { window: {} };
vm.runInNewContext(source, context);
const upsert = context.window.CancioneroSongListState.upsert;
const existing = [
  { id: 'official-1', firestoreId: 'official-1', title: 'Oficial' },
  { id: 'song_new', firestoreId: 'song_new', title: 'Primera copia' },
  { id: 'song_new', firestoreId: 'song_new', title: 'Segunda copia' },
  { id: 'official-2', firestoreId: 'official-2', title: 'Otro oficial' }
];
const saved = { id: 'song_new', firestoreId: 'song_new', title: 'Nueva canción confirmada' };
const result = upsert(existing, saved, 'song_new');
assert.equal(result.length, 3);
assert.equal(result.filter(song => song.firestoreId === 'song_new').length, 1);
assert.equal(result.find(song => song.firestoreId === 'song_new').title, 'Nueva canción confirmada');
assert.equal(upsert([{ id: 'song_new', firestoreId: 'song_new' }], saved, 'song_new').length, 1);
assert.equal(upsert([], saved, 'song_new').length, 1);
console.log('PASS: online song upsert remains unique when Firestore snapshot and save completion race.');
