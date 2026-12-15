const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert.deepEqual(manifest.icons, [{
  src: 'icon.png',
  type: 'image/png',
  sizes: '1024x1024',
  purpose: 'any'
}], 'La instalación PWA debe usar únicamente el PNG original de la iglesia.');
assert.ok(fs.existsSync(path.join(root, 'icon.png')), 'Debe existir el icono PNG original.');
assert.ok(html.includes('<link rel="apple-touch-icon" href="icon.png">'), 'iOS debe seguir usando el PNG original.');
assert.ok(sw.includes("'./icon.png'"), 'El Service Worker debe precargar el icono oficial para uso offline.');
assert.ok(!manifest.icons.some(icon => icon.src.includes('cancionero-icon.svg')), 'El SVG interno no debe reemplazar el logo de la iglesia en Android.');

console.log('Official PWA install icon contract tests passed.');
