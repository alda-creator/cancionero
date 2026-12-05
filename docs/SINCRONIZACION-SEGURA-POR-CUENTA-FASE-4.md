# Sincronización segura por cuenta — producción (fase 4)

## Cambios del adaptador
Se incorporó `acknowledgePending(firestoreId, operationId, operationAuthUid, getActiveAuthUid, serverConfirmed)`.

La operación solo se retira cuando se cumplen todas estas condiciones:
1. El llamador informa una confirmación explícita del servidor (`serverConfirmed === true`).
2. El UID que originó la operación coincide con la cuenta activa.
3. La cuenta activa se consulta nuevamente dentro del callback de la transacción IndexedDB, para detectar un cambio de sesión mientras se esperaba.
4. El registro pendiente conserva el mismo `firestoreId`, `operationId` y UID de origen.

`removePending` se mantiene como alias seguro y exige los mismos parámetros. Ya no existe una vía para vaciar la cola únicamente con ID y UID.

## Escenarios cubiertos por pruebas
- Dos cuentas Google mantienen operaciones pendientes independientes en el mismo dispositivo.
- La cuenta B no puede reemplazar una operación pendiente de A sobre el mismo documento.
- La cuenta B puede guardar y consultar su propia operación sobre otro documento.
- Una cuenta distinta no puede confirmar una operación ajena.
- Un cambio de cuenta antes o durante la transacción de confirmación aborta el reconocimiento local.
- Si no existe confirmación explícita del servidor, la operación sigue pendiente y conserva el mismo `operationId` para un reintento idempotente.
- Una confirmación válida solo retira la operación exacta; no afecta las operaciones de otras cuentas.

## Límite deliberado
Esta fase no ejecuta escrituras Firestore ni implementa todavía el trabajador de sincronización. El futuro trabajador deberá:
- consultar `getPendingForAccount(auth.currentUser.uid)`;
- comprobar nuevamente el UID antes de enviar cada operación;
- escribir usando el ID estable del documento y una operación idempotente;
- llamar a `acknowledgePending` únicamente después de que Firestore confirme la escritura y pasando una función que lea el UID actual en tiempo real;
- si se pierde la respuesta o no puede confirmar el commit, dejar la operación en cola.

La seguridad definitiva de permisos sigue correspondiendo a las reglas de Firestore; el UID local no sustituye la autorización del servidor.

## Estado de producción
El adaptador continúa aislado y no está integrado en `index.html`. No se modificó `main`, no se publicó la PWA y no se escribió en Firestore de producción.
