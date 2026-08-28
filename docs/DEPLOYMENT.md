# Despliegue en Railway

Railway construye este proyecto Node.js/TypeScript mediante el `Dockerfile`
versionado. No necesita volumen ni base de datos.

## 1. Preparar el repositorio

```bash
npm ci
npm run build
npm start
```

- `npm run build` compila TypeScript en `dist/`.
- `npm start` ejecuta `node dist/server.js`.
- `dotenv` carga `.env` durante el desarrollo local. En Railway, las variables
  configuradas en el servicio ya existen en `process.env` y tienen prioridad.

## 2. Crear el servicio

1. Crear un proyecto en Railway.
2. Elegir `Deploy from GitHub repo`.
3. Seleccionar `hackstler/cap-valoraciones-api`.
4. Mantener el builder `Dockerfile`, sin comandos personalizados.
5. Generar un dominio HTTPS en `Settings > Networking`.
6. Configurar `/health` como Healthcheck Path.

Railway inyecta `PORT`; no debe configurarse manualmente.

## 3. Variables

```text
CAP_API_TOKEN_HASHES=<sha256-del-token-de-la-extension>
ALLOWED_ORIGINS=chrome-extension://<extension-id-estable>
GOOGLE_AUTH_MODE=oauth-refresh-token
GOOGLE_CLIENT_ID=<oauth-client-id>
GOOGLE_CLIENT_SECRET=<oauth-client-secret>
GOOGLE_REFRESH_TOKEN=<oauth-refresh-token>
LOG_LEVEL=info
LOG_REQUEST_BODIES=false
```

No copiar `.env` a Railway ni incluir credenciales en Git. Introducir cada
valor como variable protegida desde el panel del servicio.

## 4. ID estable de la extension

El origen permitido depende del ID generado a partir de la propiedad `key` de
`extension/manifest.json`. Esa clave publica debe permanecer idéntica entre
versiones distribuidas manualmente.

Si alguna vez cambia, desplegar primero ambos orígenes para no cortar clientes:

```text
ALLOWED_ORIGINS=chrome-extension://ID_ANTIGUO,chrome-extension://ID_NUEVO
```

## 5. Configurar la extension

Configurar en su archivo local ignorado:

```js
const CAP_API_BASE_URL = "https://<dominio>.up.railway.app";
const CAP_API_TOKEN = "<token-sin-hash>";
```

El hash del token se guarda en Railway; el token sin hash se incluye en la
extension cliente.

## 6. Comprobacion

```text
GET  /health
POST /v1/auth/verify
POST /v1/sheets/verify
```

`/health` es publico. Todas las rutas `/v1/*` exigen el bearer token.
