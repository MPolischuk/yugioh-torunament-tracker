import type Database from 'better-sqlite3';

export type VerificationCheck = {
  label: string;
  expected: number | string;
  actual: number | string;
};

const EXPECTED_PLAYERS = [
  { name: 'Chino', total: 15, local: 6, league: 9, transactions: 23 },
  { name: 'Facu', total: 14, local: 3, league: 11, transactions: 19 },
  { name: 'Marcos', total: 14, local: 3, league: 11, transactions: 24 },
  { name: 'Dary', total: 11, local: 4, league: 7, transactions: 23 },
  { name: 'Cristian', total: 8, local: 3, league: 5, transactions: 23 },
  { name: 'Juancho', total: 8, local: 3, league: 5, transactions: 23 },
  { name: 'Alci', total: 6, local: 2, league: 4, transactions: 18 },
  { name: 'Joaquin', total: 5, local: 2, league: 3, transactions: 19 },
] as const;

const SCALAR_CHECKS: ReadonlyArray<{ label: string; expected: number; sql: string }> = [
  { label: 'filas players', expected: 8, sql: 'SELECT COUNT(*) AS n FROM players' },
  { label: 'filas decks', expected: 2, sql: 'SELECT COUNT(*) AS n FROM decks' },
  { label: 'filas tournaments', expected: 3, sql: 'SELECT COUNT(*) AS n FROM tournaments' },
  { label: 'filas tournament_participants', expected: 17, sql: 'SELECT COUNT(*) AS n FROM tournament_participants' },
  { label: 'filas matches', expected: 24, sql: 'SELECT COUNT(*) AS n FROM matches' },
  { label: 'filas match_duels', expected: 0, sql: 'SELECT COUNT(*) AS n FROM match_duels' },
  { label: 'filas leagues', expected: 2, sql: 'SELECT COUNT(*) AS n FROM leagues' },
  { label: 'filas seasons', expected: 3, sql: 'SELECT COUNT(*) AS n FROM seasons' },
  { label: 'filas season_participants', expected: 24, sql: 'SELECT COUNT(*) AS n FROM season_participants' },
  { label: 'filas league_duels', expected: 84, sql: 'SELECT COUNT(*) AS n FROM league_duels' },
  { label: 'filas league_duel_games', expected: 0, sql: 'SELECT COUNT(*) AS n FROM league_duel_games' },
  { label: 'filas day_sessions', expected: 0, sql: 'SELECT COUNT(*) AS n FROM day_sessions' },
  { label: 'filas day_session_players', expected: 0, sql: 'SELECT COUNT(*) AS n FROM day_session_players' },
  { label: 'filas point_transactions', expected: 172, sql: 'SELECT COUNT(*) AS n FROM point_transactions' },
  { label: 'filas bracket_matches', expected: 0, sql: 'SELECT COUNT(*) AS n FROM bracket_matches' },
  { label: 'suma total_points', expected: 81, sql: 'SELECT COALESCE(SUM(total_points), 0) AS n FROM players' },
  { label: 'suma local_points', expected: 26, sql: 'SELECT COALESCE(SUM(local_points), 0) AS n FROM players' },
  { label: 'suma league_points', expected: 55, sql: 'SELECT COALESCE(SUM(league_points), 0) AS n FROM players' },
  {
    label: 'jugadores con total distinto de local + league',
    expected: 0,
    sql: 'SELECT COUNT(*) AS n FROM players WHERE total_points != local_points + league_points',
  },
  {
    label: 'suma transacciones league',
    expected: 55,
    sql: "SELECT COALESCE(SUM(points), 0) AS n FROM point_transactions WHERE source_type = 'league'",
  },
  {
    label: 'suma transacciones local_tournament',
    expected: 26,
    sql: "SELECT COALESCE(SUM(points), 0) AS n FROM point_transactions WHERE source_type = 'local_tournament'",
  },
  {
    label: 'suma transacciones migrated',
    expected: 78,
    sql: "SELECT COALESCE(SUM(points), 0) AS n FROM point_transactions WHERE source_type = 'migrated'",
  },
  {
    label: 'filas migrated',
    expected: 49,
    sql: "SELECT COUNT(*) AS n FROM point_transactions WHERE source_type = 'migrated'",
  },
  {
    label: 'filas league',
    expected: 110,
    sql: "SELECT COUNT(*) AS n FROM point_transactions WHERE source_type = 'league'",
  },
  {
    label: 'filas local_tournament',
    expected: 13,
    sql: "SELECT COUNT(*) AS n FROM point_transactions WHERE source_type = 'local_tournament'",
  },
  {
    label: 'filas manual',
    expected: 0,
    sql: "SELECT COUNT(*) AS n FROM point_transactions WHERE source_type = 'manual'",
  },
  {
    label: 'suma transacciones manual',
    expected: 0,
    sql: "SELECT COALESCE(SUM(points), 0) AS n FROM point_transactions WHERE source_type = 'manual'",
  },
  {
    label: 'suma season_participants.points',
    expected: 55,
    sql: 'SELECT COALESCE(SUM(points), 0) AS n FROM season_participants',
  },
  {
    label: 'suma tournament_participants.points_earned',
    expected: 78,
    sql: 'SELECT COALESCE(SUM(points_earned), 0) AS n FROM tournament_participants',
  },
  {
    label: 'jugadores con local_points distinto de transacciones local_tournament',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM players p
      WHERE p.local_points != COALESCE((
        SELECT SUM(points) FROM point_transactions t
        WHERE t.player_id = p.id AND t.source_type = 'local_tournament'
      ), 0)`,
  },
  {
    label: 'jugadores con league_points distinto de transacciones league',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM players p
      WHERE p.league_points != COALESCE((
        SELECT SUM(points) FROM point_transactions t
        WHERE t.player_id = p.id AND t.source_type = 'league'
      ), 0)`,
  },
  {
    label: 'jugadores con league_points distinto de season_participants',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM players p
      WHERE p.league_points != COALESCE((
        SELECT SUM(points) FROM season_participants sp
        WHERE sp.player_id = p.id
      ), 0)`,
  },
  {
    label: 'decks con player_id inexistente',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM decks d
      LEFT JOIN players p ON p.id = d.player_id
      WHERE p.id IS NULL`,
  },
  {
    label: 'tournament_participants con torneo o jugador inexistente',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM tournament_participants tp
      LEFT JOIN tournaments t ON t.id = tp.tournament_id
      LEFT JOIN players p ON p.id = tp.player_id
      WHERE t.id IS NULL OR p.id IS NULL`,
  },
  {
    label: 'matches con torneo inexistente',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM matches m
      LEFT JOIN tournaments t ON t.id = m.tournament_id
      WHERE t.id IS NULL`,
  },
  {
    label: 'league_duels con temporada o jugador inexistente',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM league_duels d
      LEFT JOIN seasons s ON s.id = d.season_id
      LEFT JOIN players a ON a.id = d.player_a_id
      LEFT JOIN players b ON b.id = d.player_b_id
      LEFT JOIN players w ON w.id = d.winner_id
      WHERE s.id IS NULL OR a.id IS NULL OR b.id IS NULL
        OR (d.winner_id IS NOT NULL AND w.id IS NULL)`,
  },
  {
    label: 'point_transactions con player_id inexistente',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM point_transactions t
      LEFT JOIN players p ON p.id = t.player_id
      WHERE p.id IS NULL`,
  },
  {
    label: 'season_participants con temporada o jugador inexistente',
    expected: 0,
    sql: `SELECT COUNT(*) AS n FROM season_participants sp
      LEFT JOIN seasons s ON s.id = sp.season_id
      LEFT JOIN players p ON p.id = sp.player_id
      WHERE s.id IS NULL OR p.id IS NULL`,
  },
  {
    label: 'transacciones league con temporada y sin torneo ni partido',
    expected: 110,
    sql: `SELECT COUNT(*) AS n FROM point_transactions
      WHERE source_type = 'league'
        AND season_id IS NOT NULL
        AND tournament_id IS NULL
        AND match_id IS NULL`,
  },
  {
    label: 'transacciones local_tournament con torneo y sin partido ni temporada',
    expected: 13,
    sql: `SELECT COUNT(*) AS n FROM point_transactions
      WHERE source_type = 'local_tournament'
        AND tournament_id IS NOT NULL
        AND match_id IS NULL
        AND season_id IS NULL`,
  },
  {
    label: 'transacciones migrated con match_id',
    expected: 46,
    sql: "SELECT COUNT(*) AS n FROM point_transactions WHERE source_type = 'migrated' AND match_id IS NOT NULL",
  },
  {
    label: 'transacciones migrated sin match_id',
    expected: 3,
    sql: "SELECT COUNT(*) AS n FROM point_transactions WHERE source_type = 'migrated' AND match_id IS NULL",
  },
  {
    label: 'Torneo casa Cristian',
    expected: 1,
    sql: "SELECT COUNT(*) AS n FROM tournaments WHERE name = 'Torneo casa Cristian'",
  },
  {
    label: 'partido pending Chino vs Juancho en Torneo casa Cristian',
    expected: 1,
    sql: `SELECT COUNT(*) AS n
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      JOIN players a ON a.id = m.team_a_player1
      JOIN players b ON b.id = m.team_b_player1
      WHERE t.name = 'Torneo casa Cristian'
        AND t.status = 'completed'
        AND m.round = 1
        AND m.status = 'pending'
        AND m.winner_side IS NULL
        AND (
          (a.name = 'Chino' AND b.name = 'Juancho')
          OR (a.name = 'Juancho' AND b.name = 'Chino')
        )`,
  },
  {
    label: 'duelos pending de Invierno',
    expected: 28,
    sql: `SELECT COUNT(*) AS n
      FROM league_duels d
      JOIN seasons s ON s.id = d.season_id
      JOIN leagues l ON l.id = s.league_id
      WHERE l.name = 'Liga 133'
        AND s.season_number = 1
        AND s.name = 'Invierno'
        AND d.status = 'pending'`,
  },
  {
    label: 'puntos de Invierno',
    expected: 0,
    sql: `SELECT COALESCE(SUM(sp.points), 0) AS n
      FROM season_participants sp
      JOIN seasons s ON s.id = sp.season_id
      JOIN leagues l ON l.id = s.league_id
      WHERE l.name = 'Liga 133'
        AND s.season_number = 1
        AND s.name = 'Invierno'`,
  },
  {
    label: 'temporada 2 de Liga 133 Simple con name null',
    expected: 1,
    sql: `SELECT COUNT(*) AS n
      FROM seasons s
      JOIN leagues l ON l.id = s.league_id
      WHERE l.name = 'Liga 133 Simple'
        AND s.season_number = 2
        AND s.name IS NULL`,
  },
  {
    label: 'duelos completed de la temporada 2 sin nombre',
    expected: 27,
    sql: `SELECT COUNT(*) AS n
      FROM league_duels d
      JOIN seasons s ON s.id = d.season_id
      JOIN leagues l ON l.id = s.league_id
      WHERE l.name = 'Liga 133 Simple'
        AND s.season_number = 2
        AND s.name IS NULL
        AND d.status = 'completed'`,
  },
  {
    label: 'duelos pending de la temporada 2 sin nombre',
    expected: 1,
    sql: `SELECT COUNT(*) AS n
      FROM league_duels d
      JOIN seasons s ON s.id = d.season_id
      JOIN leagues l ON l.id = s.league_id
      WHERE l.name = 'Liga 133 Simple'
        AND s.season_number = 2
        AND s.name IS NULL
        AND d.status = 'pending'`,
  },
  {
    label: 'puntos de la temporada 2 sin nombre',
    expected: 27,
    sql: `SELECT COALESCE(SUM(sp.points), 0) AS n
      FROM season_participants sp
      JOIN seasons s ON s.id = sp.season_id
      JOIN leagues l ON l.id = s.league_id
      WHERE l.name = 'Liga 133 Simple'
        AND s.season_number = 2
        AND s.name IS NULL`,
  },
  {
    label: 'partidos con winner_games y loser_games null',
    expected: 24,
    sql: 'SELECT COUNT(*) AS n FROM matches WHERE winner_games IS NULL AND loser_games IS NULL',
  },
  {
    label: 'mazos con card_list []',
    expected: 2,
    sql: "SELECT COUNT(*) AS n FROM decks WHERE card_list = '[]'",
  },
];

