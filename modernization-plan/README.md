# Plan de modernización: Supabase a SQLite en Coolify

Fecha del inventario: 20 de noviembre de 2026.  
Proyecto Supabase: `yugioh-tournament` (`eepljjfsmdtonduvbuwn`, región `us-west-2`, Postgres 17.6).  
El proyecto estaba pausado. Se reactivó para leer estos números. Al momento del inventario quedó `ACTIVE_HEALTHY`.

## Decisión

Un solo contenedor en Coolify: API Hono, archivo SQLite en un volumen y el build de Vite servido por esa misma API. La lectura sigue siendo pública. La escritura exige un admin con cookie `HttpOnly`. Registrar, revertir o ajustar puntos ocurre dentro de una transacción.

PocketBase queda como plan B si en la fase 2 se decide no escribir API. Postgres propio y Supabase self-hosted quedan fuera: el dominio pesa unos 880 KB y no justifica otro motor ni seis servicios.

## Inventario que fija el alcance

| Dato | Valor |
|---|---|
| Filas de dominio (sin `profiles`) | 339 |
| Jugadores | 8 |
| Torneos / partidos | 3 / 24 |
| Ligas / temporadas / duelos | 2 / 3 / 84 |
| Transacciones de puntos | 172 |
| Admins | 1 |
| Storage, realtime, edge functions | vacíos / sin uso |
| Tamaño de las tablas `public` | ~880 KB |
| Tamaño de toda la base Supabase | 12,5 MB (incluye catálogos del servicio) |

Los números de verificación están en [06-migracion-de-datos.md](06-migracion-de-datos.md). Hay que copiarlos, no recalcularlos: `players.local_points` (26) y `tournament_participants.points_earned` (78) conviven a propósito después de la migración v2.

## Documentos

Leer en este orden. Cada fase de implementación cita el documento que la define.

| Doc | Contenido |
|---|---|
| [01-estado-actual.md](01-estado-actual.md) | Qué usa la app de Supabase y qué hay hoy en la base |
| [02-arquitectura-destino.md](02-arquitectura-destino.md) | Contenedor, proceso, volumen y límites |
| [03-esquema-sqlite.md](03-esquema-sqlite.md) | Portado del schema y orden de carga |
| [04-api-y-transacciones.md](04-api-y-transacciones.md) | Endpoints y qué escrituras dejan de ser una cadena de requests |
| [05-autenticacion.md](05-autenticacion.md) | Reemplazo de GoTrue por una sesión de admin |
| [06-migracion-de-datos.md](06-migracion-de-datos.md) | Export, carga y cifras que tienen que coincidir |
| [07-despliegue-coolify.md](07-despliegue-coolify.md) | Imagen, volumen, backup y variables |
| [08-corte-y-rollback.md](08-corte-y-rollback.md) | Ventana de corte, PWA y vuelta atrás |
| [09-fases.md](09-fases.md) | Orden de trabajo y criterio de salida de cada fase |

## Reglas que valen para todas las fases

- Supabase sigue siendo la fuente de verdad hasta el corte descrito en el documento 08.
- La importación conserva los UUID. No se renumeran jugadores, torneos ni duelos.
- No se “arreglan” datos en el viaje. Las rarezas del documento 01 se copian igual.
- El hash de contraseña de GoTrue no entra al repositorio ni a estos documentos.
- La base de otras apps del VPS no se comparte con este tracker.
