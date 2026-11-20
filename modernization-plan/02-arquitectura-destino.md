# 02. Arquitectura destino

## Forma

Un proceso Node sirve la API y los estáticos del build de Vite, PWA incluida. SQLite es un archivo en un volumen de Coolify. El browser habla con el mismo origen: no hay CORS y la cookie de admin viaja sola.

```
Navegador / PWA
    │  mismo origen
    ▼
Contenedor (Coolify)
    ├── estáticos de dist/     (Vite)
    └── /api                   (Hono)
            │
            ▼
        /data/ygo.sqlite       (volumen)
```

Coolify del VPS está en 4.7.6, healthy, sin el stack de Supabase. Esta app es una aplicación nueva, con su volumen. No usa la base de ninguna otra app del host.

## Por qué esta forma

- 339 filas y ~880 KB de dominio. Un archivo SQLite sobra, y el backup es copiar ese archivo.
- El puntaje toca varias tablas. SQLite envuelve esa escritura en `BEGIN` / `COMMIT`. Hoy cada paso es un request de PostgREST.
- Lectura pública y un solo admin. No hace falta GoTrue, RLS ni un segundo servicio de auth.
- Un origen único simplifica la cookie y la PWA.

## Qué queda afuera

| Opción | Motivo para no usarla ahora |
|---|---|
| PocketBase | Auth y admin ya vienen hechos. El puntaje seguiría en el cliente, con el mismo riesgo de escrituras a medias. Queda como plan B de la fase 2. |
| Postgres en Coolify | El SQL portaría más directo y aun así haría falta esta API. El volumen del club no usa esa RAM. |
| Supabase self-hosted | Seis o más servicios para reemplazar PostgREST, Auth y RLS de un club de 8 jugadores. |
| Compartir otra base del VPS | Mezcla backups y caídas con una app que no es esta. |

## Proceso

- Runtime: Node 22. SQLite vía `node:sqlite` si esa imagen ya lo trae estable. Si la imagen todavía lo marca experimental, `better-sqlite3`.
- HTTP: Hono.
- Migraciones de esquema: SQL ordenado en `server/migrations`, aplicado al arrancar, antes de escuchar. Sin ORM en la primera versión. Los tipos de filas pueden reutilizar `src/lib/database.types.ts`.
- Modo WAL, `busy_timeout` de unos segundos y `PRAGMA foreign_keys = ON` en cada conexión. Sin esa pragma, SQLite ignora las claves foráneas.
- Un solo escritor. La API no abre un pool. Las transacciones de puntaje son cortas.

## Límites que el diseño respeta

- La UI de rankings puede seguir ordenando en el cliente. Con 8 jugadores no hace falta una vista SQL.
- Las pantallas siguen siendo las de `App.tsx`. No se agrega router en esta modernización.
- `photo_url` sigue siendo un string. No se monta almacenamiento de archivos.
- Las tablas vacías (`bracket_matches`, `match_duels`, `league_duel_games`, `day_sessions`, `day_session_players`) existen desde el día uno para que esas pantallas no cambien de contrato.

## Contrato de despliegue

Variables y volumen están en [07-despliegue-coolify.md](07-despliegue-coolify.md). El corte, en [08-corte-y-rollback.md](08-corte-y-rollback.md).

El build de producción no incluye `VITE_SUPABASE_URL` ni `VITE_SUPABASE_ANON_KEY`. El cliente nuevo es un módulo `fetch` contra `/api`.
