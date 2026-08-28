# Cap Valoraciones API

Backend minimo para que la extension Cap Valoraciones no contenga credenciales de Google ni acceda directamente a Google Sheets.

## Responsabilidades

- autenticar cada llamada mediante un token revocable;
- leer filas pendientes de un Google Sheet;
- preparar headers, formato EUR y formulas de media;
- validar y escribir resultados de Idealista y BBVA;
- custodiar las credenciales de Google en el entorno del servidor.

No gestiona usuarios, organizaciones, pagos, sesiones de Idealista/BBVA ni scraping.

## Desarrollo local

La aplicacion carga automaticamente las variables de `.env` mediante `dotenv`.

```bash
npm install
cp .env.example .env
npm run token:generate
npm run dev
```

`npm run dev` ejecuta el servidor TypeScript en modo watch y utiliza el `.env`
local. No es necesario exportar las variables ni pasar manualmente la ruta del
archivo.

## Produccion

```bash
npm run build
npm start
```

`npm start` ejecuta exclusivamente el JavaScript compilado de `dist/`. En
Railway, las variables se inyectan en `process.env`; no se despliega ni se
necesita el archivo `.env`.

Los tokens se revocan eliminando su hash de `CAP_API_TOKEN_HASHES` y reiniciando o redesplegando el servicio.

## Autenticacion con Google

Se admiten tres modos:

1. `application-default`: recomendado en Cloud Run o Cloud Functions con una cuenta de servicio adjunta. El Sheet debe estar compartido con esa cuenta.
2. `service-account-json`: acepta un JSON codificado en base64; util solo cuando el proveedor no permite adjuntar una identidad al workload.
3. `oauth-refresh-token`: conserva en el backend el client ID, client secret y refresh token del flujo OAuth actual.

## Contrato HTTP

Todas las rutas `/v1/*` requieren `Authorization: Bearer <token>`.

- `POST /v1/sheets/verify`: comprueba acceso y existencia de la pestana.
- `POST /v1/auth/verify`: comprueba que el token de cliente sigue autorizado.
- `POST /v1/sheets/prepare`: prepara el Sheet y devuelve `rows` pendientes.
- `POST /v1/results`: valida y escribe un resultado discriminado por `provider`.

El layout conserva las diez columnas historicas. Las dos columnas de screenshot no se modifican desde este backend.

Consulta [API_CONTRACT.md](./docs/API_CONTRACT.md) para ejemplos completos.
Consulta [DEPLOYMENT.md](./docs/DEPLOYMENT.md) para el despliegue en Railway.
