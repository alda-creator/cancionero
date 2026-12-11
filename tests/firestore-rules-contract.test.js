'use strict';

// Contrato estructural mínimo de las reglas. No sustituye una ejecución real
// con Firebase Emulator Suite antes de publicar las reglas.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const rules = fs.readFileSync('firestore.rules', 'utf8');

assert.match(rules, /allow read: if true;/,
  'La lectura pública del catálogo debe conservarse.');
assert.match(rules, /request\.auth\.token\.firebase\.identities\.keys\(\)\.hasAny\(\['google\.com'\]\)/,
  'La escritura requiere una identidad Google vinculada y verificada.');
assert.match(rules, /request\.auth\.token\.email_verified == true/,
  'La cuenta Google debe tener correo verificado.');
assert.match(rules, /function isAdmin\(\)/,
  'Debe existir una comprobación administrativa.');
assert.match(rules, /allow create: if isAdmin\(\) \|\| \([\s\S]*?isGoogleUser\(\)[\s\S]*?isCommunitySong\(request\.resource\.data\)/,
  'El administrador puede importar contenido oficial y cualquier usuario Google puede crear canciones comunitarias.');
assert.match(rules, /allow update: if isAdmin\(\) \|\| \([\s\S]*?isGoogleUser\(\)[\s\S]*?isCommunitySong\(resource\.data\)[\s\S]*?isCommunitySong\(request\.resource\.data\)/,
  'Cualquier usuario Google puede editar canciones comunitarias, pero no convertirlas en oficiales.');
assert.match(rules, /allow delete: if isAdmin\(\);/,
  'Solo el administrador puede eliminar canciones.');
assert.match(rules, /function isCommunitySong\(data\)/,
  'Debe existir una barrera común para proteger el catálogo oficial.');
assert.match(rules, /match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/,
  'Las demás colecciones deben permanecer cerradas.');

console.log('Firestore rules contract checks passed (structural only).');


const app = fs.readFileSync('index.html', 'utf8');
const adminEmailMatch = rules.match(/request\.auth\.token\.email\s*==\s*['"]([^'"]+@[^'"]+)['"]/);
assert.ok(adminEmailMatch, 'Debe configurarse un correo administrador explícito en las reglas.');
const adminEmail = adminEmailMatch[1].toLowerCase();
assert.match(adminEmail, /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  'El correo administrador debe tener un formato válido.');
const appAdminEmailsMatch = app.match(/const ADMIN_EMAILS = \[(.*?)\];/);
assert.ok(appAdminEmailsMatch, 'La aplicación debe declarar la lista de administradores.');
assert.ok(appAdminEmailsMatch[1].split(',').some(value =>
  value.trim().replace(/^['"]|['"]$/g, '').toLowerCase() === adminEmail
), 'El correo administrador debe coincidir entre la aplicación y las reglas.');

assert.match(app, /new firebase\.auth\.GoogleAuthProvider\(\)/, 'Google provider required.');
assert.match(app, /linkWithPopup\(provider\)/, 'Anonymous account linking must use popup for Safari compatibility.');
assert.match(app, /signInWithPopup\(provider\)/, 'Google sign-in must use popup for Safari compatibility.');
assert.match(app, /auth\/credential-already-in-use/, 'Existing Google credentials must have a sign-in fallback.');
assert.match(app, /GoogleAuthProvider\.credentialFromError\(error\)/,
  'Existing Google credentials must be recovered from the completed popup error.');
assert.match(app, /firebaseAuth\.signInWithCredential\(credential\)/,
  'Existing Google accounts must reuse the completed OAuth credential without opening a second popup.');
assert.match(app, /function requireGoogleSession\(actionLabel\)/, 'Write guard required.');
assert.match(app, /if \(!isAdminSession\(\)\)[\s\S]*?Solo el administrador puede eliminar canciones/, 'Admin-only delete guard required.');
assert.match(app, /importación del catálogo oficial está reservada al administrador/, 'Admin-only catalog import guard required.');
console.log('Google authentication and UI permission contract checks passed.');

assert.match(rules, /match \/liveRooms\/\{roomCode\}/);
assert.match(rules, /match \/livePresence\/\{presenceId\}/);
assert.match(rules, /request\.auth\.uid == request\.resource\.data\.uid/);
assert.match(rules, /request\.resource\.data\.peerId == presenceId/);
assert.doesNotMatch(rules, /request\.auth\.token\.get\('name'/);
assert.doesNotMatch(rules, /request\.auth\.token\.get\('picture'/);
assert.match(rules, /directorOwnsRoom\(resource\.data\.roomCode\)/);
assert.match(rules, /allow list: if false;/);

assert.ok(!rules.includes("request.auth.token.get('name'"));
assert.ok(!rules.includes("request.auth.token.get('picture'"));