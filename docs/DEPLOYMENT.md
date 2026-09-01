# Despliegue en Railway

## Servicios

El proyecto necesita dos servicios en el mismo entorno Railway:

1. `cap-valoraciones-api`, construido con el `Dockerfile`.
2. PostgreSQL, cuya `DATABASE_URL` se referencia desde el servicio API.

`railway.json` ejecuta las migraciones antes de publicar cada despliegue. La migracion es
idempotente y no elimina datos.

## Variables

```text
DATABASE_URL=${{Postgres.DATABASE_URL}}
ALLOWED_ORIGINS=chrome-extension://ibeplblijlojhncchkffcpkkafmnlbpp
GOOGLE_CLIENT_ID=<oauth-client-id>
GOOGLE_CLIENT_SECRET=<oauth-client-secret>
GOOGLE_OAUTH_REDIRECT_URI=https://cap-valoraciones-api-production.up.railway.app/v1/google/oauth/callback
GOOGLE_OAUTH_SUCCESS_REDIRECT=https://ibeplblijlojhncchkffcpkkafmnlbpp.chromiumapp.org/google-connected
TOKEN_ENCRYPTION_KEY=<base64-de-32-bytes>
ADMIN_API_KEY_HASH=<sha256-hex-de-la-clave-administrativa>
LOG_LEVEL=info
LOG_REQUEST_BODIES=false
```

Generar la clave de cifrado:

```bash
openssl rand -base64 32
```

No se utiliza un `GOOGLE_REFRESH_TOKEN` global. Cada cliente completa OAuth y su token se almacena
cifrado en `google_connections`.

Railway conserva unicamente el SHA-256 de la clave administrativa. La clave en claro se guarda
fuera del repositorio y se envia mediante `X-Admin-Key` solo al administrar usuarios/licencias.

## ID estable de la extension

El origen y callback dependen del ID derivado de `extension/manifest.json.key`. No eliminar ni
reemplazar esa clave entre ZIPs. Si alguna vez cambia, desplegar primero los dos orígenes y registrar
el nuevo callback antes de distribuir la version.

## Alta inicial

Con las variables Railway disponibles localmente o mediante `railway run`:

```bash
npm run user:create -- --email cliente@example.com
```

La licencia en claro se entrega al cliente una sola vez.
