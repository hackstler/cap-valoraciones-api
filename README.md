# Cap Valoraciones API

API de licencias, autorizacion Google por cliente y escritura de valoraciones en Google Sheets.

## Arquitectura

La aplicacion usa Clean Architecture, no MVC:

- `domain`: entidades y tipos sin dependencias externas;
- `application`: casos de uso y puertos (interfaces);
- `infrastructure`: adaptadores PostgreSQL, Google OAuth, Google Sheets y cifrado;
- `app.ts`: adaptador HTTP Hono;
- `server.ts`: composition root e inyeccion de dependencias.

Consulta [ARCHITECTURE.md](./docs/ARCHITECTURE.md) para las relaciones y limites de cada capa.

## Desarrollo

```bash
npm install
cp .env.example .env
npm run build
npm run db:migrate
npm run dev
```

Crear un usuario y una licencia:

```bash
npm run user:create -- --email cliente@example.com
```

El token se muestra una unica vez. La base de datos conserva solamente su hash SHA-256.

La operacion cotidiana se realiza mediante la API administrativa protegida por `X-Admin-Key`.
La guia local de comandos se guarda en `docs/ADMIN_API.local.md`, que esta excluida de Git para
evitar publicar la clave administrativa.

## OAuth Google

El `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` identifican a la aplicacion. Cada usuario autoriza
su propia cuenta y obtiene una conexion independiente. Los refresh tokens se cifran con
AES-256-GCM antes de almacenarse en PostgreSQL.

URI autorizada en Google Cloud:

```text
https://cap-valoraciones-api-production.up.railway.app/v1/google/oauth/callback
```

## Produccion

Railway ejecuta `npm run db:migrate` como pre-deploy y `npm start` para servir el JavaScript
compilado. El `.env` nunca se despliega.
