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
assert.ok(sw.includes("LEGACY_CACHE_NAMES = ['cancionero-cache-v10']"));

assert.ok(html.includes('onclick="switchMainView(\'songs\')">← Volver a Canciones</button>'), 'El botón visible de regreso debe conservarse.');

const gestureStart = html.indexOf('// --- GESTOS TÁCTILES ---');
const gestureEnd = html.indexOf('// Doble toque en el centro', gestureStart);
assert.ok(gestureStart >= 0 && gestureEnd > gestureStart, 'El manejador global de gestos debe existir.');
const gestures = html.slice(gestureStart, gestureEnd);
assert.match(gestures, /const isModeViewVisible = modeView && !modeView\.hidden/);
assert.match(gestures, /if \(isModeViewVisible && edgeBackSwipe\) \{\s*switchMainView\('songs'\);\s*return;/);
assert.ok(gestures.indexOf('if (isModeViewVisible && edgeBackSwipe)') < gestures.indexOf('if (isEditorVisible && edgeBackSwipe)'), 'El gesto de la pantalla de roles debe resolverse antes de los gestos de edición.');

console.log('Director role-card visual contract tests passed.');
