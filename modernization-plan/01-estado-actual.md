# 01. Estado actual

Inventario leído el 20 de noviembre de 2026 desde el proyecto Supabase `yugioh-tournament`, después de reactivarlo. La última fecha de juego registrada es el 24 de octubre de 2026 (duelo de la temporada 2 de Liga 133 Simple).

## Qué es la aplicación

SPA Vite + React + TypeScript, sin router de URL: la pantalla vive en el estado de `src/App.tsx`. Hay PWA (`vite-plugin-pwa`). No hay servidor propio. El browser usa `@supabase/supabase-js` con la anon key (`src/lib/supabase.ts`).

Supabase aporta tres cosas:

| Capacidad | Uso real |
|---|---|
| PostgREST | 94 llamadas `supabase.from()` en 13 archivos |
| Auth email/contraseña | Una cuenta, rol `admin` en `profiles` |
| RLS | Lectura pública. Escritura solo si `public.is_admin()` |

No hay suscripciones realtime, ni buckets de storage (0 objetos), ni edge functions, ni RPC. `photo_url` es un string en los 8 jugadores. Las fotos no están en Supabase Storage.

Las funciones de `public` son `is_admin()` y `rls_auto_enable()`. La segunda es un helper de Supabase y no forma parte del dominio. Hay 61 policies de RLS. Ninguna de las dos cosas se porta a SQLite: la autorización pasa a la API.

La API de migraciones de Supabase devolvió una lista vacía y no existe `supabase_migrations.schema_migrations`. El schema vivo coincide con las columnas de `supabase/migrations/` en el repo. Esos SQL son la fuente del esquema.

## Acoplamiento en el código

| Archivo | Llamadas `.from()` |
|---|---|
| `src/pages/TournamentDetail.tsx` | 23 |
| `src/lib/tournamentPoints.ts` | 13 |
| `src/pages/PlayerProfile.tsx` | 12 |
| `src/lib/leaguePoints.ts` | 10 |
| `src/components/BracketView.tsx` | 10 |
| `src/pages/Dashboard.tsx` | 6 |
| `src/pages/SeasonDetail.tsx` | 6 |
| `src/pages/Rankings.tsx` | 3 |
| `src/pages/Players.tsx` | 3 |
| `src/pages/LeagueDetail.tsx` | 3 |
| `src/pages/Tournaments.tsx` | 2 |
| `src/pages/Leagues.tsx` | 2 |
| `src/contexts/AuthContext.tsx` | 1 |

`tournamentPoints.ts` y `leaguePoints.ts` leen una fila, calculan en el cliente y escriben varias tablas en requests separados. Si uno falla, los puntos y el historial quedan desfasados. Ese es el defecto que la API nueva cierra. Ver [04-api-y-transacciones.md](04-api-y-transacciones.md).

## Volumen

339 filas de dominio. `profiles` suma 1 y no se copia como dato de juego.

| Tabla | Filas | Bytes aprox. (tabla + índices) |
|---|---:|---:|
| players | 8 | 32 KB |
| decks | 2 | 48 KB |
| tournaments | 3 | 48 KB |
| tournament_participants | 17 | 104 KB |
| matches | 24 | 64 KB |
| match_duels | 0 | 24 KB |
| point_transactions | 172 | 152 KB |
| leagues | 2 | 32 KB |
| seasons | 3 | 64 KB |
| season_participants | 24 | 72 KB |
| league_duels | 84 | 128 KB |
| league_duel_games | 0 | 16 KB |
| day_sessions | 0 | 24 KB |
| day_session_players | 0 | 8 KB |
| bracket_matches | 0 | 32 KB |
| profiles | 1 | 32 KB |

La base completa de Supabase ocupa 13 061 267 bytes (12,5 MB). Casi todo eso es catálogo del servicio, no datos del club.

Las tablas vacías se crean igual. El código de brackets, best-of-3 y jornadas ya las espera.

## Jugadores y puntos

Los tres cache de cada jugador cierran con las transacciones vivas:

- `total_points = local_points + league_points` en los 8 jugadores. Suma global: 81 = 26 + 55.
- `local_points` = suma de `point_transactions` con `source_type = 'local_tournament'`.
- `league_points` = suma de `point_transactions` con `source_type = 'league'`.
- `league_points` = suma de `season_participants.points` del mismo jugador.

