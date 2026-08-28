# Arquitectura y modelo

## Relaciones

```text
users (1) -------- (N) licenses
  |
  +-------------- (0..1) google_connections
  |
  +-------------- (N) oauth_states [temporales]
```

- Una licencia pertenece a un usuario y nunca se comparte entre usuarios.
- Un usuario puede conservar licencias antiguas revocadas y tener una activa.
- Un usuario tiene como maximo una cuenta Google conectada en el MVP.
- Cada intento OAuth genera un estado aleatorio, de un solo uso y con diez minutos de vida.

El correo comercial de `users` y `google_email` son campos diferentes: un cliente puede autorizar
una cuenta Google distinta de su correo de contacto.

## Capas y dependencias

```text
HTTP/Hono  ->  casos de uso  ->  puertos del dominio
                                  ^
                                  |
             PostgreSQL / Google / AES (adaptadores)
```

Las dependencias siempre apuntan hacia la aplicacion:

- Los controladores validan HTTP y traducen respuestas, pero no ejecutan SQL.
- Los casos de uso contienen el flujo de licencia, OAuth y autorizacion de Sheets.
- Los repositorios solo persisten y recuperan datos; no deciden reglas de licencia.
- Los adaptadores Google no conocen Hono ni las rutas HTTP.
- `server.ts` es el unico lugar que instancia implementaciones concretas.

## Autenticacion

1. La extension envia `Authorization: Bearer <license>`.
2. `LicenseAuthenticator` calcula SHA-256 y carga licencia + usuario.
3. Rechaza usuarios o licencias suspendidos, revocados o caducados.
4. El contexto HTTP recibe un `AuthenticatedUser` tipado.
5. Las operaciones Sheets resuelven la conexion Google de ese usuario.

El bearer token cliente es revocable, pero no puede considerarse secreto frente al propietario de
la extension. La seguridad operativa se basa en una licencia por cliente, caducidad, revocacion y
auditoria. El refresh token Google nunca se envia a la extension.

## Tipado

TypeScript se compila con `strict`, `noImplicitAny`, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes` y `noImplicitReturns`. Los datos externos entran como `unknown` y se
parsean antes de llegar a los casos de uso.
