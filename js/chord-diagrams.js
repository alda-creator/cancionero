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
    if (q === 'sus4' || q === 'sus') return 'sus4';
    if (q === 'sus2') return 'sus2';
    if (q === '9') return '9';
    if (q === 'add9' || q === 'add 9') return 'add9';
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
    'G|9': [
      { frets:[3,-1,0,2,0,1], fingers:[2,0,0,3,0,1], baseFret:1, position:'abierta · sexta cuerda' },
      { frets:[-1,10,9,10,10,10], fingers:[0,2,1,3,3,3], baseFret:9, position:'trastes 9–10 · quinta cuerda' },
      { frets:[-1,-1,5,4,6,5], fingers:[0,0,2,1,4,3], baseFret:4, position:'trastes 4–6 · cuatro cuerdas' }
    ],
    'D|add9': [
      { frets:[-1,-1,0,2,5,2], fingers:[0,0,0,1,4,2], baseFret:2, position:'posición abierta-ampliada · cuatro cuerdas' },
      { frets:[-1,5,4,2,3,0], fingers:[0,3,2,1,4,0], baseFret:2, position:'posición móvil · quinta cuerda' },
      { frets:[-1,5,4,2,5,5], fingers:[0,3,2,1,4,4], baseFret:2, position:'posición móvil · quinta cuerda (variante)' }
    ]
  };

  const SLASH_VOICINGS = {
    'D/F#': { frets:[2,-1,0,2,3,2], fingers:[1,0,0,2,3,1], position:'inversión F# en sexta cuerda' },
    'C/G': { frets:[3,3,2,0,1,0], fingers:[3,4,2,0,1,0], position:'inversión G en sexta cuerda' },
    'G/B': { frets:[-1,2,0,0,0,3], fingers:[0,2,0,0,0,3], position:'inversión B en quinta cuerda' },
    'A/C#': { frets:[-1,4,2,2,2,0], fingers:[0,3,1,1,1,0], position:'inversión C# en quinta cuerda' }
  };

  function getVoicing(symbol) {
    const parsed = parse(symbol);
    if (!parsed) return null;
    if (parsed.bass && parsed.bass !== parsed.root) {
      if (parsed.quality && qualityKey(parsed.quality) !== 'major') return { parsed, supported:false, reason:'Todavía no hay una digitación verificada para esta inversión.' };
      const inversion = SLASH_VOICINGS[parsed.root + '/' + parsed.bass];
      if (!inversion) return { parsed, supported:false, reason:'Todavía no hay una digitación verificada para esta inversión.' };
      return { parsed, supported:true, frets:inversion.frets.slice(), fingers:inversion.fingers.slice(), baseFret:1, position:inversion.position };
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
    const variants = !parsed.bass ? EXTENDED_VOICINGS[parsed.root + '|' + qualityKey(parsed.quality)] : null;
    const voicings = (variants || [result]).map(item => ({
      frets:item.frets.slice(), fingers:item.fingers.slice(),
      baseFret:item.baseFret, position:item.position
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
