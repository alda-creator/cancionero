const assert = require('node:assert/strict');
const CatalogOrder = require('../js/catalog-order.js');

const official = (kind, number, title, slug) => ({
  id: kind + '_' + number, title, isOfficial: true,
  officialCatalog: { kind, number, slug, title: kind === 'himnario' ? 'Himnario ID7' : 'Dulces Alabanzas (2025)' }
});
const songs = [
  official('himnario', 12, 'Himno 12', 'himnario-id7'),
  official('estribillero', 322, 'Estribillo 322', '1745249736-dulces-alabanzas-2025'),
  official('estribillero', 2, 'Estribillo 2', '1745249736-dulces-alabanzas-2025'),
  { id: 'community', title: 'Canto comunitario' }
];
assert.deepEqual(CatalogOrder.filterAndSort(songs, 'himnario').map(x => x.officialCatalog.number), [12]);
assert.deepEqual(CatalogOrder.filterAndSort(songs, 'estribillero').map(x => x.officialCatalog.number), [2, 322]);
assert.deepEqual(CatalogOrder.filterAndSort(songs).map(x => x.id), ['estribillero_2', 'estribillero_322', 'himnario_12', 'community']);
assert.equal(CatalogOrder.adjacentFilter('all', 1), 'himnario');
assert.equal(CatalogOrder.adjacentFilter('himnario', 1), 'estribillero');
assert.equal(CatalogOrder.adjacentFilter('estribillero', 1), 'estribillero');
assert.equal(CatalogOrder.adjacentFilter('estribillero', -1), 'himnario');
assert.equal(CatalogOrder.adjacentFilter('himnario', -1), 'all');
assert.equal(CatalogOrder.adjacentFilter('unknown', 1), 'all');
console.log('Catalog ordering, filters and swipe sequence passed.');
