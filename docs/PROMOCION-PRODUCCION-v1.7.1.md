# Promoción selectiva a producción v1.7.1

## Objetivo
Promover desde el laboratorio las mejoras de experiencia que ya fueron integradas y validadas, manteniendo la configuración productiva y sin trasladar herramientas internas ni cambios pendientes.

## Incluido
- PR #279–#282: tipografía de alta legibilidad y mejor aprovechamiento de pantalla en Consultar letras / En Vivo.
- PR #283: abrir directamente la lectura en vivo y regresar al catálogo.
- PR #284: mostrar número oficial y título al abrir cantos en Director, Músico y Consultar letras.
- PR #285: tipografía monoespaciada de 18–22 px en Músico, conservando el renderer y los offsets de acordes.
- PR #286: invitación opcional a iniciar sesión con Google u omitirla durante la primera configuración, sin repetirla en instalaciones existentes.
- Icono PWA: usar el PNG original de la iglesia como único icono declarado en el manifiesto. El SVG interno se conserva como recurso, pero no se ofrece como icono de instalación Android.
- Versión visible: v1.7.1 · Producción. Caché PWA: cancionero-cache-v21.

## Adaptaciones de producción
- Se aplicaron los cambios sobre el index.html productivo v1.7.0, no se sustituyó el archivo completo del laboratorio.
- Se conserva el proyecto Firebase `cancionero-iglesia-7560f`, sus credenciales productivas y sus rutas.
- Se conservan las claves productivas `church_*` para experiencia, Mi Set y sincronización.
- Se conserva el flujo de autenticación actual y la vinculación de sesiones; el paso Google nuevo es opcional.
- Se conserva el formato y las claves de respaldo productivos.

## Excluido expresamente
- Lector independiente para iPad y seguimiento remoto `ipadReaderSelections` (la validación de conexión remota sigue pendiente).
- Reglas Firestore del laboratorio; no se cambian ni publican reglas en esta promoción.
- Importador Himnoteca, proxy Worker, herramientas de auditoría, simulación o migración y manifiestos exclusivos del laboratorio.
- Cambios a documentos, catálogo, usuarios o datos de Firestore.
- Cambios a `js/offline-song-store.js` y `js/backup-manager.js`; se mantienen las versiones estables actuales de producción.

## Verificaciones automatizadas
- Se incorpora prueba de contrato para perfiles Lectura/Músico, lectura directa, numeración oficial, tipografía de Músico y bienvenida Google de primer inicio.
- Se incorpora prueba del icono oficial de instalación PWA.
- El workflow productivo ejecuta ambas pruebas junto con la suite existente.

## Base y publicación
- Base: `main` en `alda-creator/cancionero`, producción v1.7.0.
- Rama: `release/v1.7.1-promocion-mejoras-lectura-onboarding`.
- La promoción no modifica Firebase ni publica datos. La integración en `main` y GitHub Pages se harán después de que CI esté verde.
