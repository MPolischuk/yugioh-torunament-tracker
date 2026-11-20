# 04. API y transacciones

La API reemplaza a PostgREST. Hay dos clases de escritura.

1. **CRUD de una tabla.** Alta de jugador, mazo, torneo, liga, temporada, inscripción. Una sentencia, o dos si hace falta devolver la fila.
2. **Operaciones de dominio.** Tocan participantes, jugadores y `point_transactions` juntas. Van en una transacción. Si algo falla, no queda ninguna de las escrituras.

La lógica de puntaje que hoy está en `src/lib/tournamentPoints.ts`, `src/lib/leaguePoints.ts`, `src/lib/matchScoring.ts` y `BracketView.tsx` se mueve al servidor. El cliente manda el resultado (quién ganó, juegos) y recibe el estado ya guardado.

Lecturas: `GET` público. Escrituras: cookie de admin. Ver [05-autenticacion.md](05-autenticacion.md).

## Lecturas

Respuestas en el mismo shape que las filas de `src/lib/database.types.ts`, para que las pantallas cambien el origen y no el modelo.

| Método y ruta | Reemplaza | Pantallas |
|---|---|---|
| `GET /api/health` | — | Coolify |
| `GET /api/players` | `players` ordenados | Dashboard, Players, Rankings, selectores |
| `GET /api/players/:id` | jugador + mazos + participaciones + últimas 20 transacciones | PlayerProfile |
| `GET /api/tournaments` | listado por `event_date` | Tournaments, Dashboard |
| `GET /api/tournaments/:id` | torneo, participantes, partidos, duelos, jugadores citados, bracket | TournamentDetail, BracketView |
| `GET /api/leagues` | listado | Leagues |
| `GET /api/leagues/:id` | liga + temporadas | LeagueDetail |
| `GET /api/seasons/:id` | temporada, participantes con jugador, duelos, jugadores | SeasonDetail |
| `GET /api/rankings` | players + tournament_participants + season_participants | Rankings |

`GET /api/rankings` puede omitirse y armarse en el cliente con los tres listados, como hace `Rankings.tsx` hoy. Preferible un solo request cuando se toque esa pantalla.

Dashboard pide top 5, conteo y tres líderes. Puede seguir siendo varios `GET` chicos o un `GET /api/dashboard`. Un endpoint de dashboard evita seis viajes. Conviene hacerlo en la fase de lecturas.

## CRUD de admin

Todos exigen sesión. Devuelven la fila escrita. Borrar respeta las cascades de SQLite (borrar torneo borra participantes, partidos, duelos de partido, bracket y deja `NULL` en transacciones).

| Recurso | Operaciones |
|---|---|
| `/api/players` | POST, PATCH nombre y `photo_url`, DELETE |
| `/api/players/:id/decks` | POST, PATCH `card_list`, DELETE |
| `/api/tournaments` | POST, PATCH estado y ronda, DELETE |
| `/api/tournaments/:id/participants` | POST, DELETE |
| `/api/leagues` | POST |
| `/api/leagues/:id/seasons` | POST |
| `/api/seasons/:id/participants` | POST |
| `/api/seasons/:id/duels` | POST (alta del duelo, sin puntaje) |
| `/api/tournaments/:id/matches` | POST (alta del emparejamiento, sin puntaje) |
| `/api/tournaments/:id/bracket` | POST de la grilla generada |

El generador de bracket (`src/lib/bracketGenerator.ts`) puede quedarse en el cliente: solo arma la estructura. El `POST` de la grilla inserta las filas en una transacción.

## Operaciones de dominio

Cada una abre transacción, aplica el mismo cálculo que el código actual y hace commit. La respuesta incluye las filas tocadas para que la pantalla no tenga que rehacer la cuenta.

| Operación | Qué escribe hoy, en varios requests | Transacción |
|---|---|---|
| `POST /api/matches/:id/result` | `match_duels`, `matches`, `tournament_participants`, `players`, `point_transactions` | Resultado de un partido, incluidos los juegos de un best-of-3 |
| `POST /api/matches/:id/revert` | `revertMatchPoints`: lee partido, transacciones y participantes; descuenta puntos; borra transacciones `local_tournament` de ese partido, `match_duels` y reabre el partido | Reversa atómica |
| `POST /api/tournaments/:id/finish` | cierre de torneo y ajustes de participantes / jugadores / transacciones que hoy hace `TournamentDetail` | Cierre |
| `POST /api/bracket-matches/:id/result` | `BracketView`: participantes, jugadores, transacciones y avance del bracket | Resultado de eliminación |
| `POST /api/league-duels/:id/result` | `registerLeagueDuelResult`: duelo, dos `season_participants`, dos `players`, dos transacciones | Resultado de liga |
| `POST /api/players/:id/point-adjustments` | `PlayerProfile`: inserta transacción `manual` y suma `total_points` con piso 0 | Ajuste manual |

Reglas de la transacción:

- Se usa el código de `matchScoring.ts` (puntos por formato) sin cambiar la fórmula.
- `source_type` de lo nuevo: `local_tournament`, `league` o `manual`. Nunca se escriben filas `migrated` desde la UI. Esas 49 filas solo vienen de la importación.
- El ajuste manual de hoy suma solo `total_points` y no toca `local_points` ni `league_points`. La API replica ese comportamiento. Cambiarlo sería otro producto, no esta migración.
- Revertir un partido solo descuenta transacciones `local_tournament` de ese `match_id`, igual que `revertMatchPoints`. No toca las filas `migrated`.
- Si el partido o el duelo no existe, la transacción no abre escrituras y la API responde 404.

## Errores

| Caso | HTTP |
|---|---|
| Sin cookie o cookie inválida en una escritura | 401 |
| Validación (formato, jugadores iguales en un duelo, juegos fuera de 0–2) | 400, sin escribir |
| Id inexistente | 404 |
| Unique roto (jugador ya inscripto, temporada duplicada) | 409 |
| Fallo a mitad de la transacción | 500, y la base queda como antes del request |

## Cliente

Nuevo módulo, por ejemplo `src/lib/api.ts`, con `fetch` y `credentials: 'include'`. Se borran `src/lib/supabase.ts` y la dependencia `@supabase/supabase-js` cuando no quede ningún import. `AuthContext` pasa a `GET /api/auth/me` y `POST /api/auth/login`.

Orden de cambio dentro de la fase, para no dejar la app a medias: primero lecturas contra la API con escrituras todavía deshabilitadas en UI, después operaciones de dominio, al final CRUD menor. El criterio de salida está en [09-fases.md](09-fases.md).
