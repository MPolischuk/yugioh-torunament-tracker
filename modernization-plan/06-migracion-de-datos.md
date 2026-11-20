# 06. Migración de datos

Objetivo: un SQLite con las mismas 339 filas de dominio, los mismos UUID y los mismos puntos. La verificación compara contra las cifras de este documento, tomadas el 20 de noviembre de 2026.

Supabase sigue recibiendo escrituras hasta la ventana del documento [08-corte-y-rollback.md](08-corte-y-rollback.md). Si entre este inventario y el corte alguien carga un duelo, se repite el export. No se parte de un dump viejo.

## Qué se exporta

Schema `public`, datos nada más, de estas tablas, en este orden:

1. players
2. decks
3. tournaments
4. tournament_participants
5. matches
6. match_duels
7. leagues
8. seasons
9. season_participants
10. league_duels
11. league_duel_games
12. day_sessions
13. day_session_players
14. point_transactions
15. bracket_matches

No se exporta `profiles`, ni `auth`, ni `storage`, ni `vault`. El admin se crea con el bootstrap del documento 05.

## Cómo exportar

Dos caminos válidos. El script del repo debe usar uno y dejar el JSON en un archivo ignorado por git (`data/export/`, en `.gitignore`).

**A. SQL, si hay connection string de Postgres.**

```bash
pg_dump --data-only --column-inserts --no-owner --schema=public \
  --table=public.players \
  --table=public.decks \
  --table=public.tournaments \
  --table=public.tournament_participants \
  --table=public.matches \
  --table=public.match_duels \
  --table=public.leagues \
  --table=public.seasons \
  --table=public.season_participants \
  --table=public.league_duels \
  --table=public.league_duel_games \
  --table=public.day_sessions \
  --table=public.day_session_players \
  --table=public.point_transactions \
  --table=public.bracket_matches \
  "$SUPABASE_DB_URL" > data/export/public.sql
```

Ese SQL no se ejecuta crudo en SQLite: hay casts de Postgres (`::uuid`, `true`/`false`, timestamptz). Un script lo convierte a filas.

**B. JSON por tabla, con la service role o con SQL de solo lectura.**

Una query `select *` por tabla alcanza: la más grande tiene 172 filas. Se guardan 15 archivos `data/export/<tabla>.json`. Este camino es el que encaja con el plugin de Supabase si no hay connection string a mano.

## Transformación

- UUID, textos y enteros se copian tal cual.
- `timestamptz` se normaliza a ISO-8601 UTC. Hay que aceptar el formato que devuelva el driver (`2026-05-22 15:43:13.181314+00` o con `T`).
- `date` queda `YYYY-MM-DD`.
- `decks.card_list`: los dos mazos son `[]`. Se guarda el texto `[]`.
- `bracket_matches.is_bye`: no hay filas. El cargador igual tiene que aceptar boolean y escribir 0/1.
- Nulls siguen null. En particular `seasons.name` de la temporada 2 de Liga 133 Simple, `matches.winner_side` del partido pending, y `played_at` de los duelos pending.

La carga inserta con los id del export. No llama a generadores de id. Se hace dentro de una transacción, con `foreign_keys = ON`, en el orden de la tabla de arriba. Si una fila falla, no queda una carga a medias.

## Cifras que tienen que coincidir

Conteos:

| Tabla | Filas |
|---|---:|
| players | 8 |
| decks | 2 |
| tournaments | 3 |
| tournament_participants | 17 |
| matches | 24 |
| match_duels | 0 |
| leagues | 2 |
| seasons | 3 |
| season_participants | 24 |
| league_duels | 84 |
| league_duel_games | 0 |
| day_sessions | 0 |
| day_session_players | 0 |
| point_transactions | 172 |
| bracket_matches | 0 |

Puntos globales:

| Control | Esperado |
|---|---:|
| `sum(total_points)` | 81 |
| `sum(local_points)` | 26 |
| `sum(league_points)` | 55 |
| Jugadores donde `total <> local + league` | 0 |
| Suma de transacciones `league` | 55 |
| Suma de transacciones `local_tournament` | 26 |
| Suma de transacciones `migrated` | 78 |
| Filas `migrated` | 49 |
| `sum(season_participants.points)` | 55 |
| `sum(tournament_participants.points_earned)` | 78 |

Por jugador, `local_points`, `league_points` y `total_points` tienen que ser los de [01-estado-actual.md](01-estado-actual.md). El script de verificación falla si alguno no coincide. También compara, jugador por jugador:

- `local_points` contra la suma de sus transacciones `local_tournament`
- `league_points` contra la suma de sus transacciones `league`
- `league_points` contra la suma de sus `season_participants.points`

Esos tres pares coinciden hoy en los 8 jugadores.

## Rarezas que el verificador afirma, no corrige

- Torneo casa Cristian: `status = completed` y existe un partido ronda 1, Chino vs Juancho, `status = pending`, `winner_side` null.
- Invierno (Liga 133, temporada 1): 28 duelos `pending`, `sum(season_participants.points) = 0`.
- Liga 133 Simple, temporada 2, `name` null: 27 duelos `completed` y 1 `pending`. Puntos de la tabla: 27.
- Los 24 partidos tienen `winner_games` y `loser_games` en null.
- Los dos mazos tienen `card_list` igual a `[]`.

## Huérfanos

Con las claves foráneas activas durante la carga, una fila huérfana aborta la transacción. Igual, el script corre estas comprobaciones y exige cero:

- decks con `player_id` inexistente
- tournament_participants con torneo o jugador inexistente
- matches con torneo inexistente
- league_duels con temporada o jugador inexistente
- point_transactions con `player_id` inexistente
- season_participants con temporada o jugador inexistente

`tournament_id`, `match_id` y `season_id` de una transacción pueden ser null. Eso no es un huérfano. Hoy las 110 de liga tienen `season_id` y no tienen torneo ni partido. Las 13 `local_tournament` tienen torneo y no tienen partido ni temporada (el recálculo v2 no quedó atado a un `match_id`). 46 de las 49 `migrated` tienen `match_id`; 3 no.

## Después de cargar

El script imprime una línea por control, con esperado y obtenido, y sale con código distinto de 0 si algo difiere. Esa salida se guarda junto al backup del corte. El JSON de export no se commitea.
