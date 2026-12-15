const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

for (const role of ['director', 'musician', 'projection']) {
  assert.ok(
    html.includes(`data-sync-role="${role}" aria-pressed="false" onclick="chooseSyncRole('${role}')"`),
    `La tarjeta ${role} debe conservar su acción de selección y estado accesible.`
  );
}
assert.ok(html.includes('.role-card[data-sync-role="director"] { --role-accent:#1678e8; background:linear-gradient(145deg,#168cf5 0%,#0759c7 100%); }'));
assert.ok(html.includes('.role-card[data-sync-role="musician"] { --role-accent:#079b72; background:linear-gradient(145deg,#20c997 0%,#07845f 100%); }'));
assert.ok(html.includes('.role-card[data-sync-role="projection"] { --role-accent:#7440d5; background:linear-gradient(145deg,#9855ed 0%,#6330bf 100%); }'));
for (const [role, asset] of [['director','role-director.svg'],['musician','role-musician.svg'],['projection','role-projection.svg']]) {
  assert.ok(html.includes('src="assets/' + asset + '"'), 'La tarjeta ' + role + ' debe usar su ilustración SVG local.');
  const svg = fs.readFileSync(path.join(__dirname, '..', 'assets', asset), 'utf8');
  assert.match(svg, /<svg[^>]+viewBox="0 0 256 256"/);
  assert.match(svg, /fill="#fff"/);
}
assert.ok(html.includes('@media (max-width:680px) {\n      .role-cards { grid-template-columns:1fr; gap:10px; }'));
assert.ok(html.includes('grid-template-columns:52px minmax(0,1fr) 30px'));
assert.ok(html.includes('background:#fff; color:var(--role-accent); font-size:12px; font-weight:800;'));
assert.ok(html.includes('@media (prefers-reduced-motion:reduce)'));
assert.match(sw, /const CACHE_NAME = ['"]cancionero-cache-v[0-9]+['"]/);
assert.ok(sw.includes("LEGACY_CACHE_NAMES = ['cancionero-cache-v10', 'cancionero-cache-v19']"));

assert.ok(html.includes('onclick="switchMainView(\'songs\')">← Volver a Canciones</button>'), 'El botón visible de regreso debe conservarse.');

const gestureStart = html.indexOf('// --- GESTOS TÁCTILES ---');
const gestureEnd = html.indexOf('// Doble toque en el centro', gestureStart);
assert.ok(gestureStart >= 0 && gestureEnd > gestureStart, 'El manejador global de gestos debe existir.');
const gestures = html.slice(gestureStart, gestureEnd);
assert.match(gestures, /const isModeViewVisible = modeView && !modeView\.hidden/);
assert.match(gestures, /if \(isModeViewVisible && edgeBackSwipe\) \{\s*switchMainView\('songs'\);\s*return;/);
assert.ok(gestures.indexOf('if (isModeViewVisible && edgeBackSwipe)') < gestures.indexOf('if (isEditorVisible && edgeBackSwipe)'), 'El gesto de la pantalla de roles debe resolverse antes de los gestos de edición.');


/* v1.6.45 — panel musical del Director: jerarquía, controles y navegación existentes. */
assert.ok(html.includes('class="song-header director-song-panel"'), 'El título y los controles musicales deben compartir el panel del Director.');
assert.ok(html.includes('class="director-transpose-control controls-bar song-control-group song-transpose-group"'), 'La transposición debe conservar su grupo funcional dentro del panel musical.');
for (const action of ['transpose(-2)', 'transpose(-1)', 'resetKey()', 'transpose(1)', 'transpose(2)']) {
  assert.ok(html.includes('onclick="' + action + '"'), 'Debe conservarse la acción de transposición ' + action + '.');
}
assert.ok(html.includes('id="current-key-display"'), 'Debe conservarse el indicador dinámico de tonalidad.');
assert.ok(html.includes('id="song-title"'), 'Debe conservarse el título dinámico de la canción.');
assert.ok(html.includes('id="song-author"'), 'Debe conservarse el autor dinámico.');
assert.ok(html.includes('id="set-sequence-tools"'), 'Debe conservarse el acceso a la secuencia de Mi Set.');
assert.ok(html.includes('onclick="toggleSequenceEditor()"'), 'Debe conservarse la apertura del editor de secuencia.');
assert.ok(html.includes('id="admin-actions"'), 'Debe conservarse el panel de opciones de edición.');
assert.ok(html.includes('onclick="editCurrentSong()"'), 'Debe conservarse la acción de editar canción.');
assert.ok(html.includes('onclick="deleteCurrentSong()"'), 'Debe conservarse la acción de eliminar canción.');
assert.ok(html.includes('.director-song-heading {'), 'El panel debe contar con jerarquía visual adaptable.');
assert.ok(html.includes('@media (max-width:680px) {\n      #song-viewer .director-song-panel'), 'El panel debe adaptarse a pantallas móviles.');
assert.match(html, /id="app-version-label" class="app-version">v1\.7\.0 · Candidato de promoción<\/div>/);
assert.match(sw, /const CACHE_NAME = ['"]cancionero-cache-v\d+['"]/);

console.log('Director role-card and panel visual contract tests passed.');

/* v1.6.46 — la navegación en vivo comparte la jerarquía visual del Director. */
assert.ok(html.includes('#live-screen .nav-setlist-btns'), 'La navegación de En Vivo debe recibir el mismo contenedor visual.');
assert.ok(html.includes('#live-screen .nav-setlist-btns .btn-action'), 'Los botones de En Vivo deben compartir dimensiones y jerarquía.');
assert.ok(html.includes('onclick="navigateSetlist(-1)"'), 'Anterior debe conservar su acción.');
assert.ok(html.includes('onclick="navigateSetlist(1)"'), 'Siguiente debe conservar su acción.');

/* v1.6.49 — contrato visual de los controles del Director. */
for (const selector of ['#song-viewer .song-viewer-topbar {','#song-viewer .song-reading-group {','#song-viewer .song-reading-speed {','#song-viewer #set-sequence-tools > button,','#song-viewer .admin-menu > button {']) assert.ok(html.includes(selector),'Debe existir el refinamiento visual: '+selector);
for (const action of ['toggleAutoScroll()','toggleNotation()','changeScrollSpeed(-1)','changeScrollSpeed(1)','toggleSequenceEditor()','editCurrentSong()','deleteCurrentSong()']) assert.ok(html.includes('onclick="'+action+'"'),'Debe conservarse la acción '+action+'.');
assert.match(html, /id="app-version-label" class="app-version">v1\.7\.0 · Candidato de promoción<\/div>/);
assert.match(sw, /cancionero-cache-v\d+/);
