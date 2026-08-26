# Contrato Extension - API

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
