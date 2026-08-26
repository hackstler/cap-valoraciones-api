# Despliegue MVP en Google Cloud Run

Cloud Run encaja con este backend porque ejecuta el servidor Hono sin mantener maquinas y permite adjuntar una cuenta de servicio sin distribuir una clave JSON.

## 1. Preparar Google

1. Activar Google Sheets API en el proyecto.
2. Crear o seleccionar una cuenta de servicio para Cloud Run.
3. Compartir cada spreadsheet con el email de esa cuenta de servicio como editor.
4. Mantener `GOOGLE_AUTH_MODE=application-default`.

Si se necesita conservar exactamente la identidad OAuth actual, utilizar `oauth-refresh-token` y guardar `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `GOOGLE_REFRESH_TOKEN` como secretos del servicio.

## 2. Crear token de cliente

```bash
npm run token:generate
```

- El token sin hash se configura en `extension/background/config.js`.
- El hash se configura en `CAP_API_TOKEN_HASHES`.
- Para revocarlo se elimina el hash y se publica una nueva revision del servicio.

## 3. Variables

```text
CAP_API_TOKEN_HASHES=<sha256>
ALLOWED_ORIGINS=chrome-extension://<extension-id>
GOOGLE_AUTH_MODE=application-default
```

No se deben incluir valores reales en el repositorio ni en la imagen Docker.

## 4. Construccion

El `Dockerfile` realiza `npm ci`, compila TypeScript y ejecuta `dist/server.js` como usuario no privilegiado.

Una vez desplegado, configurar su URL HTTPS como `CAP_API_BASE_URL` en la extension y ejecutar:

```bash
npm run build:extension-client
```

## 5. Comprobacion

```text
GET  /health
POST /v1/auth/verify
POST /v1/sheets/verify
```

`/health` es publico. Todas las rutas `/v1/*` exigen el bearer token.