type PlayerRow = {
  name: string;
  total_points: number;
  local_points: number;
  league_points: number;
  transactions: number;
};

export function verifyDatabase(db: Database.Database): VerificationCheck[] {
  const checks: VerificationCheck[] = SCALAR_CHECKS.map((check) => ({
    label: check.label,
    expected: check.expected,
    actual: scalar(db, check.sql),
  }));

  checks.push({
    label: 'Torneo casa Cristian status',
    expected: 'completed',
    actual: text(db, "SELECT status AS value FROM tournaments WHERE name = 'Torneo casa Cristian'"),
  });

  const players = db
    .prepare(
      `SELECT
         name,
         total_points,
         local_points,
         league_points,
         (SELECT COUNT(*) FROM point_transactions t WHERE t.player_id = players.id) AS transactions
       FROM players`,
    )
    .all() as PlayerRow[];
  const byName = new Map(players.map((player) => [player.name, player]));
  const expectedNames = new Set<string>(EXPECTED_PLAYERS.map((player) => player.name));

  for (const expected of EXPECTED_PLAYERS) {
    const player = byName.get(expected.name);
    checks.push(
      { label: `${expected.name} total_points`, expected: expected.total, actual: player?.total_points ?? 'ausente' },
      { label: `${expected.name} local_points`, expected: expected.local, actual: player?.local_points ?? 'ausente' },
      { label: `${expected.name} league_points`, expected: expected.league, actual: player?.league_points ?? 'ausente' },
      {
        label: `${expected.name} transacciones`,
        expected: expected.transactions,
        actual: player?.transactions ?? 'ausente',
      },
    );
  }

  checks.push({
    label: 'jugadores fuera del inventario',
    expected: 0,
    actual: players.filter((player) => !expectedNames.has(player.name)).length,
  });

  return checks;
}

