# Protección de snapshots Firestore — producción (fase 2)

## Qué se protege
El catálogo local solo podrá considerarse reemplazable cuando el snapshot:
- provenga del servidor (`metadata.fromCache === false`);
- no tenga escrituras pendientes (`metadata.hasPendingWrites === false`, sin aceptar metadatos ausentes);
- incluya todos los IDs del conjunto base esperado;
- no contenga IDs duplicados, documentos ilegibles ni datos inválidos.

## IDs esperados
El llamador debe entregar explícitamente `expectedIds`, construido a partir de los 686 IDs del manifiesto oficial y los 51 IDs comunitarios protegidos de producción. El validador no acepta un conjunto ausente o duplicado. Así, tener 737 documentos no basta si uno de los IDs protegidos/oficiales falta y otro documento ajeno ocupa su lugar.

Los documentos adicionales se permiten: pueden existir canciones comunitarias legítimas añadidas después de la auditoría. El número 737 no se fija como máximo ni se usa como único criterio.

## Cola pendiente y copia local
Una diferencia de la copia local solo puede explicarse mediante una operación con `authUid` y `operationId`. Las operaciones heredadas sin identidad autenticada no deben pasarse al validador ni sincronizarse. El guard devuelve la copia local sin cambios ante cualquier rechazo.

## Límites
Este módulo es un guard, no un listener Firestore ni una escritura IndexedDB. No reemplaza canciones ni se integra todavía con la aplicación. El siguiente paso será implementar la aplicación atómica del snapshot aceptado, superponiendo las operaciones autenticadas pendientes y conservando la cola legacy aislada.

## Pruebas
`tests/production-snapshot-guard.test.js` comprueba caché, metadatos ausentes, escrituras pendientes, conteo corto, falta de IDs protegidos/oficiales, IDs duplicados, documentos inválidos, errores de lectura y operaciones sin UID/operationId.
