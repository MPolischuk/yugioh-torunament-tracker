# 03. Esquema SQLite

El schema vivo de `public` coincide con `supabase/migrations/`. Se porta ese SQL. No se rediseñan tablas.

## Transformación

| Postgres | SQLite |
|---|---|
| `uuid` | `text`. Los id existentes se copian. Los nuevos los genera la API con `crypto.randomUUID()` |
| `timestamptz` | `text` en ISO-8601, siempre UTC (`2026-05-22T15:43:13.181Z`) |
| `date` | `text` `YYYY-MM-DD` |
| `jsonb` (`decks.card_list`) | `text` con JSON. Default `'[]'` |
| `boolean` (`bracket_matches.is_bye`) | `integer` 0/1. Default 0 |
| `integer` | `integer` |
| `gen_random_uuid()` / `now()` / `CURRENT_DATE` | defaults en la API, no en el motor. En la carga se insertan los valores exportados |
| `CHECK (...)` | se conserva. SQLite los aplica |
| `UNIQUE` y claves compuestas | se conservan |
| `ON DELETE CASCADE` / `SET NULL` | se conservan, con `PRAGMA foreign_keys = ON` |
| RLS, policies, `is_admin()`, grants | no se portan |
| `profiles.id` → `auth.users` | no se porta. El admin vive en una tabla nueva, ver abajo |

## Tablas y claves

El orden es el de la carga. También es un orden válido de `CREATE TABLE`.

| # | Tabla | Clave | Depende de |
|---|---|---|---|
| 1 | players | `id` | — |
| 2 | decks | `id` | players. Borrar jugador borra mazos |
| 3 | tournaments | `id` | — |
| 4 | tournament_participants | `id`. Unique `(tournament_id, player_id)` | tournaments, players. `deck_id` es opcional y al borrar el mazo queda `NULL` |
| 5 | matches | `id` | tournaments (cascade). Cuatro FK a players, sin cascade |
| 6 | match_duels | `id` | matches (cascade) |
| 7 | leagues | `id` | — |
| 8 | seasons | `id`. Unique `(league_id, season_number)` | leagues (cascade) |
| 9 | season_participants | `(season_id, player_id)` | seasons, players |
| 10 | league_duels | `id`. Check `player_a_id <> player_b_id` | seasons, players |
| 11 | league_duel_games | `id`. Unique `(duel_id, game_number)`. `game_number` entre 1 y 3 | league_duels, players |
| 12 | day_sessions | `id` | seasons |
| 13 | day_session_players | `(session_id, player_id)` | day_sessions, players |
| 14 | point_transactions | `id` | players (cascade). tournament, match y season opcionales, `ON DELETE SET NULL` |
| 15 | bracket_matches | `id`. Unique `(tournament_id, round, position)` | tournaments (cascade). players opcionales |

Checks de dominio que hay que copiar textuales desde las migraciones:

- `tournaments.format` en `1v1`, `best-of-3`, `2v2`
- `tournaments.status` en `pending`, `active`, `completed`
- `tournaments.tournament_type` = `local`
- `tournaments.competition_mode` en `rounds`, `elimination`
- `matches.status` y `bracket_matches.status` en `pending`, `in_progress`, `completed`
- `matches.winner_side` en `a`, `b`, `tie` o null
- `winner_games` y `loser_games` en 0, 1 o 2, o null
- `point_transactions.source_type` en `local_tournament`, `league`, `manual`, `migrated`
- `leagues.status` en `active`, `archived`
- `seasons.match_format` en `best-of-1`, `best-of-3`
- `seasons.status` en `in_progress`, `completed`
- `league_duels.status` en `pending`, `completed`

## Tabla nueva: `admins`

Reemplaza a `profiles` + `auth.users`. No se carga desde Supabase.

```sql
CREATE TABLE admins (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at text NOT NULL
);
```

Una fila, creada en el bootstrap del primer arranque si la tabla está vacía, con `ADMIN_EMAIL` y `ADMIN_PASSWORD_HASH`. Ver [05-autenticacion.md](05-autenticacion.md).

## Índices a conservar

Los que ya crean las migraciones de Supabase, con los mismos nombres para poder reconocerlos:

- `idx_decks_player_id`
- `idx_tournament_participants_tournament_id`
- `idx_tournament_participants_player_id`
- `idx_matches_tournament_id`
- `idx_matches_round` sobre `(tournament_id, round)`
- `idx_match_duels_match_id`
- `idx_point_transactions_player_id`
- `idx_point_transactions_source_type`
- `idx_point_transactions_tournament_id`
- `idx_point_transactions_match_id`
- `idx_seasons_league_id`
- `idx_season_participants_season_id`
- `idx_league_duels_season_id`
- `idx_league_duels_players` sobre `(player_a_id, player_b_id)`
- `idx_day_sessions_season_id`
- `idx_bracket_matches_tournament_id`

## Pragmas al abrir

```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
```

`journal_mode` persiste en el archivo. Las otras dos van en cada conexión.

## Qué no hace el esquema

- No recalcula puntos al insertar. Los cache (`total_points`, `local_points`, `league_points`, `season_participants.points`, `tournament_participants.points_earned`) se guardan como columnas, igual que hoy. La API los actualiza dentro de la transacción de negocio.
- No completa el partido pending de Torneo casa Cristian.
- No genera juegos para los 28 duelos pending de Invierno.
