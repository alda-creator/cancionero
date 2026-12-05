# Reconciliación atómica de catálogo — producción (fase 3)

## Implementación
Se añadió `reconcileAcceptedSnapshot(guardResult)` al adaptador `production-offline-store.js`.

La función:
1. Exige un resultado aceptado por el guard de snapshots.
2. Valida IDs y prepara el conjunto remoto antes de abrir la transacción de escritura.
3. Lee la copia local y la cola autenticada dentro de una única transacción IndexedDB.
4. Superpone operaciones pendientes autenticadas:
   - `set`: conserva el cambio local pendiente sobre el snapshot.
   - `delete`: mantiene la canción fuera de la vista local mientras la eliminación espera sincronización.
5. Rechaza operaciones sin UID/operationId o con tipo desconocido.
6. Comprueba que ninguna canción local desaparezca sin estar explicada por una eliminación pendiente.
7. Sustituye el almacén de canciones dentro de la misma transacción; si ocurre un error, IndexedDB revierte la transacción completa.

La bandeja `legacyPending` no se consulta ni modifica. Las operaciones pendientes permanecen en su almacén y la función informa sus cantidades al terminar.

## Pruebas
Se añadieron pruebas para:
- snapshot aceptado con mezcla de canciones oficiales y comunitarias;
- superposición de una edición pendiente;
- aplicación local de una eliminación pendiente;
- conservación de las operaciones en cola;
- rechazo de snapshots no aceptados;
- aborto ante operación desconocida y conservación de la copia local.

GitHub Actions ejecutó satisfactoriamente las pruebas de IndexedDB y del guard de snapshots.

## Límites antes de integrar
- No se conecta aún con el listener Firestore ni con `index.html`.
- El guard debe recibir el conjunto explícito de IDs oficiales y comunitarios protegidos, no un mero número mínimo.
- La aplicación todavía debe definir y probar la política de sincronización por UID, conflictos entre cuentas y confirmación remota de operaciones.
- No se han desplegado cambios ni escrito datos en Firestore.
