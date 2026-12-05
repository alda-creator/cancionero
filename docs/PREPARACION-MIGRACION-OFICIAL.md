# Preparación de migración oficial — Cancionero

**Estado:** preparación solamente. No ejecutar escrituras en Firebase, no fusionar PR ni desplegar reglas de producción sin aprobación expresa.

## 1. Entornos y ramas confirmados

| Elemento | Valor |
|---|---|
| Producción GitHub | `alda-creator/cancionero` |
| Rama de preparación de producción | `preparacion-migracion-oficial` |
| Base actual de preparación | `main`, release v1.3.34 |
| Firebase producción | `cancionero-iglesia-7560f` |
| Laboratorio GitHub | `alda-creator/cancionero-pruebas` |
| Rama de laboratorio | `seguridad-firestore-catalogo-oficial` |
| Firebase laboratorio | `cancionero-pruebas` |
| PR de laboratorio | #150, abierto, draft, sin fusionar |

El manifiesto de origen se copia aquí como `data/manifiesto-migracion-oficial-686.json`. Su origen es el manifiesto validado del laboratorio; no contiene letras ni acordes, solo ID, slug, número, título y SHA-256.

## 2. Alcance inmutable

El único lote oficial autorizado para preparar es:

- Dulces Alabanzas (2025): 321 documentos, slug `1745249736-dulces-alabanzas-2025`.
- Himnario ID7: 365 documentos, slug `himnario-id7`.
- Total: **686 documentos**.

No incluir borradores, registros de prueba, comunitarios, asignaciones manuales ni documentos adicionales del laboratorio.

Los **51 documentos comunitarios actuales de producción** son un conjunto independiente y protegido. Deben conservar exactamente sus IDs, datos, contenido y metadatos. No se eliminan, reemplazan, reclasifican ni fusionan con los catálogos oficiales, aunque algunos títulos coincidan.

Las coincidencias de título son advertencias editoriales, nunca criterio de sobrescritura. Los 39 títulos coincidentes y los 12 sin coincidencia no cambian el alcance ni la identidad documental.

## 3. Evidencia de auditorías

Auditoría de producción y auditoría detallada:
- Firestore producción leído desde servidor: 51 documentos.
- Los 51 IDs protegidos estaban presentes.
- Ninguno tenía `isOfficial=true`, `officialCatalog` ni `source`.
- No se leyeron letras ni acordes en esas auditorías.

Auditoría de conflictos:
- Manifiesto válido: 686 entradas, 321 + 365.
- 51/51 documentos protegidos encontrados.
- 0 colisiones entre IDs del manifiesto y los documentos existentes en producción.
- 39 coincidencias exactas de título normalizado y 12 sin coincidencia exacta.
- La simulación de 686 IDs nuevos no ejecutó escrituras.

Estas comprobaciones son una fotografía del momento de la auditoría. El exportador de respaldo debe repetir las validaciones inmediatamente antes de generar los archivos.

## 4. Respaldo previo — exportación verificable

Se preparó en el repositorio de laboratorio la página:

`https://alda-creator.github.io/cancionero-pruebas/respaldo-pre-migracion.html`

La herramienta está diseñada para:
1. Conectar explícitamente a los dos projectId esperados.
2. Leer ambas colecciones `songs` con `source: 'server'`.
3. Verificar en producción que existan exactamente los 51 IDs protegidos, sin faltantes, extras ni metadatos oficiales inesperados.
4. Verificar en laboratorio los 686 IDs, slug, número y SHA-256 del contenido completo contra el manifiesto.
5. Generar dos archivos JSON independientes:
   - `respaldo-produccion-51-comunitarias.json`
   - `respaldo-laboratorio-686-oficiales.json`
6. Mostrar tamaño y SHA-256 de cada archivo para poder verificar su integridad.

Los respaldos contienen documentos completos (incluidas letras, acordes y metadatos) y deben guardarse en una ubicación privada y segura. La herramienta no escribe en Firebase. Si cualquier comprobación falla, detiene la generación y no ofrece descargas.

No considerar el respaldo completado hasta que el usuario haya descargado y guardado ambos archivos. Conservar los archivos originales sin editarlos.

