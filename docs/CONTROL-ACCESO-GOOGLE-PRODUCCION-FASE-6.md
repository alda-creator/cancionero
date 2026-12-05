# Control de acceso Google — producción (fase 6)

## Diseño preparado
Se añadió `js/production-auth.js` como controlador independiente para Firebase Auth compat. No se integra en `index.html` todavía.

- La lectura pública del catálogo no requiere sesión.
- La sesión visitante o anónima no obtiene permisos de escritura.
- Las escrituras requieren cuenta Google con `emailVerified === true` y proveedor `google.com`.
- El controlador expone estados `visitor-readonly`, `google-user` y `admin`.
- El reconocimiento visual de administrador usa una lista de correos inyectada; esa lista debe coincidir exactamente con la regla de Firestore. No constituye por sí misma autorización: Firestore decide.
- El acceso usa `signInWithPopup`, apropiado para el flujo de usuario en Safari; cerrar sesión devuelve el estado de solo lectura.
- Cambios de identidad y renovación de token se observan mediante `onIdTokenChanged` cuando está disponible.

## Por qué no se añadió autenticación anónima
En producción la lectura de `songs` es pública. No es necesario crear una sesión anónima para consultar el catálogo. Evitarla simplifica el cambio entre cuentas y reduce el riesgo de que una sesión visitante sea confundida con una cuenta Google autorizada.

## Pruebas
`tests/production-auth.test.js` cubre:
- visitante sin sesión;
- Google verificado reconocido como usuario;
- administrador identificado por lista configurada;
- cierre de sesión y regreso a solo lectura;
- Google no verificado y usuario anónimo sin permisos;
- errores de popup;
- recarga de perfil antes de validar la cuenta.

## Pendientes antes de integrar
1. Confirmar la lista de correos administradores que debe coincidir con las reglas de producción.
2. Confirmar que el proveedor Google está habilitado en el proyecto Firebase de producción y que el dominio GitHub Pages está autorizado.
3. Integrar el controlador con la interfaz sin cambiar el flujo de lectura pública.
4. Conectar el trabajador Firestore y el adaptador offline solo después de probar los cambios de cuenta, Safari y PWA instalada.
5. Ejecutar pruebas de reglas contra Firebase Emulator Suite y revisar las reglas finales antes de cualquier despliegue.

## Estado
Controlador y pruebas aislados en `preparacion-migracion-oficial`. No se editó `index.html`, no se desplegaron reglas, no se publicó la PWA y no se escribió en Firestore.
