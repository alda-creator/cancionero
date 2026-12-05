# Auditoría de compatibilidad offline antes de la migración

**Fecha de revisión:** 5 de diciembre de 2026  
**Ámbito:** inspección estática de `main` de producción y de la rama de laboratorio `seguridad-firestore-catalogo-oficial`. No se ejecutó código en la PWA del usuario y no se modificó Firebase.

## 1. Respaldo verificado

Los dos archivos adjuntos por el usuario se validaron íntegramente con un analizador JSON y comprobaciones criptográficas:

| Archivo | Proyecto | Documentos | Bytes | SHA-256 del archivo |
|---|---|---:|---:|---|
| `respaldo-produccion-51-comunitarias.json` | `cancionero-iglesia-7560f` | 51 | 245,639 | `958975422332df190eab8f415aa8ec355d4bbea98eddca0c7187a28a73fbbf04` |
| `respaldo-laboratorio-686-oficiales.json` | `cancionero-pruebas` | 686 | 14,954,301 | `b8b2c91b255e916eaa837a9a14ddc6331682d0b859511f35348af566e8d3fe36` |

Comprobaciones:
- Envoltorios, versiones, projectId, kind y documentCount válidos.
- Producción: 51/51 IDs exactos de la lista protegida, sin duplicados ni metadata oficial inesperada.
- Laboratorio: 686/686 IDs únicos; conjunto exactamente igual al manifiesto.
- Metadata oficial de los 686 documentos coincide con slug y número.
- **686/686 hashes SHA-256 del contenido documental coinciden con el manifiesto.**
- Distribución: 321 Dulces Alabanzas + 365 Himnario ID7.

Los SHA-256 de archivo permiten identificar los respaldos exactos que se verificaron. No editar ni volver a guardar estos JSON después de descargarlos.

## 2. Almacenamiento que usa actualmente producción

La rama `main` de producción usa el esquema anterior:
- `localStorage['church_songs']`: copia local del catálogo.
- `localStorage['church_firestore_pending_sync_v1']`: cola de operaciones pendientes.
- `localStorage['church_song_set']`: IDs de Mi Set.
- `localStorage['church_notation']`: preferencia de notación.
- `localStorage['church_song_set_transpose_v1']`: tonos personalizados de Mi Set.
- `localStorage['church_song_set_sequences_v1']`: secuencias personalizadas de bloques de Mi Set.
- Firestore Persistence se habilita cuando el navegador lo admite.
- El Service Worker de producción usa `cancionero-cache-v11`.

La sincronización actual:
- Carga primero `church_songs`.
- Cuando llega un snapshot remoto, reconstruye `songs` a partir del snapshot y luego superpone operaciones pendientes de la cola.
- No conserva indiscriminadamente todos los registros locales ausentes del snapshot; Mi Set y la cola tienen tratamientos específicos, pero una copia local no incluida en ellos podría quedar fuera.
- La cola antigua no registra UID de Google ni un identificador único de operación.
- La cola puede ejecutar `set(..., {merge:true})` o `delete()`. No debe permitirse que esta cola antigua se envíe a ciegas después de activar reglas nuevas.

## 3. Almacenamiento del laboratorio: reutilizable, pero no copiable directamente

La rama de laboratorio utiliza:
- IndexedDB `cancionero_lab_offline`, stores `songs` y `pendingSync`.
- Claves heredadas de laboratorio `cancionero_lab_songs` y `cancionero_lab_firestore_pending_sync_v1`.
- Su propio espacio de nombres para Mi Set, tonos y secuencias.
- Un flujo de sesión Google verificada y operaciones pendientes vinculadas a `authUid` y `operationId`.
- No duplica el catálogo completo en la persistencia interna de Firestore.

El módulo de laboratorio migra sus propias claves heredadas a IndexedDB y solo las retira después de comprobar los conteos. **No reconoce las claves reales de producción (`church_*`) y no debe copiarse sin adaptación.**

El flujo de laboratorio deja pendientes las operaciones heredadas sin `authUid`; no las envía bajo la cuenta Google que casualmente esté abierta. Este comportamiento de protección debe conservarse.

## 4. Riesgos concretos que bloquean una migración directa

