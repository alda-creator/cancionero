(function (global) {
  'use strict';
  function upsert(songs, song, firestoreId) {
    const key = String(firestoreId || song.firestoreId || song.id);
    const songId = String(song.id || key);
    const result = [];
    let inserted = false;
    for (const existing of Array.isArray(songs) ? songs : []) {
      const existingKey = String(existing.firestoreId || existing.id);
      const sameRecord = existingKey === key || String(existing.id) === songId;
      if (!sameRecord) result.push(existing);
      else if (!inserted) { result.push(song); inserted = true; }
    }
    if (!inserted) result.push(song);
    return result;
  }
  global.CancioneroSongListState = { upsert };
})(window);
