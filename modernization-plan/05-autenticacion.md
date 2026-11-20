# 05. Autenticación

## Cómo funciona hoy

`AuthContext` llama a `signInWithPassword`. Después lee `profiles.role`. Si no es `admin`, cierra la sesión y muestra que la cuenta no puede editar. La lectura de datos no pide login: la anon key y las policies de `SELECT` alcanzan. `canEdit` es `isAdmin`.

En la base hay una sola cuenta, confirmada, y una sola fila de `profiles` con `role = admin`, enlazadas por el mismo id. El hash es bcrypt (`$2a$`). Ninguna tabla de juego tiene clave foránea hacia `profiles`.

Cuenta a recrear: `marcospolischuk@gmail.com`.

El hash no se copia a este repositorio ni a estos documentos. En el corte se define una contraseña nueva. Trasplantar el hash de GoTrue ahorra ese paso y mete un secreto de Supabase en el flujo de deploy. Con un solo admin, la contraseña nueva es el camino corto.

## Cómo queda

Tabla `admins` del documento [03-esquema-sqlite.md](03-esquema-sqlite.md).

| Pieza | Elección |
|---|---|
| Password | bcrypt, factor de costo 12 |
| Sesión | cookie `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` |
| Contenido de la cookie | id de sesión opaco, guardado en SQLite, o un JWT firmado con `SESSION_SECRET`. Con un admin, la tabla `sessions (id, admin_id, expires_at)` es más fácil de revocar |
| Duración | 30 días, renovada en cada request autenticado |
| Login | `POST /api/auth/login` con email y contraseña. 401 si no coincide. No hace falta el chequeo extra de rol: quien está en `admins` puede editar |
| Logout | `POST /api/auth/logout` borra la sesión y la cookie |
| Arranque | `GET /api/auth/me` devuelve `{ email }` o 401. Reemplaza a `getSession` + lectura de `profiles` |
| Bootstrap | Si `admins` está vacía al arrancar, se inserta una fila con `ADMIN_EMAIL` y `ADMIN_PASSWORD_HASH`. Si ya hay filas, esas variables no pisan la contraseña |

`ADMIN_PASSWORD_HASH` se genera en la fase 2, cuando el servidor ya dependa de bcrypt. Un script lee la contraseña por stdin y escribe solo el hash por stdout. Ese hash va a las variables de Coolify. No se guarda en un `.env` del repo ni en estos documentos.

## Lo que la UI sigue haciendo

- Visitante: lee todo y ve el banner de solo lectura (`ReadOnlyBanner`).
- Admin: `canEdit === true` después de un login correcto.
- Un login fallido no distingue “no existe” de “contraseña mala”.

No se portan registro público, recuperación de mail, refresh tokens de GoTrue ni el rol distinto de admin. El check de `profiles` solo admite `admin`.

## Sesión y PWA

La cookie es de primera parte porque la API y los estáticos salen del mismo origen. Si algún día el front se sirve en otro host, este diseño deja de alcanzar y habría que cambiarlo antes de desplegar.

El service worker no debe cachear `POST /api/auth/login` ni respuestas de `/api` con `Set-Cookie`. Las rutas `/api` quedan fuera de la precache de `vite-plugin-pwa` y con estrategia de red, no de cache.
