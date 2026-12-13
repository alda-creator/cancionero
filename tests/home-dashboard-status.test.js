const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

for (const id of ['dashboard-cloud-state', 'dashboard-sync-state', 'dashboard-room-state']) {
  assert.ok(html.includes('id="' + id + '"'), 'Debe existir el indicador ' + id + '.');
}
for (const id of ['header-account-button', 'header-account-photo', 'header-account-initials']) {
  assert.ok(html.includes('id="' + id + '"'), 'Debe existir el control ' + id + '.');
}
assert.ok(html.includes('Canta · Comparte · Adora'));
assert.ok(html.includes('¡Bienvenido, Director!'));
assert.ok(html.includes('.dashboard-status-strip'));
assert.ok(html.includes('.mode-view::before,.mode-view::after'));
assert.match(html, /v1\.6\.54 · Compatibilidad del catálogo offline/);
assert.ok(html.includes('.header-live-status'));
assert.ok(html.includes('id="connection-status"'));
assert.ok(html.includes('id="pending-sync"'));
assert.ok(!html.includes('<div class="status-bar" role="status" aria-live="polite">'));
assert.ok(html.includes('.mode-view { box-sizing:border-box;'));
assert.ok(html.includes('.role-cards { display:grid; box-sizing:border-box; width:100%; min-width:0;'));
assert.ok(html.includes('.dashboard-status-copy small { display:none; }'));
assert.ok(html.includes("element.setAttribute('aria-label', title + '. ' + detail)"));
assert.ok(html.includes('@media (min-width:681px) and (max-width:900px)'));
assert.ok(html.includes('@media (max-width:380px)'));
assert.ok(html.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
assert.ok(html.includes('env(safe-area-inset-right,0px)'));
assert.ok(html.includes('.role-card:last-child { grid-column:1 / -1; }'));
assert.match(html, /function renderDashboardStatus\(\)/);
assert.match(html, /navigator\.onLine/);
assert.match(html, /readPendingFirestoreSync\(\)\.length/);
assert.match(html, /songsCollection && firebaseAuthenticated/);
assert.match(html, /firebaseAuthError/);
assert.match(html, /musicianConns\.filter\(conn => conn && conn\.open/);
assert.match(html, /projectionConns\.filter\(conn => conn && conn\.open/);
assert.match(html, /function updateSyncStatus\(\)[\s\S]*renderDashboardStatus\(\)/);
assert.match(html, /function setSyncStatus\(message, color\)[\s\S]*renderDashboardStatus\(\)/);
assert.match(html, /headerPhoto\.src = googlePhotoURL/);
assert.match(html, /headerInitials\.textContent/);
for (const asset of ['role-director.svg', 'role-musician.svg', 'role-projection.svg']) {
  assert.ok(sw.includes('./assets/' + asset), 'El Service Worker debe precargar ' + asset + ' para uso offline.');
}
assert.match(sw, /cancionero-cache-v\d+/);
assert.ok(html.includes('class="workspace-nav workspace-nav-desktop"'));
assert.ok(html.includes('class="workspace-nav-mobile"'));
assert.ok(html.includes('data-workspace-nav="home"'));
assert.ok(html.includes('data-workspace-nav="set"'));
assert.ok(html.includes('data-workspace-nav="catalog"'));
assert.ok(html.includes('function setWorkspaceNavActive(key)'));
assert.ok(html.includes('function openWorkspaceBackup()'));
assert.ok(html.includes('function openWorkspaceSettings()'));
assert.ok(html.includes('function openWorkspaceChords()'));
assert.ok(html.includes('.workspace-content { min-width:0; padding-bottom:calc(82px + env(safe-area-inset-bottom,0px)); }'));
assert.ok(html.includes('env(safe-area-inset-bottom,0px)'));
assert.ok(!html.includes('.catalog-layout { grid-template-columns:minmax(0,1fr) 320px;'));
assert.match(sw, /cancionero-cache-v\d+/);
assert.match(sw, /cancionero-cache-v19/);
assert.ok(html.includes('onclick="openWorkspaceSearch()"'));
assert.match(html, /\.catalog-layout\.search-mode \.catalog-search-row \{ display:grid; \}/);
assert.match(html, /function openWorkspaceSearch\(\)[\s\S]*switchMainView\('songs'\)[\s\S]*switchTab\('all'\)[\s\S]*classList\.add\('search-mode'\)[\s\S]*searchInput\.focus\(\)/);
assert.match(html, /if \(showMode\) catalogLayout\.classList\.remove\('search-mode'\)/);
assert.match(html, /if \(tab === 'set'\).*classList\.remove\('search-mode'\)/);


assert.match(html, /\.catalog-layout \.catalog-search-row \{ display:none; \}/);

assert.match(html, /\.catalog-layout \.catalog-search-row \{ display:none; \}/);
assert.match(html, /\.catalog-layout\.search-mode \.catalog-search-row \{ display:grid; \}/);
assert.match(sw, /cancionero-cache-v19/);
console.log('Home dashboard status tests passed.');
