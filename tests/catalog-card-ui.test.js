const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');

assert.match(html, /id="app-version-label" class="app-version">v1\.7\.0 · Candidato de promoción<\/div>/, 'El candidato debe identificarse como versión de promoción, no como laboratorio.');
assert.match(html, /\.catalog-main:not\(\.is-set-view\) \.song-card-number/);
assert.match(html, /\.catalog-main:not\(\.is-set-view\) \.song-card-kind[\s\S]*?font-size:12px/);
assert.match(html, /\.catalog-main:not\(\.is-set-view\) \.song-card-author[\s\S]*?font-size:13px/);
assert.match(html, /\.catalog-main:not\(\.is-set-view\) \.btn-set:focus-visible/);
assert.match(html, /\.catalog-main:not\(\.is-set-view\) \.catalog-filter-btn\.active/);
assert.match(html, /number\.textContent = String\(catalogMeta\.number\)\.padStart\(3, '0'\)/);
assert.match(html, /kind\.textContent = catalogMeta\.kind === 'himnario' \? 'Himno' : 'Estribillo'/);
assert.match(html, /info\.addEventListener\('click', \(\) => openSong\(song\.id\)\)/);
assert.match(html, /info\.addEventListener\('keydown'/);
assert.match(html, /setButton\.addEventListener\('click', event => toggleSetItem\(event, song\.id\)\)/);
assert.match(html, /initOrDestroySortable\(\);/);
assert.match(html, /filterCatalog\('all'\)/);
assert.match(html, /filterCatalog\('himnario'\)/);
assert.match(html, /filterCatalog\('estribillero'\)/);
assert.match(html, /@media \(max-width:520px\)[\s\S]*?\.song-card-title \{ font-size:16px; line-height:1\.4; \}/);
assert.match(html, /\.song-card-number \{[\s\S]*?font-size:13px; padding:3px 8px;/);
assert.match(html, /\.catalog-main:not\(\.is-set-view\) \.btn-set \{[\s\S]*?width:40px; min-width:40px; height:40px/);
assert.match(html, /color-mix\(in srgb,var\(--accent\) 16%,var\(--card\)\)/);
const setCardRuleStart = html.indexOf('.catalog-main.is-set-view .song-card {');
const setCardRuleEnd = html.indexOf('}', setCardRuleStart);
const setCardRule = html.slice(setCardRuleStart, setCardRuleEnd);
assert.ok(setCardRule.includes('background:linear-gradient(125deg'));
assert.ok(setCardRule.includes('color-mix(in srgb,var(--accent) 16%,var(--card))'));
assert.ok(html.includes("handle: '.drag-handle'"));
assert.ok(html.includes("localStorage.setItem('cancionero_lab_song_set'"));
assert.match(sw, /cancionero-lab-cache-v\d+/, 'La caché de laboratorio debe tener una versión identificable sin fijar un número histórico.');
console.log('Catalog card visual hierarchy and preserved interactions passed.');

assert.match(html, /id="catalog-results-count" role="status" aria-live="polite"/);
assert.match(html, /const resultCount = document\.getElementById\('catalog-results-count'\)/);
assert.match(html, /resultCount\.textContent = count \+ ' ' \+ noun/);
assert.match(html, /function renderSongList\(items, query = ''\)/);
assert.match(html, /className = 'catalog-empty-state'/);
assert.match(html, /No encontramos coincidencias/);
assert.match(html, /setButton\.setAttribute\('aria-pressed', String\(inSet\)\)/);
assert.match(html, /setButton\.setAttribute\('aria-label'/);
assert.match(html, /\.catalog-main \.song-card-info:focus-visible/);

assert.match(html, /<div class="catalog-search-field">/);
assert.match(html, /id="search-input" aria-label="Buscar canciones por número, título, autor o letra"/);
assert.match(html, /id="search-clear-button"[^>]*aria-label="Borrar búsqueda"/);
assert.match(html, /class="catalog-search-icon" aria-hidden="true">⌕/);
assert.match(html, /\.catalog-search-field:focus-within[\s\S]*?border-color:var\(--accent\)/);
assert.match(html, /id="search-input"[\s\S]*?oninput="filterSongs\(\)"/);

assert.match(html, /class="btn-action primary catalog-new-song-button" type="button" onclick="openEditor\(\)"/);
assert.match(html, /class="catalog-new-song-icon" aria-hidden="true">\+/);
assert.match(html, /\.catalog-new-song-button:focus-visible/);
assert.match(html, /\.catalog-new-song-button:hover/);


assert.ok(html.includes('class="catalog-heading-eyebrow">BIBLIOTECA ID7</span>'));
assert.ok(html.includes('<h2>Catálogo de canciones</h2>'));
assert.ok(html.includes('Encuentra un canto por número, título, autor o una frase de la letra.'));
assert.ok(html.includes('.catalog-heading-copy { min-width:0; }'));
assert.ok(html.includes('letter-spacing:.11em'));
assert.ok(html.includes('Organiza las canciones para el próximo culto. Mantén presionada el asa'));
assert.ok(html.includes('flex-basis:30px; width:30px; height:30px'));
assert.ok(html.includes('color:var(--accent); background:color-mix(in srgb,var(--accent) 6%,var(--card))'));
assert.ok(html.includes('.catalog-main.is-set-view .btn-set.active'));
assert.ok(html.includes("handle: '.drag-handle'"));
assert.ok(html.includes("localStorage.setItem('cancionero_lab_song_set'"));
