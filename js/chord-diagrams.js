(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ChordDiagramModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const NOTE_PC = { C:0, 'C#':1, Db:1, D:2, 'D#':3, Eb:3, E:4, F:5, 'F#':6, Gb:6, G:7, 'G#':8, Ab:8, A:9, 'A#':10, Bb:10, B:11 };
  const SHAPES = {
    major: {
      E: { frets:[1,3,3,2,1,1], fingers:[1,3,4,2,1,1] },
      A: { frets:[-1,1,3,3,3,1], fingers:[0,1,3,3,3,1] },
      openE: { frets:[0,2,2,1,0,0], fingers:[0,2,3,1,0,0] },
      openA: { frets:[-1,0,2,2,2,0], fingers:[0,0,2,3,4,0] }
    },
    minor: {
      E: { frets:[1,3,3,1,1,1], fingers:[1,3,4,1,1,1] },
      A: { frets:[-1,1,3,3,2,1], fingers:[0,1,3,4,2,1] },
      openE: { frets:[0,2,2,0,0,0], fingers:[0,2,3,0,0,0] },
      openA: { frets:[-1,0,2,2,1,0], fingers:[0,0,2,3,1,0] }
    },
    '7': {
      E: { frets:[1,3,1,2,1,1], fingers:[1,3,1,2,1,1] },
      A: { frets:[-1,1,3,1,3,1], fingers:[0,1,3,1,4,1] },
      openE: { frets:[0,2,0,1,0,0], fingers:[0,2,0,1,0,0] },
      openA: { frets:[-1,0,2,0,2,0], fingers:[0,0,2,0,3,0] }
    },
    maj7: {
      E: { frets:[1,3,2,2,1,1], fingers:[1,3,2,2,1,1] },
      A: { frets:[-1,1,3,2,3,1], fingers:[0,1,3,2,4,1] },
      openE: { frets:[0,2,1,1,0,0], fingers:[0,2,1,1,0,0] },
      openA: { frets:[-1,0,2,1,2,0], fingers:[0,0,2,1,3,0] }
    },
    m7: {
      E: { frets:[1,3,1,1,1,1], fingers:[1,3,1,1,1,1] },
      A: { frets:[-1,1,3,1,2,1], fingers:[0,1,3,1,2,1] },
      openE: { frets:[0,2,0,0,0,0], fingers:[0,2,0,0,0,0] },
      openA: { frets:[-1,0,2,0,1,0], fingers:[0,0,2,0,1,0] }
    },
    sus4: {
      E: { frets:[1,3,3,3,1,1], fingers:[1,2,3,4,1,1] },
      A: { frets:[-1,1,3,3,4,1], fingers:[0,1,2,3,4,1] },
      openE: { frets:[0,2,2,2,0,0], fingers:[0,1,2,3,0,0] },
      openA: { frets:[-1,0,2,2,3,0], fingers:[0,0,1,2,3,0] }
    },
    sus2: {
      E: { frets:[1,3,3,0,1,1], fingers:[1,3,4,0,1,1] },
      A: { frets:[-1,1,3,3,1,1], fingers:[0,1,3,4,1,1] },
      openE: { frets:[0,2,4,4,0,0], fingers:[0,1,3,4,0,0] },
      openA: { frets:[-1,0,2,2,0,0], fingers:[0,0,2,3,0,0] }
    }
  };

  function parse(symbol) {
    if (typeof symbol !== 'string') return null;
    const match = symbol.trim().match(/^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/i);
    if (!match || NOTE_PC[match[1]] === undefined) return null;
    return { root:match[1][0].toUpperCase()+match[1].slice(1), quality:match[2] || '', bass:match[3] || null };
  }

  function qualityKey(suffix) {
    const raw = String(suffix || '').replace(/♭/g,'b').replace(/♯/g,'#');
    const q = raw.toLowerCase();
    if (!q || q === 'maj' || raw === 'M') return 'major';
    if (q === 'm' || q === 'min' || q === '-') return 'minor';
    if (q === '7') return '7';
    if (q === 'maj7' || raw === 'M7') return 'maj7';
    if (q === 'm7' || q === 'min7') return 'm7';
    if (q === 'm9') return 'm9';
    if (q === '6') return '6';
    if (q === 'm6') return 'm6';
    if (q === 'dim' || q === '°') return 'dim';
    if (q === 'ø') return 'ø';
    if (q === '2') return 'add9';
    if (q === 'sus4' || q === 'sus') return 'sus4';
    if (q === 'sus2') return 'sus2';
    if (q === '9') return '9';
    if (q === 'madd9' || q === 'm(add9)') return 'madd9';
    if (q === 'add9' || q === 'add 9' || q === 'add2' || q === 'add 2') return 'add9';
    return null;
  }

  const OPEN_VOICINGS = {
    'C|major': { frets:[-1,3,2,0,1,0], fingers:[0,3,2,0,1,0] },
    'D|major': { frets:[-1,-1,0,2,3,2], fingers:[0,0,0,1,3,2] },
    'G|major': { frets:[3,2,0,0,0,3], fingers:[2,1,0,0,0,3] },
    'D|minor': { frets:[-1,-1,0,2,3,1], fingers:[0,0,0,2,3,1] },
    'G|7': { frets:[3,2,0,0,0,1], fingers:[3,2,0,0,0,1] },
    'C|maj7': { frets:[-1,3,2,0,0,0], fingers:[0,3,2,0,0,0] },
    'C|7': { frets:[-1,3,2,3,1,0], fingers:[0,3,2,4,1,0] },
    'D|7': { frets:[-1,-1,0,2,1,2], fingers:[0,0,0,2,1,3] }
  };

  // Digitaciones extendidas verificadas individualmente. Cada entrada conserva
  // las seis cuerdas en orden E-A-D-G-B-E; -1 = silenciada y 0 = al aire.
  // No se extrapolan automáticamente extensiones ni inversiones no documentadas.
  const EXTENDED_VOICINGS = {
    'B|add9': [{"frets":[7,6,4,6,0,7],"fingers":[3,2,1,2,0,3],"baseFret":4,"position":"posición 1 · trastes 4–7"},{"frets":[7,4,4,4,4,7],"fingers":[2,1,1,1,1,2],"baseFret":4,"position":"posición 2 · trastes 4–7"}],
    'C|9': [{"frets":[-1,3,2,3,3,3],"fingers":[0,2,1,2,2,2],"baseFret":2,"position":"posición 1 · trastes 2–3"},{"frets":[-1,3,0,0,5,6],"fingers":[0,1,0,0,2,3],"baseFret":3,"position":"posición 2 · trastes 3–6"}],
    'A|madd9': [{"frets":[5,0,7,5,0,0],"fingers":[1,0,2,1,0,0],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[7,0,7,5,5,5],"fingers":[2,0,2,1,1,1],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'G|6': [{"frets":[3,2,0,0,0,0],"fingers":[2,1,0,0,0,0],"baseFret":2,"position":"posición 1 · trastes 2–3"},{"frets":[3,2,2,0,3,3],"fingers":[2,1,1,0,2,2],"baseFret":2,"position":"posición 2 · trastes 2–3"}],
    'A|6': [{"frets":[5,0,4,6,5,0],"fingers":[2,0,1,3,2,0],"baseFret":4,"position":"posición 1 · trastes 4–6"},{"frets":[5,7,7,6,7,0],"fingers":[1,3,3,2,3,0],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'A|m6': [{"frets":[5,0,4,5,5,0],"fingers":[2,0,1,2,2,0],"baseFret":4,"position":"posición 1 · trastes 4–5"},{"frets":[5,7,7,5,7,0],"fingers":[1,2,2,1,2,0],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'E|m9': [{"frets":[0,2,0,0,0,2],"fingers":[0,1,0,0,0,1],"baseFret":2,"position":"posición 1 · trastes 2–2"},{"frets":[0,7,0,0,7,7],"fingers":[0,1,0,0,1,1],"baseFret":7,"position":"posición 2 · trastes 7–7"}],
    'G|add9': [{"frets":[3,0,0,0,0,3],"fingers":[1,0,0,0,0,1],"baseFret":3,"position":"posición 1 · trastes 3–3"},{"frets":[3,2,0,2,3,3],"fingers":[2,1,0,1,2,2],"baseFret":2,"position":"posición 2 · trastes 2–3"}],
    'A|m9': [{"frets":[5,0,5,5,0,0],"fingers":[1,0,1,1,0,0],"baseFret":5,"position":"posición 1 · trastes 5–5"},{"frets":[5,3,5,4,5,0],"fingers":[3,1,3,2,3,0],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'Eb|9': [{"frets":[-1,6,5,6,6,6],"fingers":[0,2,1,2,2,2],"baseFret":5,"position":"posición 1 · trastes 5–6"},{"frets":[-1,6,3,0,2,6],"fingers":[0,3,2,0,1,3],"baseFret":2,"position":"posición 2 · trastes 2–6"}],
    'F#|dim': [{"frets":[2,0,4,2,1,2],"fingers":[2,0,3,2,1,2],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[2,0,4,5,-1,5],"fingers":[1,0,2,3,0,3],"baseFret":2,"position":"posición 2 · trastes 2–5"}],
    'F|add9': [{"frets":[1,0,3,0,1,1],"fingers":[1,0,2,0,1,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,3,3,2,1,3],"fingers":[1,3,3,2,1,3],"baseFret":1,"position":"posición 2 · abierta"}],
    'F|madd9': [{"frets":[1,3,3,1,1,3],"fingers":[1,2,2,1,1,2],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,3,5,0,1,4],"fingers":[1,2,4,0,1,3],"baseFret":1,"position":"posición 2 · abierta"}],
    'A|9': [{"frets":[5,4,5,0,0,0],"fingers":[2,1,2,0,0,0],"baseFret":4,"position":"posición 1 · trastes 4–5"},{"frets":[5,4,5,4,5,5],"fingers":[2,1,2,1,2,2],"baseFret":4,"position":"posición 2 · trastes 4–5"}],
    'C|add9': [{"frets":[-1,3,0,0,3,0],"fingers":[0,1,0,0,1,0],"baseFret":3,"position":"posición 1 · trastes 3–3"},{"frets":[-1,3,0,5,5,3],"fingers":[0,1,0,2,2,1],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'D|9': [{"frets":[-1,5,4,5,5,5],"fingers":[0,2,1,2,2,2],"baseFret":4,"position":"posición 1 · trastes 4–5"},{"frets":[-1,5,7,5,7,0],"fingers":[0,1,2,1,2,0],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'E|6': [{"frets":[0,2,2,1,2,0],"fingers":[0,2,2,1,2,0],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[0,7,6,6,0,0],"fingers":[0,2,1,1,0,0],"baseFret":6,"position":"posición 2 · trastes 6–7"}],
    'A#|dim': [{"frets":[6,4,2,3,2,0],"fingers":[4,3,1,2,1,0],"baseFret":2,"position":"posición 1 · trastes 2–6"},{"frets":[6,4,2,6,5,6],"fingers":[4,2,1,4,3,4],"baseFret":2,"position":"posición 2 · trastes 2–6"}],
    'B|m9': [{"frets":[7,5,0,6,7,5],"fingers":[3,1,0,2,3,1],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[7,4,4,7,0,5],"fingers":[3,1,1,3,0,2],"baseFret":4,"position":"posición 2 · trastes 4–7"}],
    'B|ø': [{"frets":[7,5,0,7,6,5],"fingers":[3,1,0,3,2,1],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[7,5,7,4,6,7],"fingers":[4,2,4,1,3,4],"baseFret":4,"position":"posición 2 · trastes 4–7"}],
    'D|6': [{"frets":[-1,5,4,4,0,5],"fingers":[0,2,1,1,0,2],"baseFret":4,"position":"posición 1 · trastes 4–5"},{"frets":[-1,5,7,7,7,7],"fingers":[0,1,2,2,2,2],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'D|m6': [{"frets":[-1,5,3,4,0,5],"fingers":[0,3,1,2,0,3],"baseFret":3,"position":"posición 1 · trastes 3–5"},{"frets":[-1,5,7,7,6,7],"fingers":[0,1,3,3,2,3],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'E|m6': [{"frets":[0,2,2,0,2,0],"fingers":[0,1,1,0,1,0],"baseFret":2,"position":"posición 1 · trastes 2–2"},{"frets":[0,4,5,0,0,0],"fingers":[0,1,2,0,0,0],"baseFret":4,"position":"posición 2 · trastes 4–5"}],
    'F#|9': [{"frets":[2,1,2,1,2,0],"fingers":[2,1,2,1,2,0],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[2,4,2,3,2,4],"fingers":[1,3,1,2,1,3],"baseFret":2,"position":"posición 2 · trastes 2–4"}],
    'F|9': [{"frets":[1,0,1,0,1,1],"fingers":[1,0,1,0,1,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,3,1,2,1,3],"fingers":[1,3,1,2,1,3],"baseFret":1,"position":"posición 2 · abierta"}],
    // Add9 verificados en afinación estándar E-A-D-G-B-E.
    'C|add9': [
      { frets:[-1,3,2,0,3,3], fingers:[0,2,1,0,3,4], baseFret:1, position:'abierta · quinta cuerda' },
      { frets:[-1,3,2,0,3,0], fingers:[0,2,1,0,3,0], baseFret:1, position:'abierta · quinta cuerda (variante)' }
    ],
    'A|add9': [
      { frets:[-1,0,2,4,2,0], fingers:[0,0,1,3,2,0], baseFret:1, position:'abierta · quinta cuerda' },
      { frets:[5,7,7,6,0,0], fingers:[1,3,4,2,0,0], baseFret:5, position:'trastes 5–7 · sexta cuerda' }
    ],
    'G|add9': [
      { frets:[3,0,0,0,0,3], fingers:[2,0,0,0,0,3], baseFret:1, position:'abierta · sexta cuerda' },
      { frets:[3,2,0,2,0,3], fingers:[2,1,0,3,0,4], baseFret:1, position:'abierta-ampliada · sexta cuerda' }
    ],
    'G|9': [
      { frets:[3,-1,0,2,0,1], fingers:[2,0,0,3,0,1], baseFret:1, position:'abierta · sexta cuerda' },
      { frets:[-1,10,9,10,10,10], fingers:[0,2,1,3,3,3], baseFret:9, position:'trastes 9–10 · quinta cuerda' },
      { frets:[-1,-1,5,4,6,5], fingers:[0,0,2,1,4,3], baseFret:4, position:'trastes 4–6 · cuatro cuerdas' }
    ],
    'D|add9': [
      { frets:[-1,-1,0,2,5,2], fingers:[0,0,0,1,4,2], baseFret:2, position:'posición abierta-ampliada · cuatro cuerdas' },
      { frets:[-1,5,4,2,3,0], fingers:[0,3,2,1,4,0], baseFret:2, position:'posición móvil · quinta cuerda' },
      { frets:[-1,5,4,2,5,5], fingers:[0,3,2,1,4,4], baseFret:2, position:'posición móvil · quinta cuerda (variante)' }
    ],
    'E|madd9': [
      { frets:[0,2,2,0,0,2], fingers:[0,1,2,0,0,3], baseFret:1, position:'abierta · sexta cuerda' },
      { frets:[0,2,4,0,0,0], fingers:[0,1,3,0,0,0], baseFret:1, position:'abierta-ampliada · sexta cuerda' }
    ],
    'Bb|add9': [
      { frets:[6,5,0,5,6,6], fingers:[2,1,0,3,4,4], baseFret:5, position:'trastes 5–6 · sexta cuerda' },
      { frets:[-1,1,0,5,3,1], fingers:[0,1,0,4,3,2], baseFret:1, position:'posición abierta-ampliada · quinta cuerda' }
    ]
  };

  const SLASH_VOICINGS = {
    'A#/D': [{"frets":[-1,5,0,7,6,6],"fingers":[0,1,0,3,2,2],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[-1,5,3,3,3,6],"fingers":[0,2,1,1,1,3],"baseFret":3,"position":"posición 2 · trastes 3–6"}],
    'Bm/A': [{"frets":[7,0,0,7,7,7],"fingers":[1,0,0,1,1,1],"baseFret":7,"position":"posición 1 · trastes 7–7"},{"frets":[5,5,4,4,0,5],"fingers":[2,2,1,1,0,2],"baseFret":4,"position":"posición 2 · trastes 4–5"}],
    'Em/D': [{"frets":[-1,5,0,0,0,0],"fingers":[0,1,0,0,0,0],"baseFret":5,"position":"posición 1 · trastes 5–5"},{"frets":[-1,5,5,4,5,0],"fingers":[0,2,2,1,2,0],"baseFret":4,"position":"posición 2 · trastes 4–5"}],
    'Bm/A#': [{"frets":[6,5,4,4,0,6],"fingers":[3,2,1,1,0,3],"baseFret":4,"position":"posición 1 · trastes 4–6"},{"frets":[6,5,0,7,7,7],"fingers":[2,1,0,3,3,3],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'D/A': [{"frets":[5,0,0,7,7,5],"fingers":[1,0,0,2,2,1],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[5,0,0,2,3,2],"fingers":[3,0,0,1,2,1],"baseFret":2,"position":"posición 2 · trastes 2–5"}],
    'F/A': [{"frets":[5,0,7,5,6,5],"fingers":[1,0,3,1,2,1],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[5,0,3,2,1,1],"fingers":[4,0,3,2,1,1],"baseFret":1,"position":"posición 2 · abierta"}],
    'F/D': [{"frets":[-1,5,0,5,6,5],"fingers":[0,1,0,1,2,1],"baseFret":5,"position":"posición 1 · trastes 5–6"},{"frets":[-1,5,0,2,1,1],"fingers":[0,3,0,2,1,1],"baseFret":1,"position":"posición 2 · abierta"}],
    'G/D': [{"frets":[-1,5,0,0,0,3],"fingers":[0,2,0,0,0,1],"baseFret":3,"position":"posición 1 · trastes 3–5"},{"frets":[-1,5,5,4,3,3],"fingers":[0,3,3,2,1,1],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'Gm/F': [{"frets":[1,1,0,0,3,1],"fingers":[1,1,0,0,2,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,1,3,3,3,3],"fingers":[1,1,2,2,2,2],"baseFret":1,"position":"posición 2 · abierta"}],
    'F#m/D#': [{"frets":[-1,6,4,6,4,5],"fingers":[0,3,1,3,1,2],"baseFret":4,"position":"posición 1 · trastes 4–6"},{"frets":[-1,6,4,2,2,2],"fingers":[0,3,2,1,1,1],"baseFret":2,"position":"posición 2 · trastes 2–6"}],
    'F#m/E': [{"frets":[0,0,2,2,2,2],"fingers":[0,0,1,1,1,1],"baseFret":2,"position":"posición 1 · trastes 2–2"},{"frets":[0,0,7,6,7,0],"fingers":[0,0,2,1,2,0],"baseFret":6,"position":"posición 2 · trastes 6–7"}],
    'A/E': [{"frets":[0,0,2,2,2,0],"fingers":[0,0,1,1,1,0],"baseFret":2,"position":"posición 1 · trastes 2–2"},{"frets":[0,0,7,6,5,0],"fingers":[0,0,3,2,1,0],"baseFret":5,"position":"posición 2 · trastes 5–7"}],
    'C/F': [{"frets":[1,3,2,0,1,0],"fingers":[1,3,2,0,1,0],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,3,3,0,5,1],"fingers":[1,2,2,0,3,1],"baseFret":1,"position":"posición 2 · abierta"}],
    'G#/G': [{"frets":[3,3,1,1,1,3],"fingers":[2,2,1,1,1,2],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[3,3,5,0,4,4],"fingers":[1,1,3,0,2,2],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'G/A': [{"frets":[5,0,0,0,0,5],"fingers":[1,0,0,0,0,1],"baseFret":5,"position":"posición 1 · trastes 5–5"},{"frets":[5,5,5,4,0,5],"fingers":[2,2,2,1,0,2],"baseFret":4,"position":"posición 2 · trastes 4–5"}],
    'G/C': [{"frets":[-1,3,0,0,0,3],"fingers":[0,1,0,0,0,1],"baseFret":3,"position":"posición 1 · trastes 3–3"},{"frets":[-1,3,5,4,3,3],"fingers":[0,1,3,2,1,1],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'G2/B': [{"frets":[7,5,0,0,0,5],"fingers":[2,1,0,0,0,1],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[7,5,7,0,3,3],"fingers":[3,2,3,0,1,1],"baseFret":3,"position":"posición 2 · trastes 3–7"}],
    'A#/C': [{"frets":[-1,3,0,3,1,1],"fingers":[0,2,0,2,1,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[-1,3,0,5,6,6],"fingers":[0,1,0,2,3,3],"baseFret":3,"position":"posición 2 · trastes 3–6"}],
    'A#m/G': [{"frets":[3,1,3,0,2,1],"fingers":[3,1,3,0,2,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[3,4,3,3,2,3],"fingers":[2,3,2,2,1,2],"baseFret":2,"position":"posición 2 · trastes 2–4"}],
    'A6/B': [{"frets":[7,7,7,6,7,0],"fingers":[2,2,2,1,2,0],"baseFret":6,"position":"posición 1 · trastes 6–7"},{"frets":[7,7,4,6,0,5],"fingers":[4,4,1,3,0,2],"baseFret":4,"position":"posición 2 · trastes 4–7"}],
    'Am/G': [{"frets":[3,0,2,0,1,0],"fingers":[3,0,2,0,1,0],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[3,3,2,2,1,3],"fingers":[3,3,2,2,1,3],"baseFret":1,"position":"posición 2 · abierta"}],
    'Am7/C': [{"frets":[-1,3,2,2,1,3],"fingers":[0,3,2,2,1,3],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[-1,3,5,0,5,5],"fingers":[0,1,2,0,2,2],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'Bm/G#': [{"frets":[4,5,4,4,0,4],"fingers":[1,2,1,1,0,1],"baseFret":4,"position":"posición 1 · trastes 4–5"},{"frets":[4,2,0,4,0,2],"fingers":[2,1,0,2,0,1],"baseFret":2,"position":"posición 2 · trastes 2–4"}],
    'C#/B': [{"frets":[7,4,6,4,6,4],"fingers":[3,1,2,1,2,1],"baseFret":4,"position":"posición 1 · trastes 4–7"},{"frets":[7,4,3,6,0,4],"fingers":[4,2,1,3,0,2],"baseFret":3,"position":"posición 2 · trastes 3–7"}],
    'C#m/B': [{"frets":[7,7,6,6,0,0],"fingers":[2,2,1,1,0,0],"baseFret":6,"position":"posición 1 · trastes 6–7"},{"frets":[7,4,6,4,5,0],"fingers":[4,1,3,1,2,0],"baseFret":4,"position":"posición 2 · trastes 4–7"}],
    'C/B': [{"frets":[7,7,5,5,0,0],"fingers":[2,2,1,1,0,0],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[7,3,5,0,5,0],"fingers":[3,1,2,0,2,0],"baseFret":3,"position":"posición 2 · trastes 3–7"}],
    'C/E': [{"frets":[0,3,2,0,1,0],"fingers":[0,3,2,0,1,0],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[0,3,5,0,5,3],"fingers":[0,1,2,0,2,1],"baseFret":3,"position":"posición 2 · trastes 3–5"}],
    'Cm7/D#': [{"frets":[-1,6,5,5,4,6],"fingers":[0,3,2,2,1,3],"baseFret":4,"position":"posición 1 · trastes 4–6"},{"frets":[-1,-1,1,3,1,3],"fingers":[0,0,1,2,1,2],"baseFret":1,"position":"posición 2 · abierta"}],
    'D7/F#': [{"frets":[2,0,0,2,1,2],"fingers":[2,0,0,2,1,2],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[2,3,4,2,3,2],"fingers":[1,2,3,1,2,1],"baseFret":2,"position":"posición 2 · trastes 2–4"}],
    'Dm/Bb': [{"frets":[6,5,0,7,6,5],"fingers":[2,1,0,3,2,1],"baseFret":5,"position":"posición 1 · trastes 5–7"},{"frets":[6,5,3,3,3,5],"fingers":[3,2,1,1,1,2],"baseFret":3,"position":"posición 2 · trastes 3–6"}],
    'E/D': [{"frets":[-1,5,0,4,5,4],"fingers":[0,2,0,1,2,1],"baseFret":4,"position":"posición 1 · trastes 4–5"},{"frets":[-1,5,6,4,0,0],"fingers":[0,2,3,1,0,0],"baseFret":4,"position":"posición 2 · trastes 4–6"}],
    'Em/F': [{"frets":[1,2,2,0,0,0],"fingers":[1,2,2,0,0,0],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,2,3,0,5,1],"fingers":[1,2,3,0,4,1],"baseFret":1,"position":"posición 2 · abierta"}],
    'F#m/F': [{"frets":[1,0,3,2,2,2],"fingers":[1,0,3,2,2,2],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[1,4,4,2,2,1],"fingers":[1,3,3,2,2,1],"baseFret":1,"position":"posición 2 · abierta"}],
    'F/E': [{"frets":[0,0,2,2,1,1],"fingers":[0,0,2,2,1,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[0,3,3,2,1,0],"fingers":[0,3,3,2,1,0],"baseFret":1,"position":"posición 2 · abierta"}],
    'F/G': [{"frets":[3,0,3,0,1,1],"fingers":[2,0,2,0,1,1],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[3,3,3,2,1,3],"fingers":[3,3,3,2,1,3],"baseFret":1,"position":"posición 2 · abierta"}],
    'G#m/G': [{"frets":[3,2,1,1,0,3],"fingers":[3,2,1,1,0,3],"baseFret":1,"position":"posición 1 · abierta"},{"frets":[3,2,1,0,4,4],"fingers":[3,2,1,0,4,4],"baseFret":1,"position":"posición 2 · abierta"}],
    // Inversiones previamente verificadas:
    'D/F#': [{ frets:[2,-1,0,2,3,2], fingers:[1,0,0,2,3,1], baseFret:1, position:'inversión F# en sexta cuerda' }],
    'C/G': [{ frets:[3,3,2,0,1,0], fingers:[3,4,2,0,1,0], baseFret:1, position:'inversión G en sexta cuerda' }],
    'G/B': [{ frets:[-1,2,0,0,0,3], fingers:[0,2,0,0,0,3], baseFret:1, position:'inversión B en quinta cuerda' }],
    'A/C#': [{ frets:[-1,4,2,2,2,0], fingers:[0,3,1,1,1,0], baseFret:1, position:'inversión C# en quinta cuerda' }],
    // Inversiones verificadas: dos posiciones cuando hay una alternativa útil y correcta.
    'Eb/G': [
      { frets:[3,1,1,0,4,3], fingers:[3,1,1,0,4,2], position:'inversión G · posición abierta' },
      { frets:[-1,-1,5,0,4,6], fingers:[0,0,2,0,1,3], baseFret:4, position:'inversión G · trastes 4–6' }
    ],
    'E/G#': [
      { frets:[4,2,2,4,0,0], fingers:[3,1,1,4,0,0], baseFret:1, position:'inversión G# · posición abierta-ampliada' },
      { frets:[4,-1,-1,4,0,0], fingers:[1,0,0,2,0,0], baseFret:4, position:'inversión G# · traste 4' }
    ],
    'Am/C': [
      { frets:[-1,3,2,2,1,0], fingers:[0,3,2,4,1,0], position:'inversión C · posición abierta' },
      { frets:[-1,3,2,2,-1,0], fingers:[0,3,1,2,0,0], position:'inversión C · cuatro cuerdas' }
    ],
    'Ab/C': [
      { frets:[-1,3,1,1,1,4], fingers:[0,3,1,1,1,4], position:'inversión C · posición abierta-ampliada' },
      { frets:[-1,3,1,1,1,-1], fingers:[0,3,1,1,1,0], position:'inversión C · cinco cuerdas' }
    ],
    'B/D#': [
      { frets:[-1,-1,1,-1,0,2], fingers:[0,0,1,0,0,2], position:'inversión D# · cuerdas agudas' },
      { frets:[-1,6,4,4,0,-1], fingers:[0,3,1,2,0,0], baseFret:4, position:'inversión D# · trastes 4–6' }
    ],
    'C#m/G#': [
      { frets:[-1,-1,-1,1,2,0], fingers:[0,0,0,1,2,0], position:'inversión G# · cuerdas agudas' },
      { frets:[4,-1,2,1,2,0], fingers:[3,0,2,1,4,0], baseFret:1, position:'inversión G# · posición ampliada' }
    ]
  };

  function getVoicing(symbol) {
    const parsed = parse(symbol);
    if (!parsed) return null;
    if (parsed.bass && parsed.bass !== parsed.root) {
      const inversionQuality = qualityKey(parsed.quality);
      if (inversionQuality === null) return { parsed, supported:false, reason:'Todavía no hay una digitación verificada para esta inversión.' };
      const inversionEntry = SLASH_VOICINGS[parsed.root + parsed.quality + '/' + parsed.bass];
      if (!inversionEntry) return { parsed, supported:false, reason:'Todavía no hay una digitación verificada para esta inversión.' };
      const inversion = Array.isArray(inversionEntry) ? inversionEntry[0] : inversionEntry;
      const positiveFrets = inversion.frets.filter(fret => fret > 0);
      const baseFret = inversion.baseFret || (positiveFrets.length ? Math.min(...positiveFrets) : 1);
      return { parsed, supported:true, frets:inversion.frets.slice(), fingers:inversion.fingers.slice(), baseFret, position:inversion.position };
    }
    const key = qualityKey(parsed.quality);
    const extended = !parsed.bass && EXTENDED_VOICINGS[parsed.root + '|' + key];
    if (extended && extended.length) {
      const first = extended[0];
      return { parsed, supported:true, frets:first.frets.slice(), fingers:first.fingers.slice(), baseFret:first.baseFret, position:first.position };
    }
    const openShape = OPEN_VOICINGS[parsed.root + '|' + key];
    if (openShape) return { parsed, supported:true, frets:openShape.frets.slice(), fingers:openShape.fingers.slice(), baseFret:1, position:'abierta' };
    if (!key || !SHAPES[key]) return { parsed, supported:false, reason:'Todavía no hay una digitación verificada para esta variante.' };
    const pc = NOTE_PC[parsed.root];
    const eFret = (pc - 4 + 12) % 12;
    const aFret = (pc - 9 + 12) % 12;
    let shape, baseFret, position;
    if (eFret === 0) { shape=SHAPES[key].openE; baseFret=1; position='abierta'; }
    else if (aFret === 0) { shape=SHAPES[key].openA; baseFret=1; position='abierta'; }
    else if (aFret <= eFret) { shape=SHAPES[key].A; baseFret=aFret; position='quinta cuerda'; }
    else { shape=SHAPES[key].E; baseFret=eFret; position='sexta cuerda'; }
    const shift=baseFret>1?baseFret-1:0;
    const absoluteFrets=shape.frets.map(fret=>fret>0?fret+shift:fret);
    return { parsed, supported:true, frets:absoluteFrets, fingers:shape.fingers.slice(), baseFret, position };
  }

  function getVoicings(symbol) {
    const result = getVoicing(symbol);
    if (!result) return null;
    if (!result.supported) return result;
    const parsed = result.parsed;
    let variants = null;
    if (parsed.bass && parsed.bass !== parsed.root) {
      const entry = SLASH_VOICINGS[parsed.root + parsed.quality + '/' + parsed.bass];
      variants = Array.isArray(entry) ? entry : (entry ? [entry] : null);
    } else if (!parsed.bass) {
      variants = EXTENDED_VOICINGS[parsed.root + '|' + qualityKey(parsed.quality)];
    }
    const voicings = (variants || [result]).map(item => ({
      frets:item.frets.slice(), fingers:item.fingers.slice(),
      baseFret:item.baseFret || result.baseFret, position:item.position
    }));
    return { ...result, voicings };
  }

  function renderSvg(symbol, voicingIndex) {
    const result = getVoicings(symbol);
    const voicing = result && result.supported ? result.voicings[Math.max(0,Math.min(result.voicings.length-1,Number(voicingIndex)||0))] : null;
    if (!voicing) return '';
    const { frets, fingers, baseFret } = voicing;
    const x0=44, xGap=34, y0=52, yGap=30, width=260, height=228;
    const maxRelative=Math.max(4,...frets.filter(f=>f>0).map(f=>f-(baseFret>1?baseFret-1:0)));
    const visible=Math.min(5,Math.max(4,maxRelative));
    const shift=baseFret>1?baseFret-1:0;
    const lines=[];
    for(let s=0;s<6;s++) lines.push('<line x1="'+(x0+s*xGap)+'" y1="'+y0+'" x2="'+(x0+s*xGap)+'" y2="'+(y0+visible*yGap)+'" class="chord-diagram-string"/>');
    for(let f=0;f<=visible;f++) lines.push('<line x1="'+x0+'" y1="'+(y0+f*yGap)+'" x2="'+(x0+5*xGap)+'" y2="'+(y0+f*yGap)+'" class="chord-diagram-fret'+(f===0&&baseFret===1?' chord-diagram-nut':'')+'"/>');
    const marks=[];
    frets.forEach((f,s)=>{
      const x=x0+s*xGap;
      if(f<0){marks.push('<text x="'+x+'" y="34" text-anchor="middle" class="chord-diagram-muted">×</text>');return;}
      if(f===0){marks.push('<circle cx="'+x+'" cy="34" r="6" class="chord-diagram-open"/>');return;}
      const relative=f-shift;
      if(relative<1||relative>visible)return;
      const y=y0+(relative-.5)*yGap;
      marks.push('<circle cx="'+x+'" cy="'+y+'" r="10" class="chord-diagram-dot"/>');
      if(fingers[s]) marks.push('<text x="'+x+'" y="'+(y+3.5)+'" text-anchor="middle" class="chord-diagram-finger">'+fingers[s]+'</text>');
    });
    const fretLabel=baseFret>1?'<text x="12" y="'+(y0+17)+'" class="chord-diagram-fret-number">'+baseFret+'º</text>':'';
    const stringLabels=['6ª','5ª','4ª','3ª','2ª','1ª'].map((label,index)=>'<text x="'+(x0+index*xGap)+'" y="17" text-anchor="middle" class="chord-diagram-string-label">'+label+'</text>');
    return '<svg class="chord-diagram-svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="Diagrama de '+symbol+' en guitarra">'+stringLabels.join('')+lines.join('')+marks.join('')+fretLabel+'</svg>';
  }

  return { parse, getVoicing, getVoicings, renderSvg, qualityKey };
});