| Jugador | Total | Local | Liga | Transacciones |
|---|---:|---:|---:|---:|
| Chino | 15 | 6 | 9 | 23 |
| Facu | 14 | 3 | 11 | 19 |
| Marcos | 14 | 3 | 11 | 24 |
| Dary | 11 | 4 | 7 | 23 |
| Cristian | 8 | 3 | 5 | 23 |
| Juancho | 8 | 3 | 5 | 23 |
| Alci | 6 | 2 | 4 | 18 |
| Joaquin | 5 | 2 | 3 | 19 |

No hay puntos negativos.

### Dos escalas de puntos de torneo, las dos vigentes

`tournament_participants.points_earned` suma 78. `players.local_points` suma 26. La relación es 3 a 1 en cada jugador (Chino 18 y 6, Alci 6 y 2, y el resto igual).

Las 49 transacciones `source_type = 'migrated'` suman esos 78 puntos (victorias a 3, derrotas a 0, tres pases automáticos a 3). Las 13 transacciones `local_tournament` suman los 26 y su motivo es `Migración v2 — recálculo local BO1 (1 punto por victoria)`.

La importación copia las dos cifras. No reescribe `points_earned` desde `local_points` ni al revés. Sumar `migrated` otra vez al total inflaría el ranking de 81 a 159.

| source_type | Filas | Suma de points | Entra al cache del jugador |
|---|---:|---:|---|
| league | 110 | 55 | Sí, en `league_points` |
| local_tournament | 13 | 26 | Sí, en `local_points` |
| migrated | 49 | 78 | No. Es historial del puntaje anterior |
| manual | 0 | 0 | El tipo existe en el check y hay que conservarlo |

Detalle de liga: 55 filas “Liga — duelo Victoria” (55 puntos) y 55 “Liga — duelo Derrota” (0 puntos).

## Torneos

Los tres están `completed`, formato `1v1`, tipo `local`, modo `rounds`. Ningún partido tiene `winner_games` / `loser_games` (el formato no es best-of-3). `match_duels` está vacío.

| Torneo | Fecha | Ronda actual | Participantes | Puntos en participantes | Victorias | Derrotas | Partidos |
|---|---|---:|---:|---:|---:|---:|---|
| Torneo cumple Dary | 2026-05-23 | 4 | 8 | 48 | 16 | 16 | 16, todos completed |
| Torneo casa Cristian | 2026-05-24 | 1 | 4 | 3 | 1 | 1 | 1 completed (lado b) y 1 pending |
| Torneo casa Cristian 2 | 2026-05-24 | 3 | 5 | 27 | 9 | 6 | 6 completed (3 lado a, 3 lado b) |

Rareza a copiar: **Torneo casa Cristian está cerrado y el partido de ronda 1 Chino vs Juancho sigue `pending`**, sin `winner_side`. No hay que completarlo durante la migración.

`bracket_matches` está vacío. Los tres torneos son por rondas, no eliminación.

## Ligas

| Liga | Estado | Temporada | Formato | Estado | Duelos | Puntos de la tabla |
|---|---|---|---|---|---|---:|
| Liga 133 | active | 1 · Invierno | best-of-3 | in_progress desde 2026-05-26 | 28 pending, sin `played_at` | 0 |
| Liga 133 Simple | active | 1 · Liga 133 Simple | best-of-1 | in_progress desde 2026-06-25 | 28 completed, último 2026-07-19 | 28 |
| Liga 133 Simple | active | 2 · sin nombre | best-of-1 | in_progress desde 2026-07-19 | 27 completed + 1 pending, último 2026-10-24 | 27 |

Cada temporada tiene 8 participantes. 28 + 27 = 55, que es `sum(league_points)`. Invierno no aportó puntos porque ningún duelo se jugó. `league_duel_games` está vacío: el best-of-3 de Invierno todavía no tiene juegos sueltos.

`day_sessions` y `day_session_players` están vacías. El esquema se porta igual.

## Mazos

Dos mazos, ambos con `card_list = []`:

| Mazo | Arquetipo | Jugador |
|---|---|---|
| Dark Magician | Dark Magician | Chino |
| Blue Eyes | Blue Eyes | Dary |

## Auth

Una fila en `profiles` (`role = admin`) y una cuenta en `auth.users`, confirmada, con hash bcrypt (`$2a$`). El detalle operativo está en [05-autenticacion.md](05-autenticacion.md). Ninguna tabla de dominio apunta a `profiles`.
