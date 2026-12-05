# Protección de snapshots Firestore: fase 2

**Rama:** `preparacion-migracion-oficial`  
**Estado:** guard aislado con pruebas automatizadas; aún no conectado al listener de la PWA.

## Riesgo detectado en el listener actual

El listener de producción reconstruye `songs` desde cada snapshot y después escribe el resultado en `church_songs`. No comprueba `snapshot.metadata.fromCache`, no exige un mínimo de documentos y no comprueba que sigan presentes los IDs de la copia local antes de reemplazarla. Por eso, un snapshot de caché, vacío o incompleto podría convertirse en la nueva copia local.

## Guard añadido

- `js/production-snapshot-guard.js` evalúa el snapshot sin mutar el catálogo local.
- Rechaza snapshots sin metadatos server-confirmed (`fromCache !== false`), con escrituras locales pendientes, vacíos o inferiores al mínimo esperado.
- El mínimo predeterminado es 737 documentos: 686 oficiales y 51 comunitarios protegidos, conforme a la auditoría previa a la migración.
- Valida IDs, documentos, datos y duplicados.
- Rechaza el reemplazo si una canción local no aparece en el servidor ni está explicada por una operación pendiente.
- Si rechaza el snapshot, devuelve la copia local intacta.
- Si acepta, devuelve una lista remota normalizada; el llamador todavía debe superponer las operaciones pendientes antes de persistir.

## Pruebas

`tests/production-snapshot-guard.test.js` cubre caché, escrituras pendientes, vacío, truncamiento, 686 frente a 737, catálogo completo, ausencia de IDs locales, operaciones pendientes, duplicados, datos inválidos y errores de lectura. Tanto esta suite como la de IndexedDB pasan en [GitHub Actions, ejecución 47497325151](https://github.com/alda-creator/cancionero/actions/runs/47497325151).

## Límites

Este guard todavía no está cargado desde `index.html`. No cambia Firestore, la cola antigua, las reglas ni la persistencia. Tampoco demuestra que el servidor tenga realmente 737 documentos; ese mínimo se basa en el alcance de migración auditado y solo debe activarse después de que el catálogo de destino haya sido migrado y verificado.

Antes de integrarlo habrá que resolver explícitamente qué hacer con las dos asignaciones manuales fuera del alcance oficial si aparecen en el almacenamiento local, y cómo manejar eliminaciones administrativas legítimas sin perder la última copia local.