## 5. Diferencia de almacenamiento local y condición offline

La aplicación de producción en la base actual usa el esquema anterior:
- Canciones locales: `localStorage['church_songs']`.
- Cola pendiente: `localStorage['church_firestore_pending_sync_v1']`.
- Persistencia Firestore habilitada cuando el navegador la admite.
- Service Worker producción: `cancionero-cache-v11`; durante activación limpia cachés anteriores con prefijo `cancionero-cache-`.

El laboratorio usa almacenamiento distinto:
- IndexedDB `cancionero_lab_offline`, con stores `songs` y `pendingSync`.
- Claves heredadas de laboratorio con prefijo `cancionero_lab_`.
- Service Worker con caché de laboratorio `cancionero-lab-cache-v90`.

**No copiar la base IndexedDB del laboratorio ni sus claves locales a producción.** Tampoco borrar `church_songs`, la cola pendiente, preferencias de usuario, Mi Set, caché o almacenamiento del navegador como parte de la migración.

Antes de desplegar código nuevo en producción habrá que:
- Diseñar una transición explícita desde las claves locales actuales.
- Detectar y preservar toda operación pendiente de sincronización.
- No permitir que un snapshot remoto vacío o incompleto reemplace datos locales.
- Mantener Mi Set y preferencias intactos.
- Mantener una ruta de recuperación si la migración local falla.
- Probar iPhone Safari, PWA instalada y modo avión antes de promover.
- Cambiar el nombre de caché del Service Worker solo junto con una estrategia verificada; no borrar cachés o datos locales para forzar actualización.

## 6. Diseño de escritura futura (aún no implementado)

La ejecución futura deberá ser idempotente y de solo creación:
- Revalidar el manifiesto y los respaldos inmediatamente antes de escribir.
- Volver a leer producción desde servidor.
- Comprobar de nuevo los 51 IDs protegidos y que los 686 IDs destino estén ausentes.
- Para cada documento, crear únicamente si el ID todavía no existe. Usar una precondición transaccional de inexistencia; nunca usar un `set(..., {merge:true})` ciego sobre un ID potencialmente existente.
- Si un ID aparece, detener esa entrada y reportar conflicto; no sobrescribir ni cambiar IDs.
- Escribir exactamente los datos fuente del documento oficial, conservando ID y metadatos oficiales.
- No migrar otros documentos ni hacer limpieza.
- Ejecutar en lotes controlados, registrar el resultado individual de cada ID y permitir reanudación sin sobrescritura.
- Tras la ejecución, releer desde servidor y verificar 686/686 IDs, metadatos y hashes SHA-256; volver a comprobar que los 51 comunitarios siguen idénticos al respaldo.

La ejecución requiere una aprobación expresa posterior. La aprobación para preparar respaldos o auditorías no equivale a autorizar escrituras.

## 7. Puertas de autorización

| Puerta | Condición | Estado |
|---|---|---|
| A | Auditoría de conflicto 686 vs producción | Aprobada: 0 colisiones |
| B | Exportar y guardar ambos respaldos verificados | Pendiente de ejecución por el usuario |
| C | Revisar el diseño de compatibilidad offline de producción | Pendiente |
| D | Pruebas automatizadas y manuales en iPhone/Safari/avión | Pendiente |
| E | Autorizar por separado despliegue de código/reglas | No autorizado |
| F | Autorizar por separado escritura de los 686 documentos | No autorizado |
| G | Auditoría posterior de integridad | Pendiente |

## 8. Reglas de seguridad permanentes

- No fusionar el PR #150 automáticamente.
- No publicar reglas Firestore en producción durante esta preparación.
- No usar Firebase Blaze ni servicios que lo requieran; mantener Spark.
- No modificar ni eliminar los 51 documentos comunitarios.
- No cambiar la clasificación oficial por coincidencia de título.
- No ejecutar migración ni escrituras sin autorización expresa.
- Ante cualquier diferencia, detenerse y presentar el conflicto; nunca improvisar una reparación destructiva.

**Resultado esperado de esta fase:** dos respaldos descargados e íntegros, plan revisado y ruta de migración probada sin afectar la PWA instalada ni los datos locales.
