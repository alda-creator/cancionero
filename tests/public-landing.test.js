'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public-landing.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'public-landing.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const appIcon = path.join(root, 'assets', 'cancionero-icon.svg');
const appleTouchIcon = path.join(root, 'icon.png');

for (const required of [
  'id="public-landing"',
  'aria-label="Presentación de Cancionero"',
  'Todo tu repertorio,',
  '686 cantos oficiales',
  'Catálogo para consultar',
  'Prepara tu próximo culto',
  'Herramientas para músicos',
  'Comparte en tiempo real',
  'iPhone y iPad',
  'Android',
  'Entrar a Cancionero',
  'Cómo instalarlo',
  'Instalar Cancionero',
  'public-landing.css',
  'public-landing.js',
  'isMobile',
  'isStandalone',
  'navigator.standalone'
]) {
  assert.ok(html.includes(required), 'Falta contenido o integración de la página pública: ' + required);
}

assert.ok(css.includes('html.public-landing-mode #public-landing'));
assert.ok(css.includes('html.public-landing-mode body > .container'));
assert.ok(css.includes('@media(max-width:480px)'));
assert.ok(css.includes('@media(prefers-reduced-motion:reduce)'));
assert.ok(js.includes('window.openCancioneroFromLanding'));
assert.ok(js.includes('window.togglePublicInstallGuide'));
assert.ok(js.includes("window.addEventListener('beforeinstallprompt'"));
assert.ok(js.includes("window.addEventListener('appinstalled'"));
assert.ok(js.includes('promptEvent.userChoice'));
assert.ok(sw.includes("const CACHE_NAME = 'cancionero-cache-v21'"));
assert.ok(sw.includes("'./public-landing.css'"));
assert.ok(sw.includes("'./public-landing.js'"));
assert.ok(fs.existsSync(appIcon), 'El icono vectorial PWA del proyecto debe existir.');
assert.ok(fs.existsSync(appleTouchIcon), 'El icono PNG de pantalla de inicio para iOS debe existir.');
assert.equal(manifest.icons.length, 1, 'Android debe recibir una sola fuente de icono para evitar elegir el emblema interno.');
assert.equal(manifest.icons[0].src, 'icon.png');
assert.equal(manifest.icons[0].sizes, '1024x1024');
assert.equal(manifest.icons[0].type, 'image/png');
assert.equal(manifest.icons[0].purpose, 'any');
assert.ok(html.includes('rel="apple-touch-icon" href="icon.png"'));
assert.ok(sw.includes("'./assets/cancionero-icon.svg'"));
assert.ok(sw.includes("'./icon.png'"));
assert.ok(html.includes('Ejemplo visual: busca esta opción en el menú Compartir.'));
assert.ok(html.includes('Ejemplo visual: la opción puede variar según el navegador.'));
assert.ok(css.includes('.public-guide-visual'));
assert.ok(css.includes('.public-guide-android-menu-panel'));
assert.equal(manifest.start_url, './index.html', 'La entrada instalada de la PWA debe permanecer intacta.');
assert.equal(manifest.display, 'standalone', 'La PWA debe conservar su apertura independiente.');
assert.ok(!js.includes('localStorage'), 'La presentación no debe interferir con las preferencias de la aplicación.');

console.log('Public landing, installation guidance, and PWA entry contract tests passed.');