1. **Claves distintas:** copiar el código de laboratorio tal cual haría que la PWA de producción no leyera automáticamente `church_songs`, la cola ni las preferencias actuales.
2. **Cola sin identidad:** no se puede atribuir de forma segura una operación antigua a una cuenta Google. No asignarle automáticamente el UID de la primera persona que inicie sesión.
3. **Snapshot remoto:** el comportamiento actual puede reemplazar la lista local por lo que devuelve Firestore. La nueva lógica debe reconciliar local, remoto y operaciones pendientes sin perder registros por un snapshot vacío, parcial o temporalmente inaccesible.
4. **Reglas nuevas:** cuando producción exija Google verificado, operaciones antiguas no autenticadas pueden fallar. Deben conservarse, mostrarse y resolverse explícitamente; nunca descartarse por error de permisos.
5. **Mi Set:** conservar exactamente los IDs y preferencias actuales. Los 51 IDs comunitarios no se convierten en IDs oficiales por coincidencia de título.
6. **Cuota iOS:** al crecer el catálogo de 51 a 737 documentos, no depender de una única clave localStorage ni de duplicar todo el catálogo en dos almacenes sin medir cuota.
7. **Service Worker:** cambiar la caché del App Shell no debe confundirse con borrar datos. El SW actual elimina versiones anteriores de su caché de recursos, no las claves de localStorage. No usar borrado de datos para forzar actualización.

## 5. Diseño requerido para producción

Antes de editar el flujo productivo:
- Crear un adaptador de migración local que lea las claves `church_*` existentes y escriba en un almacén IndexedDB con namespace exclusivo de producción.
- No leer ni escribir las claves `cancionero_lab_*`.
- Migrar canciones y cola mediante transacciones locales; validar IDs, conteos y contenido serializado antes de marcar la migración como verificada.
- Mantener intactas las claves `church_*` originales durante la fase de transición y rollback. No eliminarlas automáticamente en la primera versión.
- Mantener intactas las claves de Mi Set, notación, tonos y secuencias; cualquier conversión de nombres de claves debe ser explícita, reversible y probada.
- Conservar operaciones antiguas sin UID en una bandeja de revisión no sincronizable. No atribuirlas a una cuenta por inferencia.
- Guardar cada cambio nuevo y su operación pendiente en una sola transacción IndexedDB, con `authUid` y `operationId`.
- No permitir que una operación pendiente de otra cuenta se envíe con la sesión actual.
- Reconciliar snapshots con el catálogo local y la cola, y solo reemplazar datos después de validar que la lectura remota está completa.
- En fallo de IndexedDB, cuota, red o autenticación, mantener disponible la última copia local y mostrar el estado real; nunca limpiar la copia anterior.
- La primera lectura del nuevo catálogo debe terminar y persistir antes de considerar el dispositivo listo para uso offline.

## 6. Matriz mínima de pruebas antes de publicar

| Escenario | Resultado obligatorio |
|---|---|
| Primera actualización con red y claves antiguas presentes | Copia local anterior intacta; catálogo disponible |
| Actualización sin red | La app abre desde la copia local; no exige Google para leer |
| 51 cantos comunitarios | Los 51 IDs y contenidos siguen visibles y sin cambios |
| 686 oficiales tras sincronización | 686 IDs presentes; total esperado 737 si no hay otros documentos |
| Mi Set con canciones comunitarias | IDs, orden, tonos y secuencias preservados |
| Operación antigua pendiente sin UID | Se conserva, no se envía automáticamente |
| Usuario Google verificado | Puede crear y editar canciones comunitarias según reglas |
| Usuario no verificado/anónimo | Puede leer, pero no escribir |
| Pérdida de red durante guardado | Cambio local y operación pendiente quedan persistidos |
| Cambio de cuenta con cola pendiente | No se atribuye ni se envía operación de otra identidad |
| Snapshot vacío/parcial/error | No reemplaza ni borra la última copia local |
| Actualización del Service Worker | Solo actualiza recursos; no elimina datos locales |

Las pruebas deben cubrir Safari y la PWA instalada en iPhone. No asumir que el almacenamiento de ambas superficies es idéntico: comprobarlo en el dispositivo real antes de decidir dónde ejecutar la migración local.

## 7. Decisión de ingeniería

**No portar el almacenamiento del laboratorio directamente.** Adaptar la arquitectura de IndexedDB al namespace y a las claves de producción, con migración local reversible, protección de la cola heredada y pruebas de reconciliación. No desplegar reglas nuevas antes de que el cliente de producción pueda autenticarse y manejar las operaciones pendientes antiguas.

Esta auditoría es una revisión estática de código y respaldos. No demuestra todavía el estado real del almacenamiento local del iPhone del usuario; ese estado debe inspeccionarse desde la propia PWA instalada antes de cualquier transición.

## 8. Estado

- Respaldo producción y laboratorio: verificados.
- Manifiesto: 686/686 validado.
- Colisiones de ID en la auditoría anterior: 0.
- Código productivo: sin cambios.
- Firestore producción: sin escrituras.
- PR #150: sigue separado, abierto y sin fusionar.
- Reglas producción: no publicadas.
- Migración de datos: no ejecutada.
