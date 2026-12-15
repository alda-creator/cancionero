'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ChordDiagrams = require('../js/chord-diagrams');

function verify(symbol, expectedBaseFret, expectedPosition) {
  const result = ChordDiagrams.getVoicing(symbol);
  assert.ok(result, symbol + ' should parse');
  assert.equal(result.supported, true, symbol + ' should have a verified voicing');
  assert.equal(result.baseFret, expectedBaseFret, symbol + ' base fret');
  assert.equal(result.position, expectedPosition, symbol + ' position');
  assert.equal(result.frets.length, 6);
  assert.equal(result.fingers.length, 6);
  assert.ok(ChordDiagrams.renderSvg(symbol).includes('<svg'));
  return result;
}

const eMajor = verify('E', 1, 'abierta');
assert.deepEqual(eMajor.frets, [0,2,2,1,0,0]);
verify('A', 1, 'abierta');
verify('Am', 1, 'abierta');
verify('Em', 1, 'abierta');
verify('F', 1, 'sexta cuerda');
verify('C', 1, 'abierta');
verify('D', 1, 'abierta');
verify('G', 1, 'abierta');
verify('Dm', 1, 'abierta');
verify('G7', 1, 'abierta');
assert.equal(ChordDiagrams.qualityKey('9'),'9');
assert.equal(ChordDiagrams.qualityKey('add9'),'add9');
assert.equal(ChordDiagrams.qualityKey('madd9'),'madd9');
assert.equal(ChordDiagrams.qualityKey('add2'),'add9');
assert.equal(ChordDiagrams.qualityKey('2'),'add9');
assert.equal(ChordDiagrams.qualityKey('m9'),'m9');
assert.equal(ChordDiagrams.qualityKey('6'),'6');
assert.equal(ChordDiagrams.qualityKey('m6'),'m6');
assert.equal(ChordDiagrams.qualityKey('dim'),'dim');
assert.equal(ChordDiagrams.qualityKey('ø'),'ø');
// Verifica notas reales por cuerda en afinación estándar E-A-D-G-B-E.
const STANDARD_TUNING = [4,9,2,7,11,4];
const ADD9_TONES = { Cadd9:[0,2,4,7], Aadd9:[1,4,9,11], Gadd9:[2,7,9,11] };
for (const [symbol, expectedNotes] of Object.entries(ADD9_TONES)) {
  const result = ChordDiagrams.getVoicings(symbol);
  assert.equal(result.supported,true,symbol + ' should be supported');
  assert.equal(result.voicings.length,2,symbol + ' should offer two verified positions');
  for (const [index, voicing] of result.voicings.entries()) {
    const actualNotes = [...new Set(voicing.frets.flatMap((fret,string) =>
      fret < 0 ? [] : [(STANDARD_TUNING[string] + fret) % 12]
    ))].sort((a,b)=>a-b);
    assert.deepEqual(actualNotes,expectedNotes,symbol + ' voicing ' + (index+1) + ' must contain only its chord tones');
    assert.equal(voicing.frets.length,6);
    assert.equal(voicing.fingers.length,6);
    voicing.frets.forEach((fret,string)=>{
      if(fret>0) assert.ok(voicing.fingers[string]>=1&&voicing.fingers[string]<=4,
        symbol + ' voicing ' + (index+1) + ' needs a valid finger on string ' + (string+1));
      else assert.equal(voicing.fingers[string],0,
        symbol + ' open/muted strings must not show a finger number');
    });
    assert.ok(ChordDiagrams.renderSvg(symbol,index).includes('<svg'));
  }
}
// Inversiones añadidas en v1.6.60: validar notas exactas y que la nota más grave
// sea la tercera o quinta indicada después de la barra.
const SLASH_TUNING_MIDI = [40,45,50,55,59,64];
const VERIFIED_SLASH = {
  'Eb/G': { frets:[3,1,1,0,4,3], notes:[3,7,10], bass:7 },
  'E/G#': { frets:[4,2,2,4,0,0], notes:[4,8,11], bass:8 },
  'Am/C': { frets:[-1,3,2,2,1,0], notes:[0,4,9], bass:0 },
  'Ab/C': { frets:[-1,3,1,1,1,4], notes:[0,3,8], bass:0 }
};
for (const [symbol, expected] of Object.entries(VERIFIED_SLASH)) {
  const result = ChordDiagrams.getVoicing(symbol);
  assert.equal(result.supported,true,symbol + ' should have a verified inversion');
  assert.deepEqual(result.frets,expected.frets,symbol + ' fingering');
  assert.equal(result.frets.length,6);
  assert.equal(result.fingers.length,6);
  const sounding = result.frets.flatMap((fret,string) =>
    fret < 0 ? [] : [{midi:SLASH_TUNING_MIDI[string]+fret,pc:(SLASH_TUNING_MIDI[string]+fret)%12}]
  );
  const actualNotes = [...new Set(sounding.map(note=>note.pc))].sort((a,b)=>a-b);
  assert.deepEqual(actualNotes,expected.notes,symbol + ' must contain exactly its triad notes');
  assert.equal(sounding.reduce((lowest,note)=>note.midi<lowest.midi?note:lowest).pc,expected.bass,
    symbol + ' lowest sounding note must be the requested inversion bass');
  result.frets.forEach((fret,string)=>{
    if(fret>0) assert.ok(result.fingers[string]>=1&&result.fingers[string]<=4,
      symbol + ' needs a valid finger on string ' + (string+1));
    else assert.equal(result.fingers[string],0,symbol + ' open/muted strings must not show a finger number');
  });
  assert.ok(ChordDiagrams.renderSvg(symbol).includes('<svg'),symbol + ' should render');
}
// v1.6.61: alternativas de inversiones y nuevas familias add9/add2.
const EXTENDED_NEW = {
  'Emadd9': { notes:[4,6,7,11], bass:4, frets:[[0,2,2,0,0,2],[0,2,4,0,0,0]] },
  'Bbadd9': { notes:[0,2,5,10], bass:10, frets:[[6,5,0,5,6,6],[-1,1,0,5,3,1]] },
  'Dadd2': { notes:[2,4,6,9], bass:2, frets:[[-1,-1,0,2,5,2],[-1,5,4,2,3,0],[-1,5,4,2,5,5]] }
};
for (const [symbol, expected] of Object.entries(EXTENDED_NEW)) {
  const result=ChordDiagrams.getVoicings(symbol);
  assert.equal(result.supported,true,symbol+' should have a verified voicing');
  assert.equal(result.voicings.length,expected.frets.length,symbol+' position count');
  for (const [index,voicing] of result.voicings.entries()) {
    const sounding=voicing.frets.flatMap((fret,string)=>fret<0?[]:[{midi:SLASH_TUNING_MIDI[string]+fret,pc:(SLASH_TUNING_MIDI[string]+fret)%12}]);
    assert.deepEqual([...new Set(sounding.map(n=>n.pc))].sort((a,b)=>a-b),expected.notes,symbol+' notes '+(index+1));
    assert.equal(sounding.reduce((lowest,n)=>n.midi<lowest.midi?n:lowest).pc,expected.bass,symbol+' bass '+(index+1));
    assert.ok(ChordDiagrams.renderSvg(symbol,index).includes('<svg'));
  }
}
const NEW_SLASH = {
  'B/D#': {notes:[3,6,11],bass:3,frets:[[-1,-1,1,-1,0,2],[-1,6,4,4,0,-1]]},
  'C#m/G#': {notes:[1,4,8],bass:8,frets:[[-1,-1,-1,1,2,0],[4,-1,2,1,2,0]]},
  'Eb/G': {notes:[3,7,10],bass:7,frets:[[3,1,1,0,4,3],[-1,-1,5,0,4,6]]},
  'E/G#': {notes:[4,8,11],bass:8,frets:[[4,2,2,4,0,0],[4,-1,-1,4,0,0]]},
  'Am/C': {notes:[0,4,9],bass:0,frets:[[-1,3,2,2,1,0],[-1,3,2,2,-1,0]]},
  'Ab/C': {notes:[0,3,8],bass:0,frets:[[-1,3,1,1,1,4],[-1,3,1,1,1,-1]]}
};
for (const [symbol,expected] of Object.entries(NEW_SLASH)) {
  const result=ChordDiagrams.getVoicings(symbol);
  assert.equal(result.supported,true,symbol+' should be supported');
  assert.equal(result.voicings.length,2,symbol+' should offer two positions');
  for (const [index,voicing] of result.voicings.entries()) {
    assert.deepEqual(voicing.frets,expected.frets[index],symbol+' position '+(index+1)+' fingering');
    const sounding=voicing.frets.flatMap((fret,string)=>fret<0?[]:[{midi:SLASH_TUNING_MIDI[string]+fret,pc:(SLASH_TUNING_MIDI[string]+fret)%12}]);
    assert.deepEqual([...new Set(sounding.map(n=>n.pc))].sort((a,b)=>a-b),expected.notes,symbol+' exact chord tones '+(index+1));
    assert.equal(sounding.reduce((lowest,n)=>n.midi<lowest.midi?n:lowest).pc,expected.bass,symbol+' inversion bass '+(index+1));
    voicing.frets.forEach((fret,string)=>{ if(fret>0) assert.ok(voicing.fingers[string]>=1&&voicing.fingers[string]<=4,symbol+' valid finger'); else assert.equal(voicing.fingers[string],0,symbol+' no finger on open/muted string'); });
    assert.ok(ChordDiagrams.renderSvg(symbol,index).includes('<svg'));
  }
}
assert.equal(ChordDiagrams.getVoicing('Dm/F#').supported,false,
  'minor inversions without an explicit verified shape must remain unsupported');
