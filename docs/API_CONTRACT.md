# Contrato Extension - API

Todas las operaciones salvo `/health` y el callback OAuth requieren una licencia en
`Authorization: Bearer <license>`.

Las operaciones bajo `/v1/admin/*` son la excepcion: requieren `X-Admin-Key` y nunca aceptan
una licencia de cliente como credencial administrativa.

## Listar usuarios administrativamente

`GET /v1/admin/users`

Devuelve todos los usuarios, sus conexiones Google y sus licencias. Por seguridad no devuelve
tokens de licencia en claro, refresh tokens ni secretos OAuth.

Para consultar un unico usuario se puede enviar `GET /v1/admin/users?email=cliente@example.com`.

Los usuarios pueden tener un `displayName` opcional. Se admite al crear el usuario y puede
actualizarse posteriormente mediante `PATCH /v1/admin/users/profile`:

```json
{ "email": "cliente@example.com", "displayName": "CAP Madrid" }
```

## Verificar licencia y Google

`POST /v1/auth/verify`

```json
{
  "ok": true,
  "user": { "email": "cliente@example.com", "displayName": "CAP Madrid" },
  "google": { "connected": false }
}
```

## Conectar Google

1. `POST /v1/google/oauth/start` devuelve `authorizationUrl`.
2. La extension abre esa URL con `chrome.identity.launchWebAuthFlow`.
3. Google vuelve a `GET /v1/google/oauth/callback`.
4. El backend almacena la conexion y redirige al callback Chromium de la extension.
5. `POST /v1/google/oauth/status` confirma `{ "google": { "connected": true } }`.

Si una operacion de Sheets no tiene conexion valida responde HTTP 428:

```json
{ "error": { "code": "GOOGLE_AUTH_REQUIRED", "message": "Google authorization is required" } }
```

## Opciones comunes

```json
{
  "tabName": "ORIGINAL",
  "colRefCatastral": "G",
  "colResultStart": "K",
  "providersEnabled": { "idealista": true, "bbva": true },
  "startFromRow": 2
}
```

## Preparar Sheet

`POST /v1/sheets/prepare`

```json
{
  "sheetId": "SPREADSHEET_ID",
  "options": {
    "tabName": "ORIGINAL",
    "colRefCatastral": "G",
    "colResultStart": "K",
    "providersEnabled": { "idealista": true, "bbva": true },
    "startFromRow": 2
  }
}
```

Respuesta:

```json
{
  "ok": true,
  "totalRows": 1,
  "locale": "es_ES",
  "rows": [
    {
      "rowIndex": 23,
      "refCatastral": "0165303VK4906N0425ZA",
      "needsIdealista": true,
      "needsBbva": true
    }
  ]
}
```

## Resultado Idealista OK

```json
{
  "sheetId": "SPREADSHEET_ID",
  "options": {
    "tabName": "ORIGINAL",
    "colRefCatastral": "G",
    "colResultStart": "K",
    "providersEnabled": { "idealista": true, "bbva": true }
  },
  "provider": "idealista",
  "rowIndex": 23,
  "result": { "status": "OK", "minVenta": 158000, "maxVenta": 185000 }
}
```

## Resultado BBVA OK

```json
{
  "sheetId": "SPREADSHEET_ID",
  "options": {
    "tabName": "ORIGINAL",
    "colRefCatastral": "G",
    "colResultStart": "K",
    "providersEnabled": { "idealista": true, "bbva": true }
  },
  "provider": "bbva",
  "rowIndex": 23,
  "result": { "status": "OK", "precioCompra": 201474 }
}
```

## Resultado definitivo sin valoracion

```json
{
  "sheetId": "SPREADSHEET_ID",
  "options": {
    "tabName": "ORIGINAL",
    "colRefCatastral": "G",
    "colResultStart": "K",
    "providersEnabled": { "idealista": true, "bbva": true }
  },
  "provider": "idealista",
  "rowIndex": 23,
  "result": {
    "status": "SKIP",
    "error": "NOT_FOUND: Idealista no ofrece valoracion para esta referencia"
  }
}
```

`SKIP` escribe precio cero. `ERROR` deja el precio vacio para permitir reintentos posteriores.
