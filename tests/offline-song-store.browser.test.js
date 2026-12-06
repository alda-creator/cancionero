const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const browserType = process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;

async function main() {
  const root = process.cwd();
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = pathname === '/' ? path.join(root, 'index.html') : path.join(root, pathname.replace(/^\//, ''));
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : 'text/html' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const legacySongs = Array.from({ length: 737 }, (_, i) => ({
      id: 'catalog-' + String(i + 1).padStart(3, '0'),
      firestoreId: 'catalog-' + String(i + 1).padStart(3, '0'),
      title: 'Canto ' + (i + 1),
      rawText: 'Letra de prueba ' + (i + 1)
    }));
    const legacyPending = [{
      type: 'set', firestoreId: 'community-offline-1', authUid: 'browser-test-user',
      data: { id: 'community-offline-1', firestoreId: 'community-offline-1', title: 'Pendiente offline', rawText: 'Borrador' }
    }];
    // La PWA inicializa IndexedDB en DOMContentLoaded. Sembrar los datos
    // antes de navegar reproduce un iPhone que ya contiene el catálogo viejo.
    await page.addInitScript(({ songs, pending }) => {
      localStorage.setItem('church_songs', JSON.stringify(songs));
      localStorage.setItem('church_firestore_pending_sync_v1', JSON.stringify(pending));
    }, { songs: legacySongs, pending: legacyPending });
    await page.goto('http://127.0.0.1:' + address.port + '/');
    await page.addScriptTag({ path: path.join(root, 'js/offline-song-store.js') });
    const migrated = await page.evaluate(async () => {
      const result = await window.CancioneroOfflineStore.initialize();
      return {
        songCount: result.songs.length,
        pendingCount: result.pending.length,
        backupSongs: localStorage.getItem('church_songs'),
        backupPending: localStorage.getItem('church_firestore_pending_sync_v1')
      };
    });
    assert.equal(migrated.songCount, 737, 'IndexedDB debe migrar las 737 canciones');
    assert.equal(migrated.pendingCount, 1, 'IndexedDB debe migrar la cola heredada');
    assert.equal(migrated.backupSongs, JSON.stringify(legacySongs), 'El respaldo de canciones debe permanecer idéntico');
    assert.equal(migrated.backupPending, JSON.stringify(legacyPending), 'El respaldo de pendientes debe permanecer idéntico');

    // Simula una eliminación y una sincronización ya confirmadas. El respaldo
    // viejo debe permanecer intacto, pero no volver a importar esos registros.
    await page.evaluate(async () => {
      await window.CancioneroOfflineStore.deleteSong('catalog-001');
      await window.CancioneroOfflineStore.removePending('community-offline-1', 'browser-test-user');
    });

    await context.setOffline(true);
    const offlineResult = await page.evaluate(async () => {
      await window.CancioneroOfflineStore.saveSongAndQueue(
        { id: 'offline-new-1', firestoreId: 'offline-new-1', title: 'Guardado sin red', rawText: 'Letra offline' },
        { type: 'set', firestoreId: 'offline-new-1', authUid: 'browser-test-user', data: { id: 'offline-new-1', title: 'Guardado sin red', rawText: 'Letra offline' } }
      );
      const songs = await window.CancioneroOfflineStore.getAllSongs();
      const pending = await window.CancioneroOfflineStore.getAllPending();
      return {
        songExists: songs.some(song => song.id === 'offline-new-1'),
        pendingExists: pending.some(item => item.firestoreId === 'offline-new-1')
      };
    });
    assert.deepEqual(offlineResult, { songExists: true, pendingExists: true }, 'Guardar offline debe persistir canción y cola');

    // La escritura ocurrió sin red; se restablece conexión solo para recargar
    // la página y comprobar que IndexedDB conserva los datos entre sesiones.
    await context.setOffline(false);
    await page.reload();
    await page.addScriptTag({ path: path.join(root, 'js/offline-song-store.js') });
    const afterReload = await page.evaluate(async () => {
      const result = await window.CancioneroOfflineStore.initialize();
      return {
        count: result.songs.length,
        songs: result.songs,
        pending: result.pending,
        saved: result.songs.some(song => song.id === 'offline-new-1'),
        queued: result.pending.some(item => item.firestoreId === 'offline-new-1')
      };
    });
    assert.equal(afterReload.count, 737, 'Debe persistir el catálogo menos el canto eliminado, más el nuevo');
    assert.equal(afterReload.saved, true, 'El canto offline debe sobrevivir a una recarga');
    assert.equal(afterReload.queued, true, 'La cola offline debe sobrevivir a una recarga');
    assert.equal(afterReload.songs.some(song => song.id === 'catalog-001'), false, 'Un canto eliminado no debe reaparecer desde el respaldo antiguo');
    assert.equal(afterReload.pending.some(item => item.firestoreId === 'community-offline-1'), false, 'Una operación completada no debe reaparecer desde el respaldo antiguo');
    console.log('PASS: ' + browserType.name() + ' native IndexedDB migration (737), legacy backup integrity, offline atomic save, and persistence after reload.');
    await context.close();
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