assert.equal(ChordDiagrams.getVoicing('C/E').supported,true,
  'unregistered major inversions must remain unsupported');

const g9=ChordDiagrams.getVoicings('G9');
assert.equal(g9.supported,true);
assert.equal(g9.voicings.length,3,'G9 should offer three verified positions');
assert.deepEqual(g9.voicings[0].frets,[3,-1,0,2,0,1]);
assert.deepEqual(g9.voicings[1].frets,[-1,10,9,10,10,10]);
assert.deepEqual(g9.voicings[2].frets,[-1,-1,5,4,6,5]);
const dadd9=ChordDiagrams.getVoicings('Dadd9');
assert.equal(dadd9.supported,true);
assert.equal(dadd9.voicings.length,3,'Dadd9 should offer three verified positions');
assert.deepEqual(dadd9.voicings[0].frets,[-1,-1,0,2,5,2]);
assert.deepEqual(dadd9.voicings[1].frets,[-1,5,4,2,3,0]);
assert.deepEqual(dadd9.voicings[2].frets,[-1,5,4,2,5,5]);
assert.ok(ChordDiagrams.renderSvg('G9',2).includes('<svg'),'alternate voicings must render');
assert.ok(ChordDiagrams.renderSvg('Dadd9',0).includes('<svg'),'Dadd9 open-position variant must render');
assert.ok(ChordDiagrams.renderSvg('Dadd9',1).includes('<svg'),'Dadd9 second variant must render');
assert.equal(ChordDiagrams.getVoicings('C9').supported,true,'C9 is present in the official catalog and now has verified voicings');
verify('Cmaj7', 1, 'abierta');
verify('Bm7', 2, 'quinta cuerda');
verify('Asus2', 1, 'abierta');
verify('Dsus4', 5, 'quinta cuerda');

