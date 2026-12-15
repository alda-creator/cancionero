# Promoción selectiva del laboratorio a producción

## Objetivo
Preparar una versión de producción con las mejoras estables del laboratorio hasta el commit `3cac682e7e25` (v1.6.69), anterior a la incorporación del lector clásico para iPad.

## Base y corte
- Repositorio de producción: `alda-creator/cancionero`
- Rama base: `main`
- Rama de preparación: `release/v1.7.0-promocion-laboratorio`
- Repositorio de laboratorio: `alda-creator/cancionero-pruebas`
- Rama de laboratorio: `seguridad-firestore-catalogo-oficial`
- Commit de corte: `3cac682e7e25` — documentación de publicación v1.6.69.
- El lector clásico iPad se incorporó después, en el commit `144606743976`; por tanto queda fuera de este corte.

## Incluido en el alcance
- Rediseño de inicio, navegación y tarjetas de participación.
- Mejoras de Catálogo, buscador, Mi Set y herramientas del Director.
- Diccionario visual de acordes, diagramas, inversiones y navegación.
- Identidad, cuenta, estado de conexión y experiencia de bienvenida.
- Mejoras de editor y visor de canciones ya validadas.
- Página pública e instalación PWA, iconografía y metadatos, tras adaptar rutas y caché.
- Mejoras de respaldo/restauración y pruebas relacionadas, conservando compatibilidad con datos de producción.
- Mejoras de almacenamiento offline únicamente después de integrar sobre la versión productiva y preservar sus claves, esquema y migraciones.

## Excluido expresamente
- Lector clásico independiente de iPad y sus archivos `lector-ipad.*`.
- Seguimiento remoto del iPad, colección `ipadReaderSelections` y reglas nuevas de Firestore.
- Importador Himnoteca, proxy Worker, herramientas de auditoría/importación y manifiestos exclusivos del laboratorio.
- Herramientas de migración, simulación o respaldo de migración ejecutables desde la aplicación.
- Cualquier configuración, clave, dominio, caché o identificador del proyecto Firebase de pruebas.

## Protecciones obligatorias
- Firebase de producción debe seguir siendo `cancionero-iglesia-7560f`.
- Conservar reglas Firestore actuales de producción; no publicar reglas del laboratorio.
- Conservar las claves de almacenamiento productivas `church_*` y la caché productiva `cancionero-cache-*`.
- No ejecutar importaciones ni migraciones de catálogo: los 686 cantos oficiales ya están migrados en producción y los 51 documentos comunitarios deben permanecer protegidos.
- La promoción selectiva fue integrada a `main` mediante el PR #24. No se modificaron reglas ni datos de Firebase productivo.

## Estado de promoción
- PR #24 integrado en `main`.
- Commit de merge: `ac0f76e87322b68d22665aa68e1d1d54818f874b`.
- Versión de la aplicación: `v1.7.0 · Producción`.
- CI del PR aprobado antes del merge; CI de `main` posterior al merge y publicación de Pages sujetos a verificación.
- Lector clásico iPad y seguimiento remoto permanecen en una etapa independiente.
