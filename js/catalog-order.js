(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CancioneroCatalogOrder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KIND_ORDER = { estribillero: 0, himnario: 1 };

  function getCatalogMeta(song) {
    if (!song || song.isOfficial !== true) return null;
    const official = song.officialCatalog && typeof song.officialCatalog === 'object' ? song.officialCatalog : {};
    const source = song.source && typeof song.source === 'object' ? song.source : {};
    const slug = String(official.slug || source.collectionSlug || '');
    let kind = String(official.kind || '').toLowerCase();
    if (!kind && /dulces-alabanzas-2025/.test(slug)) kind = 'estribillero';
    if (!kind && /himnario-id7/.test(slug)) kind = 'himnario';
    if (!Object.prototype.hasOwnProperty.call(KIND_ORDER, kind)) return null;
    const number = Number(official.number ?? source.number);
    if (!Number.isSafeInteger(number) || number < 1) return null;
    return { kind, number, collectionTitle: String(official.title || source.collectionTitle || '') };
  }

  function compareSongs(a, b) {
    const metaA = getCatalogMeta(a);
    const metaB = getCatalogMeta(b);
    if (metaA && !metaB) return -1;
    if (!metaA && metaB) return 1;
    if (metaA && metaB) {
      const kindDifference = KIND_ORDER[metaA.kind] - KIND_ORDER[metaB.kind];
      if (kindDifference) return kindDifference;
      if (metaA.number !== metaB.number) return metaA.number - metaB.number;
    }
    return String(a && a.title || '').localeCompare(String(b && b.title || ''), 'es');
  }

  const FILTER_SEQUENCE = ['all', 'himnario', 'estribillero'];

  function adjacentFilter(current, direction) {
    const index = FILTER_SEQUENCE.indexOf(current);
    if (index < 0) return 'all';
    const nextIndex = Math.max(0, Math.min(FILTER_SEQUENCE.length - 1, index + (direction < 0 ? -1 : 1)));
    return FILTER_SEQUENCE[nextIndex];
  }

  function matchesCatalogNumber(song, rawQuery) {
    const query = String(rawQuery == null ? '' : rawQuery).trim().toLocaleLowerCase('es');
    if (!query) return false;

    // Acepta búsquedas directas (123, #123) y referencias habituales
    // (n.º 123, n° 123, núm. 123 o número 123).
    const digits = query
      .replace(/^(?:#|n(?:[úu]m(?:ero)?\.?)?\.?\s*(?:[º°o]\s*)?)\s*/i, '')
      .trim();
    if (!/^\d+$/.test(digits)) return false;

    const number = Number(digits);
    if (!Number.isSafeInteger(number) || number < 1) return false;
    const meta = getCatalogMeta(song);
    return !!meta && meta.number === number;
  }

  function filterAndSort(songs, filter = 'all') {
    const items = Array.isArray(songs) ? songs.slice() : [];
    const filtered = filter === 'all' ? items : items.filter(song => {
      const meta = getCatalogMeta(song);
      return meta && meta.kind === filter;
    });
    return filtered.sort(compareSongs);
  }

  return { getCatalogMeta, compareSongs, filterAndSort, adjacentFilter, matchesCatalogNumber };
});
