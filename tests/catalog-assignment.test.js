const assert = require('node:assert/strict');
const assignment = require('../js/catalog-assignment.js');
const order = require('../js/catalog-order.js');

const himnario = assignment.buildCatalogMetadata('himnario', '366');
assert.deepEqual(himnario, {
  ok: true,
  metadata: { slug: 'himnario-id7', title: 'Himnario ID7', kind: 'himnario', number: 366, manualAssignment: true }
});
const estribillo = assignment.buildCatalogMetadata('estribillero', '322');
assert.equal(estribillo.ok, true);
assert.equal(estribillo.metadata.number, 322);
assert.equal(assignment.buildCatalogMetadata('himnario', '365').ok, false);
assert.equal(assignment.buildCatalogMetadata('estribillero', '321').ok, false);
assert.equal(assignment.buildCatalogMetadata('himnario', '367').ok, true);
assert.equal(assignment.buildCatalogMetadata('estribillero', '323').ok, true);
for (const value of ['', '0', '1.5', '365', '-1', 'abc']) {
  assert.equal(assignment.buildCatalogMetadata('himnario', value).ok, false, 'rechaza número inválido: ' + value);
}
assert.equal(assignment.buildCatalogMetadata('estribillero', '321').ok, false);
assert.equal(assignment.buildCatalogMetadata('otro', '366').ok, false);

const songs = [
  { id: 'official_1', title: 'Himno uno', isOfficial: true,
    officialCatalog: { slug: 'himnario-id7', kind: 'himnario', number: 12, title: 'Himnario ID7' } },
  { id: 'official_2', title: 'Estribillo uno', isOfficial: true,
    officialCatalog: { slug: '1745249736-dulces-alabanzas-2025', kind: 'estribillero', number: 12, title: 'Dulces Alabanzas (2025)' } },
  { id: 'community', title: 'Canto comunitario' }
];
assert.equal(assignment.findNumberConflict(songs, 'himnario', 12, 'new-song', order).title, 'Himno uno');
assert.equal(assignment.findNumberConflict(songs, 'estribillero', 12, 'new-song', order).title, 'Estribillo uno');
assert.equal(assignment.findNumberConflict(songs, 'himnario', 12, 'official_1', order), null);
assert.equal(assignment.findNumberConflict(songs, 'himnario', 13, 'new-song', order), null);

console.log('Pruebas de clasificación manual del catálogo: correctas.');
