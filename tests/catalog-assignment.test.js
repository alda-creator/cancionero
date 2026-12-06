const assert = require('node:assert/strict');
const Assignment = require('../js/catalog-assignment.js');
const Order = require('../js/catalog-order.js');

for (const [kind, number, slug] of [
  ['estribillero', 322, '1745249736-dulces-alabanzas-2025'],
  ['himnario', 366, 'himnario-id7']
]) {
  const result = Assignment.buildCatalogMetadata(kind, String(number));
  assert.equal(result.ok, true);
  assert.equal(result.metadata.number, number);
  assert.equal(result.metadata.slug, slug);
  assert.equal(result.metadata.manualAssignment, true);
}
assert.equal(Assignment.buildCatalogMetadata('estribillero', 321).ok, false);
assert.equal(Assignment.buildCatalogMetadata('himnario', 365).ok, false);
assert.equal(Assignment.buildCatalogMetadata('himnario', '366.5').ok, false);
assert.equal(Assignment.buildCatalogMetadata('other', 400).ok, false);

const assigned = (kind, number, id, title) => ({
  id, title, isOfficial: true,
  officialCatalog: { kind, number, slug: kind === 'himnario' ? 'himnario-id7' : '1745249736-dulces-alabanzas-2025' }
});
const songs = [assigned('himnario', 366, 'a', 'Ya existe'), assigned('estribillero', 322, 'b', 'Otro catálogo')];
assert.equal(Assignment.findNumberConflict(songs, 'himnario', 366, 'new', Order).id, 'a');
assert.equal(Assignment.findNumberConflict(songs, 'estribillero', 366, 'new', Order), null);
assert.equal(Assignment.findNumberConflict(songs, 'himnario', 366, 'a', Order), null);
console.log('Manual catalog assignment validation and duplicate detection passed.');
