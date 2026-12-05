# Adaptador offline de producción: primera fase

**Rama:** `preparacion-migracion-oficial`  
**Estado:** prototipo aislado; todavía no está conectado a la PWA.

## Qué se añadió

- `js/production-offline-store.js`: adaptador IndexedDB con namespace exclusivo `cancionero_prod_offline`.
- Stores: `songs`, `pendingSync`, `legacyPending` y `meta`.
- Lectura de las claves reales de producción `church_songs` y `church_firestore_pending_sync_v1`.
- Importación local idempotente por claves estables, con validación de IDs y verificación de conteos.
- Las claves `church_*` nunca se eliminan ni se modifican.
- La cola heredada se conserva íntegra en `legacyPending`, marcada como revisión manual. No se copia a `pendingSync` y el adaptador no ofrece una función para sincronizarla.
- La cola nueva requiere `authUid` y `operationId`; el guardado local de canción y operación usa una sola transacción IndexedDB.
- La consulta de cola nueva filtra por UID; la retirada exige UID y el mismo `operationId`.

## Límites deliberados de esta fase

- El archivo aún no se carga desde `index.html`.
- No cambia el listener de Firestore ni la reconciliación de snapshots.
- No modifica autenticación, reglas, Service Worker, Mi Set ni preferencias.
- No se ejecuta ninguna lectura o escritura de Firebase.
- No se ha probado todavía en Safari ni en la PWA instalada.

## Verificaciones disponibles

`tests/production-offline-store.test.js` comprueba sintaxis de diseño y barreras estáticas de seguridad. Antes de integrar este adaptador habrá que añadir pruebas de comportamiento real con IndexedDB (migración, reintento, cuota/abortos, cambio de cuenta y preservación de snapshot), y luego probarlo en Safari y en la PWA instalada.

## Condición para la siguiente fase

No conectar la migración automática al arranque. Primero se debe construir y ejecutar un banco de pruebas de IndexedDB aislado; después se integrará en el flujo de carga local manteniendo las claves originales y sin cambiar la sincronización de Firestore en la misma entrega.
