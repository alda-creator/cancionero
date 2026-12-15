const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const navigateStart = source.indexOf('function navigateSetlist(direction)');
const navigateEnd = source.indexOf('function openEditor()', navigateStart);
assert.ok(navigateStart >= 0 && navigateEnd > navigateStart);
const navigate = source.slice(navigateStart, navigateEnd);
assert.match(navigate, /buildBlocksHTML\(document\.getElementById\('live-body'\)\);[\s\S]{0,260}liveScreen\.scrollTop\s*=\s*0;/);

const liveStart = source.indexOf('function openLiveView()');
const liveEnd = source.indexOf('function closeLiveView()', liveStart);
assert.ok(liveStart >= 0 && liveEnd > liveStart);
const live = source.slice(liveStart, liveEnd);
assert.match(live, /buildBlocksHTML\(liveBody\);[\s\S]{0,260}liveScreen\.style\.display\s*=\s*'flex';[\s\S]{0,260}liveScreen\.scrollTop\s*=\s*0;/);


assert.ok(!source.includes('screen-wake-lock-btn'), 'Los botones manuales de Wake Lock deben desaparecer.');
assert.ok(!source.includes('live-screen-wake-lock-btn'), 'El botón manual de En Vivo debe desaparecer.');
assert.ok(!source.includes('function toggleScreenWakeLock()'));
assert.ok(source.includes('function enableAutomaticScreenWakeLock()'));
assert.ok(source.includes("navigator.wakeLock.request('screen')"));
assert.ok(source.includes("document.addEventListener('visibilitychange'"));
assert.ok(source.includes("document.addEventListener('pointerdown'"));
assert.ok(source.includes('function disableScreenWakeLock()'));
const showListStart = source.indexOf('function showList()');
const showListEnd = source.indexOf('function deleteCurrentSong()', showListStart);
assert.ok(showListStart >= 0 && showListEnd > showListStart);
assert.ok(source.slice(showListStart, showListEnd).includes('disableScreenWakeLock();'));
const editStart = source.indexOf('function editCurrentSong()');
const editEnd = source.indexOf('function deleteCurrentSong()', editStart);
assert.ok(editStart >= 0 && editEnd > editStart);
assert.ok(source.slice(editStart, editEnd).includes('disableScreenWakeLock();'));

console.log('Live navigation and automatic screen wake lock contract tests passed.');
