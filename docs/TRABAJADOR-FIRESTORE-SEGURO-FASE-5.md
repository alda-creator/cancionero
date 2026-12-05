# Trabajador Firestore seguro — producción (fase 5)

## Alcance
Se añadió `js/production-firestore-sync.js` como módulo aislado. No se carga desde `index.html` y no inicializa Firebase por sí mismo. Recibe dependencias explícitas: instancia Auth compat, colección `songs`, adaptador IndexedDB y estado de conectividad.

## Reglas de ejecución
- Solo procesa `getPendingForAccount(uid)` de la cuenta activa.
- Exige usuario con UID, `emailVerified === true` y proveedor `google.com`.
- Recomprueba el UID antes de cada escritura.
- Usa el ID estable `firestoreId` y `set(data, { merge: true })` para que el reintento de una edición no cree documentos duplicados.
- Solo retira el pendiente después de que el Promise de Firestore termina correctamente y el adaptador confirma que coinciden UID y `operationId`.
- Si cambia la cuenta después del commit, el pendiente no se retira; la cuenta propietaria podrá repetir la misma operación.
- Si falla la escritura, el proceso se detiene y conserva la cola.
- Las operaciones de borrado están cerradas por defecto. Requieren un callback explícito para intentar el borrado y, en cualquier caso, las reglas Firestore del servidor deben autorizarlo. El callback cliente nunca sustituye las reglas.
- La cola legacy no se consulta ni se envía.

## Pruebas añadidas
`tests/production-firestore-sync.test.js` cubre:
- modo sin conexión;
- ausencia de sesión, sesión anónima y Google no verificado;
- edición remota confirmada y retirada del pendiente correcto;
- aislamiento de la cola de otra cuenta;
- fallo de red y conservación del pendiente;
- cambio de cuenta después del commit y conservación para reintento;
- borrado bloqueado por defecto y borrado sujeto a autorización explícita;
- operación desconocida conservada sin enviarse.

## Bloqueo detectado antes de integrar
La versión actual de `index.html` en `main` (y la copia idéntica en esta rama de preparación) inicializa Firestore, pero para producción asigna `firebaseAuthenticated = true` sin inicializar `firebaseAuth`; el inicio de sesión Firebase se reserva actualmente al entorno de laboratorio. Por tanto, no sería correcto conectar todavía este trabajador a la aplicación: antes se requiere una fase separada para integrar inicio de sesión Google real, verificar `emailVerified`, gestionar cambios/cierre de sesión y definir el acceso de administrador de forma coherente con las reglas del servidor.

La revisión de este archivo confirma además que el cliente anterior usa la colección `songs`, con `set(data, { merge: true })` y `delete()`. La nueva cola autenticada no hereda operaciones de `church_firestore_pending_sync_v1`.

## Estado de producción
Módulo y pruebas aislados en `preparacion-migracion-oficial`. No se modificó `index.html`, no se integró el trabajador, no se desplegaron reglas, no se publicó la PWA y no se escribieron documentos en Firestore.
