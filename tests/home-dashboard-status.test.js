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
assert.match(html, /@media \(max-width:680px\)[\s\S]*?\.dashboard-status-strip \{ grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(html, /\.dashboard-status-item \{ min-height:34px; gap:5px; padding:5px 4px; border-radius:8px; \}/);
assert.match(html, /id="app-version-label" class="app-version">v1\.7\.0 · Candidato de promoción<\/div>/);
assert.match(sw, /const CACHE_NAME = ['"]cancionero-lab-cache-v\d+['"]/);
assert.ok(html.includes('id="app-version-label"'));
assert.ok(html.includes('class="app-info-panel"'));
assert.ok(html.includes('Información de la aplicación'));
const headerMarkup = html.match(/<header>[\s\S]*?<\/header>/)?.[0] || '';
assert.ok(!headerMarkup.includes('class="app-version"'), 'La versión no debe ocupar espacio en el encabezado.');
assert.ok(html.includes('class="brand-symbol"'));
assert.ok(html.includes('viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet"'));
assert.ok(html.includes('M25 29V8.5L51 4V29.5'));
assert.ok(html.includes('M25 8.5L51 4V11L25 15.5Z'));
assert.ok(html.includes('cx="19.5" cy="34.2" rx="8.2" ry="5.8"'));
assert.ok(html.includes('cx="45.5" cy="33.2" rx="8.2" ry="5.8"'));
assert.ok(html.includes('fill="#1768c8"'));
assert.ok(html.includes('fill="#2878cf"'));
assert.ok(html.includes('fill="#f2b84b"'));
assert.ok(html.includes('/* v1.6.40 — identidad de marca y lectura del estado general. */'));
assert.ok(html.includes('app-info-row'));
assert.ok(html.includes('.brand-mark {'));
assert.ok(html.includes('.dashboard-status-item[data-state="good"]'));
assert.ok(html.includes('.dashboard-status-item[data-state="warning"]'));
assert.ok(html.includes('.dashboard-status-item[data-state="offline"]'));
assert.ok(html.includes('body:not(.light-mode) .dashboard-status-item[data-state="good"]'));
assert.ok(html.includes('@media (prefers-reduced-motion:reduce)'));

assert.ok(html.includes('.mode-view::before,.mode-view::after'));
assert.match(html, /class="app-version">v\d+\.\d+\.\d+(?:\.\d+)? · .+ · \(PRUEBAS\)<\/div>/);
assert.ok(html.includes('.header-live-status'));
assert.ok(html.includes('id="connection-status"'));
assert.ok(html.includes('id="pending-sync"'));
assert.ok(!html.includes('<div class="status-bar" role="status" aria-live="polite">'));
assert.ok(html.includes('.mode-view { box-sizing:border-box;'));
assert.ok(html.includes('.role-cards { display:grid; box-sizing:border-box; width:100%; min-width:0;'));
assert.ok(html.includes('.dashboard-status-copy small { display:none; }'));
assert.ok(html.includes('.dashboard-status-dot { width:7px; height:7px; box-shadow:0 0 0 2px rgba(148,163,184,.13); }'));
assert.match(html, /@media \(min-width:681px\) and \(max-width:900px\)[\s\S]*?\.dashboard-status-strip \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}[\s\S]*?\.dashboard-status-item:last-child \{ grid-column:1 \/ -1; \}/, 'La distribución de dos filas se conserva en tabletas.');
const mobileStatusBlock = html.match(/@media \(max-width:680px\) \{([\s\S]*?)\n    \}/)?.[1] || '';
assert.ok(mobileStatusBlock.includes('.dashboard-status-strip { grid-template-columns:repeat(3,minmax(0,1fr))'), 'En móviles los tres indicadores deben permanecer en una sola fila.');
assert.ok(!mobileStatusBlock.includes('.dashboard-status-item:last-child { grid-column:1 / -1; }'), 'En móviles el indicador de sala no debe ocupar una segunda fila.');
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
assert.match(sw, /cancionero-lab-cache-v\d+/);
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
assert.match(sw, /cancionero-lab-cache-v\d+/);
assert.match(sw, /cancionero-lab-cache-v\d+/);
assert.ok(html.includes('onclick="openWorkspaceSearch()"'));
assert.match(html, /\.catalog-layout\.search-mode \.catalog-search-row \{ display:grid; \}/);
assert.match(html, /function openWorkspaceSearch\(\)[\s\S]*switchMainView\('songs'\)[\s\S]*switchTab\('all'\)[\s\S]*classList\.add\('search-mode'\)[\s\S]*searchInput\.focus\(\)/);
assert.match(html, /if \(showMode\) catalogLayout\.classList\.remove\('search-mode'\)/);
assert.match(html, /if \(tab === 'set'\).*classList\.remove\('search-mode'\)/);


assert.match(html, /\.catalog-layout \.catalog-search-row \{ display:none; \}/);

assert.match(html, /\.catalog-layout \.catalog-search-row \{ display:none; \}/);
assert.match(html, /\.catalog-layout\.search-mode \.catalog-search-row \{ display:grid; \}/);
assert.match(sw, /cancionero-lab-cache-v\d+/);
console.log('Home dashboard status tests passed.');

assert.ok(html.includes('.dashboard-status-copy strong { font-size:11px; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }'));
