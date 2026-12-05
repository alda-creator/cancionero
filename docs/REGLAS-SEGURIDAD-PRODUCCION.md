# Reglas de seguridad Firestore para producción

## Estado
Preparadas únicamente en la rama `preparacion-migracion-oficial`.
No se han publicado en Firebase Console ni desplegado mediante CLI.
El proyecto de producción sigue siendo `cancionero-iglesia-7560f`.

## Origen y equivalencia
Las reglas preparadas reproducen literalmente la política que el usuario proporcionó como reglas actuales de `cancionero-pruebas`.

Administrador conservado:
- `aldairmireles11@gmail.com`

## Matriz de permisos

| Operación | Público sin sesión | Google verificado | Administrador |
|---|---:|---:|---:|
| Leer `songs` | Sí | Sí | Sí |
| Crear canción comunitaria | No | Sí | Sí |
| Editar canción comunitaria | No | Sí | Sí |
| Crear/editar canción oficial | No | No | Sí |
| Eliminar canción | No | No | Sí |

La comprobación de canción comunitaria rechaza documentos con `isOfficial == true` o con el campo `officialCatalog`.
Los usuarios no administradores tampoco pueden crear ni actualizar IDs con prefijo `official_`.
Las demás colecciones quedan denegadas.

## Alcance y límites
- Estas reglas no migran ni modifican documentos.
- No cambian el adaptador offline, IndexedDB, localStorage ni el Service Worker.
- La protección de las 51 canciones comunitarias durante la migración debe mantenerse también en el procedimiento de importación: no sobrescribirlas ni eliminarlas.
- Las reglas permiten que cualquier Google verificado edite canciones comunitarias, conforme a la política solicitada.
- El administrador puede editar y eliminar canciones oficiales y comunitarias.
- La identificación de oficialidad depende de los campos `isOfficial` y `officialCatalog`, además del prefijo `official_` para IDs. Antes del despliegue debe verificarse que los 686 documentos oficiales estén correctamente marcados y que sus IDs coincidan con el manifiesto.

## Verificaciones previas al despliegue
1. Confirmar que el correo administrador inicia sesión con Google y está verificado en producción.
2. Comprobar que el token de Firebase incluye la identidad `google.com` y `email_verified == true`.
3. Verificar los marcadores de oficialidad de los 686 documentos.
4. Ejecutar pruebas de reglas para lectura pública, escritura Google verificado, bloqueo de cambios oficiales y borrado solo por administrador.
5. Revisar compatibilidad con la aplicación y su flujo offline antes de publicar.

## Estado de seguridad
La producción tenía reglas abiertas (`allow read, write: if true`). Este archivo es solo una preparación en GitHub; hasta que se publique en Firebase, las reglas activas de producción no cambian.
