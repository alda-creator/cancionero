# Pruebas automatizadas de reglas Firestore

Estas pruebas usan Firebase Local Emulator Suite y el paquete `@firebase/rules-unit-testing`.
No contienen credenciales de Firebase ni se conectan al proyecto real.

## Ejecución local
Desde esta carpeta:

```bash
npm install
npx firebase-tools emulators:exec --only firestore --project demo-cancionero "npm test"
```

Se requiere Node.js 20 o superior y Java 21.

## Cobertura
- Lectura pública de canciones oficiales y comunitarias.
- Visitantes sin sesión no pueden escribir.
- Google verificado puede crear y editar canciones comunitarias.
- Google no verificado no puede escribir.
- Usuarios normales no pueden borrar canciones comunitarias.
- Usuarios normales no pueden crear, editar, borrar ni convertir canciones oficiales.
- Usuarios normales no pueden reservar IDs `official_` ni introducir marcadores de oficialidad.
- Solo la cuenta Google verificada `aldairmireles11@gmail.com` recibe privilegios administrativos.
- Las demás colecciones permanecen cerradas.

## Aislamiento
Los documentos de prueba se crean en el emulador local con datos ficticios.
El proyecto de emulación usa el ID `demo-cancionero-rules`; nunca debe sustituirse por el ID de producción o laboratorio.
