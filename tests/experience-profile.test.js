const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

for (const required of [
  'id="experience-onboarding"',
  'id="experience-onboarding-title"',
  'data-experience="reader"',
  'data-experience="musician"',
  "selectExperienceProfile('reader')",
  "selectExperienceProfile('musician')",
  "const EXPERIENCE_PROFILE_KEY = 'church_experience_profile'",
  'function applyExperienceProfile(profile)',
  'function initializeExperienceProfile()',
  'function openExperienceProfilePicker()',
  'onclick="openExperienceProfilePicker()"',
  'Cambiar experiencia',
  'body.experience-reader #song-content .chord-line',
  'body.experience-reader #live-body .chord-line',
  'body.experience-reader #song-content .structured-chord',
  'body.experience-reader #live-body .structured-chord',
  'id="live-song-heading"',
  'id="live-song-title"',
  'body.experience-reader #song-viewer { display:none !important; }',
  'body.experience-reader #song-content .structured-word-unit',
  'body.experience-reader #live-body .structured-word-unit',
  'body.experience-reader #song-content .structured-lyric.structured-instrumental-track',
  'body.experience-reader #live-body .structured-lyric.structured-instrumental-track { display:none !important; }',
  'class="experience-brand-symbol"',
  'place-items:center; overflow-x:hidden; overflow-y:auto;',
  'body:not(.light-mode) #experience-onboarding',
  'backdrop-filter:blur(18px)',
  '@media(prefers-reduced-motion:reduce)',
  '#experience-onboarding.is-leaving',
  '.experience-option.is-selected',
  "window.matchMedia('(prefers-reduced-motion: reduce)').matches",
  'window.requestAnimationFrame(() => onboarding.classList.add(\'is-leaving\'))',
  'window.setTimeout(finishSelection, 390)',
  'UNA EXPERIENCIA A TU MANERA',
  'experience-option[aria-pressed="true"]',
  'body.experience-reader #open-chord-library-button',
  'Mi Set y Director estarán disponibles en ambas.'
]) {
  assert.ok(html.includes(required), 'Falta el contrato de experiencia: ' + required);
}
assert.ok(html.includes("'church_song_set'"));
assert.ok(html.includes("'church_notation'"));
assert.ok(html.includes("localStorage.setItem(EXPERIENCE_PROFILE_KEY, 'musician')"));
assert.ok(html.includes('id="app-version-label" class="app-version">v1.7.1 · Producción</div>'));
assert.match(sw, /const CACHE_NAME = ['"]cancionero-cache-v21['"]/);
assert.ok(!html.includes('data-sync-role="reader"'), 'Lectura no debe convertirse en un rol de sincronización.');
assert.ok(!html.includes('body.experience-reader .role-card[data-sync-role="musician"]'), 'El perfil Lectura no debe ocultar el rol de sala Músico.');
assert.ok(html.includes("summary.textContent = normalized === 'reader'"), 'El resumen de Ajustes debe reflejar el perfil elegido.');
assert.ok(!html.includes('data-sync-role="experience-musician"'), 'El perfil Músico no debe duplicar el rol Músico de sala.');


for (const selector of [
  'body.experience-reader #song-content .structured-chord',
  'body.experience-reader #live-body .structured-chord',
  'body.experience-reader #song-content .structured-word-unit',
  'body.experience-reader #live-body .structured-word-unit',
  'body.experience-reader #song-content .structured-line-pair',
  'body.experience-reader #live-body .structured-line-pair',
  'body.experience-reader #song-content .text-line',
  'body.experience-reader #live-body .text-line'
]) {
  assert.ok(html.includes(selector), 'Falta el estilo aislado de Lectura: ' + selector);
}
assert.ok(html.includes('font-size:clamp(22px,5.8vw,32px)'), 'La lectura debe usar tipografía de alta legibilidad y tamaño adaptable.');
assert.ok(html.includes('line-height:1.42'), 'La lectura debe mantener un interlineado cómodo y aprovechar la pantalla.');
assert.ok(html.includes('padding:clamp(8px,1.8vw,12px)'), 'Los bloques de En Vivo deben aprovechar mejor el espacio disponible.');
assert.ok(html.includes('font-size:12px;'), 'Las etiquetas de sección en Lectura deben tener tamaño suficiente para distinguirse.');
assert.ok(/if \(document\.body\.classList\.contains\('experience-reader'\) && currentRole !== 'musician'\) \{\s*openLiveView\(\);/.test(html), 'Consultar letras debe abrir En Vivo directamente al seleccionar una canción.');
assert.ok(/if \(document\.body\.classList\.contains\('experience-reader'\) && currentRole !== 'musician'\) \{\s*showList\(\);/.test(html), 'Salir de la lectura debe regresar al catálogo, no al visor intermedio.');
assert.ok(html.includes("liveTitle.textContent = getSongDisplayTitle(currentSong);"), 'En Vivo debe mostrar el título y número oficial del canto en la experiencia de Lectura.');
assert.ok(html.includes("document.getElementById('song-title').innerText = getSongDisplayTitle(currentSong);"), 'El encabezado principal debe mostrar el número oficial en Director y Músico.');
assert.ok(html.includes('function getSongDisplayTitle(song)'), 'Debe existir un único formateador del título para todas las experiencias.');
assert.ok(html.includes("metadata.kind === 'himnario' ? 'Himno' : 'Estribillo'"), 'El encabezado debe distinguir himnos y estribillos.');
assert.ok(html.includes("String(metadata.number).padStart(3, '0')"), 'El número oficial debe conservar el formato de tres dígitos.');
assert.ok(html.includes("if (!metadata || !Number.isFinite(Number(metadata.number))) return title;"), 'Los cantos sin número oficial deben conservar su título original.');
assert.ok(html.includes("exitBtn.textContent = readerMode ? '← Catálogo' : '← Salir de En Vivo';"), 'El control de salida debe indicar el destino correcto según la experiencia.');
assert.ok(html.includes('margin:0 0 .42em'), 'Los renglones de Lectura deben evitar separación vertical excesiva.');
const rendererStart = html.indexOf('function appendWrappedStructuredRow');
const rendererEnd = html.indexOf('function ', rendererStart + 10);
const structuredRenderer = html.slice(rendererStart, rendererEnd);
assert.ok(structuredRenderer.includes('window.ChordModel.layoutChordRow(lyric, chords, symbolFor)'), 'Debe conservarse el cálculo original de posiciones musicales.');
assert.ok(structuredRenderer.includes("chord.style.left = localOffset + 'ch'"), 'Debe conservarse el anclaje original de acordes.');


/* La mejora tipográfica de Músico debe mantener letra y acordes en el mismo
   sistema monoespaciado y no modificar el cálculo horizontal del renderer. */
for (const selector of [
  'body.experience-musician #song-content .line-pair',
  'body.experience-musician #live-body .line-pair',
  'body.experience-musician #song-content .structured-line-pair',
  'body.experience-musician #live-body .structured-line-pair',
  'body.experience-musician #song-content .structured-lyric',
  'body.experience-musician #live-body .structured-lyric',
  'body.experience-musician #song-content .structured-chord',
  'body.experience-musician #live-body .structured-chord'
]) {
  assert.ok(html.includes(selector), 'Falta el estilo tipográfico aislado de Músico: ' + selector);
}
assert.ok(html.includes('font-size:clamp(18px,4.6vw,22px)'), 'Músico debe usar tamaño de letra adaptable y mayor.');
assert.ok(html.includes('font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;'), 'Músico debe conservar una fuente monoespaciada.');
assert.match(html, /font-family:inherit;\s*font-size:inherit;/, 'Los acordes y la letra deben compartir las métricas tipográficas.');
assert.ok(html.includes('body.experience-reader #song-content .line-pair'), 'La experiencia Lectura debe conservar sus estilos independientes.');
assert.ok(structuredRenderer.includes('window.ChordModel.layoutChordRow(lyric, chords, symbolFor)'), 'La mejora de Músico no debe reemplazar el cálculo de acordes.');
assert.ok(structuredRenderer.includes("chord.style.left = localOffset + 'ch'"), 'La mejora de Músico no debe alterar los offsets horizontales.');

for (const required of ["id=\"account-onboarding\"","id=\"account-onboarding-title\"","id=\"first-run-google-button\"","id=\"first-run-google-label\"","id=\"first-run-skip-button\"","completeFirstRunGoogleSignIn()","skipFirstRunAccountSetup()","const FIRST_RUN_ACCOUNT_KEY = 'church_first_run_account_choice'","function showFirstRunAccountOnboarding()","function skipFirstRunAccountSetup()","function completeFirstRunGoogleSignIn()","localStorage.setItem(FIRST_RUN_ACCOUNT_KEY, 'skipped')","localStorage.setItem(FIRST_RUN_ACCOUNT_KEY, 'google')","localStorage.setItem(FIRST_RUN_ACCOUNT_KEY, 'legacy-existing-user')","showFirstRunAccountOnboarding();","Continuar con Google","Omitir por ahora y continuar como invitado","Esta invitación aparecerá una sola vez.","v1.7.1 · Producción"]) {
  assert.ok(html.includes(required), 'Falta el flujo de primera cuenta: ' + required);
}
assert.ok(/if \(saved === 'reader' \|\| saved === 'musician'\) \{\s*applyExperienceProfile\(saved\);\s*return;/.test(html),
  'Las instalaciones que ya guardaron su experiencia no deben recibir otra invitación.');
assert.ok(/if \(hasLegacyPreferences\) \{[\s\S]*?FIRST_RUN_ACCOUNT_KEY, 'legacy-existing-user'[\s\S]*?return;/.test(html),
  'Las instalaciones existentes deben quedar excluidas del onboarding nuevo.');
assert.ok(/function openExperienceProfilePicker\(\) \{[\s\S]*?onboarding\.hidden = false;[\s\S]*?\n  \}/.test(html),
  'Cambiar experiencia desde Ajustes debe seguir abriendo únicamente el selector de experiencia.');
assert.match(sw, /const CACHE_NAME = ['"]cancionero-cache-v21['"]/);

assert.ok(html.includes("const SET_SEQUENCE_STORAGE_KEY = 'church_song_set_sequences_v1'"), 'Debe conservarse la clave de secuencias de Mi Set.');
assert.ok(html.includes("const SET_TONE_STORAGE_KEY = 'church_song_set_transpose_v1'"), 'Debe conservarse la clave de tonos de Mi Set.');
assert.ok(html.includes("'church_firestore_pending_sync_v1'"), 'Debe detectar la cola heredada de sincronización.');
assert.ok(!html.includes('localStorage.length > 0'), 'Firebase Auth anónimo no debe confundirse con preferencias de una instalación anterior.');

console.log('Experience onboarding and profile contract tests passed.');
