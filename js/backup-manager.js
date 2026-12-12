(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CancioneroBackupManager = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FORMAT = 'cancionero-backup';
  const VERSION = 1;
  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_RECORDS = 10000;
  const SETTINGS_KEYS = [
    'cancionero_lab_song_set',
    'cancionero_lab_notation',
    'cancionero_lab_song_set_transpose_v1',
    'cancionero_lab_song_set_sequences_v1'
  ];

  function isRecord(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }

  function cloneSafe(value, depth) {
    if (depth > 40) throw new Error('El respaldo contiene una estructura demasiado profunda.');
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new Error('El respaldo contiene un número no válido.');
      return value;
    }
    if (Array.isArray(value)) return value.map(item => cloneSafe(item, depth + 1));
    if (!isRecord(value)) throw new Error('El respaldo contiene un tipo de dato no compatible.');
    const output = {};
    Object.keys(value).forEach(key => {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') {
        throw new Error('El respaldo contiene una propiedad no permitida.');
      }
      output[key] = cloneSafe(value[key], depth + 1);
    });
    return output;
  }

  function validateBackup(backup, expectedProjectId) {
    if (!isRecord(backup) || backup.format !== FORMAT || backup.version !== VERSION) {
      throw new Error('El archivo no tiene un formato de respaldo de Cancionero compatible.');
    }
    if (typeof backup.projectId !== 'string' || !backup.projectId ||
        backup.projectId !== expectedProjectId) {
      throw new Error('Este respaldo pertenece a otro proyecto. No se importó ningún dato.');
    }
    if (!Array.isArray(backup.songs) || !Array.isArray(backup.pending) ||
        !isRecord(backup.settings || {})) {
      throw new Error('El respaldo está incompleto o tiene una estructura inválida.');
    }
    if (backup.songs.length > MAX_RECORDS || backup.pending.length > MAX_RECORDS) {
      throw new Error('El respaldo supera el límite de registros permitido.');
    }

    const songKeys = new Set();
    const songs = backup.songs.map((song, index) => {
      if (!isRecord(song)) throw new Error('La canción ' + (index + 1) + ' no es válida.');
      const key = song.firestoreId || song.id;
      if (typeof key !== 'string' || !key.trim() || typeof song.title !== 'string') {
        throw new Error('La canción ' + (index + 1) + ' no conserva un identificador y título válidos.');
      }
      if (songKeys.has(key)) throw new Error('El respaldo contiene canciones duplicadas: ' + key);
      songKeys.add(key);
      return cloneSafe(song, 0);
    });

    const pendingKeys = new Set();
    const pending = backup.pending.map((operation, index) => {
      if (!isRecord(operation) ||
          !['set', 'delete'].includes(operation.type) ||
          typeof operation.firestoreId !== 'string' || !operation.firestoreId.trim() ||
          typeof operation.authUid !== 'string' || !operation.authUid.trim() ||
          typeof operation.operationId !== 'string' || !operation.operationId.trim()) {
        throw new Error('El cambio pendiente ' + (index + 1) + ' no conserva su identidad original.');
      }
      if (pendingKeys.has(operation.firestoreId)) {
        throw new Error('El respaldo contiene más de un cambio pendiente para la misma canción.');
      }
      pendingKeys.add(operation.firestoreId);
      if (operation.type === 'set' && !isRecord(operation.data)) {
        throw new Error('Un cambio pendiente de guardado no contiene datos válidos.');
      }
      return cloneSafe(operation, 0);
    });

    const settings = {};
    SETTINGS_KEYS.forEach(key => {
      if (!Object.prototype.hasOwnProperty.call(backup.settings, key)) return;
      const value = backup.settings[key];
      if (typeof value !== 'string') throw new Error('La configuración local del respaldo no es válida.');
      if (key === 'cancionero_lab_notation' && !['anglo', 'latino'].includes(value)) {
        throw new Error('La preferencia de notación del respaldo no es válida.');
      }
      if (key === 'cancionero_lab_song_set') {
        let ids;
        try { ids = JSON.parse(value); } catch (_) { throw new Error('La lista Mi Set del respaldo no es JSON válido.'); }
        if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim()) ||
            new Set(ids).size !== ids.length) {
          throw new Error('La lista Mi Set del respaldo contiene identificadores no válidos.');
        }
      }
      if (key === 'cancionero_lab_song_set_transpose_v1') {
        let tones;
        try { tones = JSON.parse(value); } catch (_) { throw new Error('Los tonos de Mi Set del respaldo no son JSON válido.'); }
        if (!isRecord(tones) || Object.values(tones).some(steps => !Number.isInteger(steps) || Math.abs(steps) > 48)) {
          throw new Error('Los tonos de Mi Set del respaldo contienen valores no válidos.');
        }
      }
      if (key === 'cancionero_lab_song_set_sequences_v1') {
        let sequences;
        try { sequences = JSON.parse(value); } catch (_) { throw new Error('Las secuencias de Mi Set del respaldo no son JSON válido.'); }
        if (!isRecord(sequences) || Object.values(sequences).some(sequence =>
          !Array.isArray(sequence) || sequence.some(item =>
            !isRecord(item) || typeof item.instanceId !== 'string' || !item.instanceId ||
            typeof item.blockId !== 'string' || !item.blockId
          )
        )) {
          throw new Error('Las secuencias de Mi Set del respaldo contienen datos no válidos.');
        }
      }
      settings[key] = value;
    });

    return {
      format: FORMAT,
      version: VERSION,
      projectId: backup.projectId,
      createdAt: typeof backup.createdAt === 'string' ? backup.createdAt : '',
      songs,
      pending,
      settings
    };
  }

  function createBackup(input) {
    if (!isRecord(input) || typeof input.projectId !== 'string' || !input.projectId) {
      throw new Error('Falta identificar el proyecto de Firebase.');
    }
    const settings = {};
    SETTINGS_KEYS.forEach(key => {
      if (input.settings && typeof input.settings[key] === 'string') settings[key] = input.settings[key];
    });
    const backup = validateBackup({
      format: FORMAT,
      version: VERSION,
      projectId: input.projectId,
      createdAt: new Date().toISOString(),
      songs: input.songs || [],
      pending: input.pending || [],
      settings
    }, input.projectId);
    const json = JSON.stringify(backup, null, 2);
    if (new TextEncoder().encode(json).byteLength > MAX_BYTES) {
      throw new Error('El respaldo supera el tamaño máximo de 20 MB.');
    }
    return { backup, json, filename: 'cancionero-respaldo-' + new Date().toISOString().slice(0, 10) + '.json' };
  }

  function parseBackup(json, expectedProjectId) {
    if (typeof json !== 'string' || !json.trim()) throw new Error('Selecciona un archivo de respaldo válido.');
    if (new TextEncoder().encode(json).byteLength > MAX_BYTES) throw new Error('El archivo supera el límite de 20 MB.');
    let parsed;
    try { parsed = JSON.parse(json); }
    catch (_) { throw new Error('El archivo no contiene JSON válido.'); }
    return validateBackup(parsed, expectedProjectId);
  }

  function isOfficialSong(song) {
    const id = song && (song.firestoreId || song.id) || '';
    return /^official_/i.test(String(id)) ||
      !!(song && (song.isOfficial === true ||
        Object.prototype.hasOwnProperty.call(song, 'officialCatalog')));
  }

  // Cuenta por ID de documento, no por operationId: IndexedDB conserva una sola
  // operación por canción. Si la operación local tiene otro ID, sigue pendiente.
  function countRestoredOperationsStillPending(restoredOperations, pendingOperations) {
    const pendingIds = new Set((Array.isArray(pendingOperations) ? pendingOperations : [])
      .map(operation => String(operation && operation.firestoreId || ''))
      .filter(Boolean));
    return (Array.isArray(restoredOperations) ? restoredOperations : [])
      .filter(operation => pendingIds.has(String(operation && operation.firestoreId || '')))
      .length;
  }

  function getRestoreSyncStatus(remainingCount) {
    const count = Number.isFinite(remainingCount) ? Math.max(0, Math.floor(remainingCount)) : 0;
    return count > 0
      ? {
          pendingCount: count,
          message: 'Restauración local terminada; sincronización pendiente: ' + count +
            ' cambios. Se conservaron en este dispositivo y se reintentará cuando sea posible.'
        }
      : { pendingCount: 0, message: 'Restauración terminada y sincronizada.' };
  }

  function pendingBelongsToSession(operation, activeUid, isAdmin) {
    if (!operation || operation.authUid !== activeUid) return false;
    if (operation.type === 'delete') return !!isAdmin;
    const data = operation.data || {};
    const documentId = operation.firestoreId || data.id || '';
    const official = /^official_/i.test(documentId) ||
      data.isOfficial === true ||
      Object.prototype.hasOwnProperty.call(data, 'officialCatalog');
    return !official;
  }

  return {
    format: FORMAT,
    version: VERSION,
    maxBytes: MAX_BYTES,
    settingsKeys: SETTINGS_KEYS.slice(),
    createBackup,
    parseBackup,
    pendingBelongsToSession,
    countRestoredOperationsStillPending,
    getRestoreSyncStatus,
    isOfficialSong
  };
});