export function hasVerificationFailures(checks: readonly VerificationCheck[]): boolean {
  return checks.some((check) => check.actual !== check.expected);
}

export function verificationExitCode(checks: readonly VerificationCheck[]): number {
  return hasVerificationFailures(checks) ? 1 : 0;
}

export function formatReport(checks: readonly VerificationCheck[]): string {
  const lines = checks.map((check) => {
    const mark = check.actual === check.expected ? 'OK' : 'FALLO';
    return `${mark}  ${check.label}  esperado ${check.expected}  obtenido ${check.actual}`;
  });
  const failed = checks.filter((check) => check.actual !== check.expected).length;
  const summary =
    failed === 0
      ? `${checks.length} controles OK`
      : `${failed} ${failed === 1 ? 'control falló' : 'controles fallaron'}`;
  return `${lines.join('\n')}\n${summary}\n`;
}

export function colorizeReport(report: string, enabled = Boolean(process.stdout.isTTY)): string {
  if (!enabled) return report;
  return report.replace(/^OK/gm, '\x1b[32mOK\x1b[0m').replace(/^FALLO/gm, '\x1b[31mFALLO\x1b[0m');
}

function scalar(db: Database.Database, sql: string): number {
  const row = db.prepare(sql).get() as { n: number | null };
  return Number(row.n ?? 0);
}

function text(db: Database.Database, sql: string): string {
  const row = db.prepare(sql).get() as { value: string | null } | undefined;
  if (!row || row.value == null) return 'ausente';
  return row.value;
}