const slash = ChordDiagrams.getVoicing('D/F#');
assert.equal(slash.supported, true);
assert.equal(slash.parsed.bass, 'F#');
assert.deepEqual(slash.frets, [2,-1,0,2,3,2]);
verify('G/B', 1, 'inversión B en quinta cuerda');
assert.ok(ChordDiagrams.renderSvg('C').includes('6ª'));
assert.ok(ChordDiagrams.renderSvg('C').includes('1ª'));
assert.equal(ChordDiagrams.getVoicing('Dm/F#').supported, false, 'minor slash inversions without a dedicated shape are not guessed');
assert.equal(ChordDiagrams.getVoicing('C/E').supported, true, 'C/E occurs in the official catalog and now has a verified diagram');
const unsupported = ChordDiagrams.getVoicing('Bdim');
assert.equal(unsupported.supported, false);
assert.match(unsupported.reason, /digitación verificada/);
assert.equal(ChordDiagrams.getVoicing('H7'), null);
assert.equal(ChordDiagrams.renderSvg('H7'), '');



// v1.6.62: cobertura completa de los símbolos detectados en el respaldo oficial de 686 canciones.
const CATALOG_NEW_SYMBOLS = ["A#/D","Badd9","Bm/A","C9","Amadd9","Em/D","G6","A6","Am6","Bm/A#","D/A","Em9","F/A","F/D","G/D","G2","Gm/F","Am9","Eb9","F#dim","F#m/D#","F#m/E","Fadd9","Fmadd9","A/E","A9","C/F","C2","D9","E6","G#/G","G/A","G/C","G2/B","A#/C","A#dim","A#m/G","A6/B","Am/G","Am7/C","Bm/G#","Bm9","Bø","C#/B","C#m/B","C/B","C/E","Cm7/D#","D6","D7/F#","Dm/Bb","Dm6","E/D","Em/F","Em6","F#9","F#m/F","F/E","F/G","F9","G#m/G"];
const CATALOG_INTERVALS = {"2":[0,2,4,7],"6":[0,4,7,9],"7":[0,4,7,10],"9":[0,2,4,7,10],"":[0,4,7],"m":[0,3,7],"maj7":[0,4,7,11],"M7":[0,4,7,11],"m7":[0,3,7,10],"sus2":[0,2,7],"sus4":[0,5,7],"add9":[0,2,4,7],"madd9":[0,2,3,7],"m9":[0,2,3,7,10],"m6":[0,3,7,9],"dim":[0,3,6],"ø":[0,3,6,10]};
const CATALOG_NOTE_PC = {"C":0,"B#":0,"C#":1,"Db":1,"D":2,"D#":3,"Eb":3,"E":4,"Fb":4,"F":5,"E#":5,"F#":6,"Gb":6,"G":7,"G#":8,"Ab":8,"A":9,"A#":10,"Bb":10,"B":11,"Cb":11};
for (const symbol of CATALOG_NEW_SYMBOLS) {
  const match=symbol.match(/^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/);
  assert.ok(match,symbol+' should parse');
  const root=match[1],quality=match[2],bass=match[3]||root;
  const formula=CATALOG_INTERVALS[quality];
  assert.ok(formula,symbol+' should have an audited chord formula');
  const expected=new Set(formula.map(interval=>(CATALOG_NOTE_PC[root]+interval)%12));
  expected.add(CATALOG_NOTE_PC[bass]);
  const result=ChordDiagrams.getVoicings(symbol);
  assert.equal(result.supported,true,symbol+' must have a diagram');
  assert.equal(result.voicings.length,2,symbol+' must provide two positions');
  for(const [index,voicing] of result.voicings.entries()){
    const sounding=voicing.frets.flatMap((fret,string)=>fret<0?[]:[{midi:SLASH_TUNING_MIDI[string]+fret,pc:(SLASH_TUNING_MIDI[string]+fret)%12}]);
    const actual=new Set(sounding.map(n=>n.pc));
    assert.deepEqual([...actual].sort((a,b)=>a-b),[...expected].sort((a,b)=>a-b),symbol+' exact chord tones '+(index+1));
    assert.equal(sounding.reduce((lowest,n)=>n.midi<lowest.midi?n:lowest).pc,CATALOG_NOTE_PC[bass],symbol+' bass note '+(index+1));
    assert.equal(voicing.frets.length,6);
    assert.equal(voicing.fingers.length,6);
    voicing.frets.forEach((fret,string)=>{
      if(fret>0)assert.ok(voicing.fingers[string]>=1&&voicing.fingers[string]<=4,symbol+' valid finger '+(index+1));
      else assert.equal(voicing.fingers[string],0,symbol+' open/muted finger '+(index+1));
    });
    assert.ok(ChordDiagrams.renderSvg(symbol,index).includes('<svg'),symbol+' renders position '+(index+1));
  }
}
assert.equal(ChordDiagrams.getVoicings('G2').supported,true,'G2 aliases the verified add2/add9 voicing family');
assert.equal(ChordDiagrams.getVoicings('C2').supported,true,'C2 aliases the verified add2/add9 voicing family');

