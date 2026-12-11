const assert = require('assert');
const CatalogOrder = require('../js/catalog-order.js');
const official = (kind, number, title, slug, collectionTitle) => ({
  id: kind + '_' + number, title, isOfficial: true,
  officialCatalog: { kind, number, slug, title: collectionTitle }
});
const songs = [
  official('himnario', 10, 'Abeja', 'himnario-id7', 'Himnario ID7'),
  official('himnario', 2, 'Zarza', 'himnario-id7', 'Himnario ID7'),
  official('estribillero', 12, 'Alabanza', '1745249736-dulces-alabanzas-2025', 'Dulces Alabanzas (2025)'),
  official('estribillero', 3, 'Canto', '1745249736-dulces-alabanzas-2025', 'Dulces Alabanzas (2025)'),
  { id: 'community', title: 'A canción comunitaria', author: 'Autor' }
];
assert.deepStrictEqual(CatalogOrder.filterAndSort(songs, 'himnario').map(song => song.officialCatalog.number), [2, 10]);
assert.deepStrictEqual(CatalogOrder.filterAndSort(songs, 'estribillero').map(song => song.officialCatalog.number), [3, 12]);
assert.deepStrictEqual(CatalogOrder.filterAndSort(songs, 'all').map(song => song.id),
  ['estribillero_3', 'estribillero_12', 'himnario_2', 'himnario_10', 'community']);
const legacy = { isOfficial: true, title: 'Entrada antigua',
  source: { collectionSlug: 'himnario-id7', number: 7, collectionTitle: 'Himnario ID7' } };
assert.strictEqual(CatalogOrder.getCatalogMeta(legacy).number, 7);
const invalid = official('himnario', 'not-a-number', 'Inválido', 'himnario-id7', 'Himnario ID7');
assert.strictEqual(CatalogOrder.getCatalogMeta(invalid), null);
console.log('Official catalog numeric ordering and filters passed.');

assert.equal(CatalogOrder.adjacentFilter('all', 1), 'himnario');
assert.equal(CatalogOrder.adjacentFilter('himnario', 1), 'estribillero');
assert.equal(CatalogOrder.adjacentFilter('estribillero', 1), 'estribillero');
assert.equal(CatalogOrder.adjacentFilter('estribillero', -1), 'himnario');
assert.equal(CatalogOrder.adjacentFilter('himnario', -1), 'all');
assert.equal(CatalogOrder.adjacentFilter('all', -1), 'all');


// La búsqueda numérica identifica el número de catálogo, sin confundir
// números parciales ni mezclar colecciones distintas.
const hymn12 = official('himnario', 12, 'Himno doce', 'himnario-id7', 'Himnario ID7');
const chorus12 = official('estribillero', 12, 'Estribillo doce', '1745249736-dulces-alabanzas-2025', 'Dulces Alabanzas (2025)');
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, '12'), true);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, '012'), true);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, '#12'), true);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, 'n.º 12'), true);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, 'n° 12'), true);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, 'número 12'), true);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, '120'), false);
assert.equal(CatalogOrder.matchesCatalogNumber(chorus12, '12'), true);
assert.equal(CatalogOrder.matchesCatalogNumber({ id: 'community', title: 'Canto 12' }, '12'), false);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, ''), false);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, '0'), false);
assert.equal(CatalogOrder.matchesCatalogNumber(hymn12, '12 coro'), false);
console.log('Catalog number search matching passed.');
