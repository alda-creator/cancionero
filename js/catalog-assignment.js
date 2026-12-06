(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CancioneroCatalogAssignment = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATALOGS = {
    himnario: { slug: 'himnario-id7', title: 'Himnario ID7', firstManualNumber: 366 },
    estribillero: {
      slug: '1745249736-dulces-alabanzas-2025',
      title: 'Dulces Alabanzas (2025)',
      firstManualNumber: 322
    }
  };

  function buildCatalogMetadata(kind, rawNumber) {
    const catalog = CATALOGS[kind];
    if (!catalog) return { ok: false, error: 'Selecciona un catálogo válido.' };
    const number = Number(String(rawNumber == null ? '' : rawNumber).trim());
    if (!Number.isSafeInteger(number) || number < catalog.firstManualNumber) {
      return {
        ok: false,
        error: 'Los números del catálogo importado están reservados. Para ' + catalog.title + ', los números manuales comienzan en ' + catalog.firstManualNumber + '.'
      };
    }
    return {
      ok: true,
      metadata: { slug: catalog.slug, title: catalog.title, kind, number, manualAssignment: true }
    };
  }

  function findNumberConflict(songs, kind, number, excludeId, catalogOrder) {
    const getMeta = catalogOrder && typeof catalogOrder.getCatalogMeta === 'function'
      ? catalogOrder.getCatalogMeta
      : () => null;
    return (Array.isArray(songs) ? songs : []).find(song => {
      if (!song || song.id === excludeId) return false;
      const meta = getMeta(song);
      return !!meta && meta.kind === kind && Number(meta.number) === Number(number);
    }) || null;
  }

  return { buildCatalogMetadata, findNumberConflict };
});