const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
assert.ok(indexHtml.includes('<script src="./js/chord-diagrams.js"></script>'));
assert.ok(indexHtml.includes('id="chord-diagram-overlay"'));
assert.ok(indexHtml.includes('role="dialog" aria-modal="true" aria-labelledby="chord-diagram-title"'));
assert.ok(indexHtml.includes('function openChordDiagram(symbol)'));
assert.ok(indexHtml.includes('const directChord=window.ChordModel && query ? window.ChordModel.parseChordSymbol(query) : null;'),
  'dictionary search should parse exact chord symbols and slash inversions');
assert.ok(indexHtml.includes("title.textContent='Búsqueda directa: '+symbol;"),'dictionary should expose a direct symbol result');
assert.ok(indexHtml.includes('digitación(es) verificadas'),'direct lookup should report verified voicing count');
assert.ok(indexHtml.includes('Todavía no hay una digitación verificada'),'direct lookup should preserve unsupported-chord warning');

assert.ok(indexHtml.includes('id="chord-diagram-positions"'));
assert.ok(indexHtml.includes('function renderChordDiagramPosition(index)'));
assert.ok(indexHtml.includes("event.target.closest('[data-chord-position]')"));
assert.ok(indexHtml.includes('touch-action:pan-y'), 'diagram should allow vertical pan while handling horizontal swipes');
assert.ok(indexHtml.includes('function moveChordDiagramPosition(direction)'));
assert.ok(indexHtml.includes('function chordDiagramSwipeDirection(deltaX,deltaY)'));
assert.ok(indexHtml.includes('Math.abs(deltaX)<45'), 'short movements should not change position');
assert.ok(indexHtml.includes('Math.abs(deltaX)<Math.abs(deltaY)*1.25'), 'vertical movement should not count as swipe');
assert.ok(indexHtml.includes('return deltaX<0?1:-1'), 'left advances and right goes back');
assert.ok(indexHtml.includes("document.addEventListener('pointerdown'"));
assert.ok(indexHtml.includes("document.addEventListener('pointerup'"));
assert.ok(indexHtml.includes("document.addEventListener('pointercancel'"));
assert.ok(indexHtml.includes("event.pointerType!=='touch'&&event.pointerType!=='pen'"), 'mouse remains unaffected');
assert.ok(indexHtml.includes('if(next<0||next>=chordDiagramVoicings.length)return'), 'swipe stops at first and last position');
assert.ok(indexHtml.includes('function closeChordDiagram()'));
assert.ok(indexHtml.includes("event.target.id==='chord-diagram-overlay'"));
assert.ok(indexHtml.includes("event.key==='Escape'"));
assert.ok(indexHtml.includes("event.key==='Tab'&&isOpen"), 'keyboard focus should stay inside the modal');
assert.ok(indexHtml.includes('window.scrollTo(0,chordDiagramPreviousScrollY)'));
assert.ok(indexHtml.includes('appendClickableChordLine(chord, line.chords, currentTransposeSteps)'));
assert.ok(indexHtml.includes('chord.dataset.chordSymbol = placement.displaySymbol'), 'structured song chords must expose the symbol for the shared diagram click handler');
assert.ok(indexHtml.includes("chord.setAttribute('role', 'button')"), 'structured song chords must be announced as buttons');
assert.ok(indexHtml.includes('chord.tabIndex = 0'), 'structured song chords must be keyboard reachable');
assert.ok(indexHtml.includes("'Ver diagrama del acorde ' + placement.displaySymbol"), 'structured song chords need an accessible action label');
assert.ok(indexHtml.includes('chord.dataset.chordSymbol=placement.displaySymbol'));
assert.ok(indexHtml.includes('chord.dataset.chordSymbol=root+suffix'));
// La etiqueta de versión se valida en el contrato común del laboratorio.
const cacheName = serviceWorker.match(/const CACHE_NAME = ['"]([^'"]+)['"]/);
assert.ok(cacheName, 'service worker cache name should exist');
assert.ok(serviceWorker.includes("'./js/chord-diagrams.js'"), 'diagram module should be precached for offline use');
assert.ok(cacheName[1].startsWith('cancionero-lab-cache-v'), 'must use the isolated laboratory cache');
console.log('Chord diagram model and viewer integration tests passed.');
