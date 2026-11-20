import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type Database from 'better-sqlite3';
import { openDatabase } from './db.ts';
import { DOMAIN_TABLES } from './domain-tables.ts';
import { exportDomainTables } from './export-data.ts';
import { loadExport, normalizeCell } from './load-export.ts';
import {
  colorizeReport,
  formatReport,
  hasVerificationFailures,
  verificationExitCode,
  verifyDatabase,
} from './verify-export.ts';

const NOW = '2026-05-22T15:00:00.000Z';

const ROSTER = [
  { name: 'Chino', total: 15, local: 6, league: 9, localParts: [3, 3], wins: 9, losses: 6, migrated: 6, seasonOne: 4, seasonTwo: 5 },
  { name: 'Facu', total: 14, local: 3, league: 11, localParts: [3], wins: 11, losses: 4, migrated: 3, seasonOne: 6, seasonTwo: 5 },
  { name: 'Marcos', total: 14, local: 3, league: 11, localParts: [3], wins: 11, losses: 6, migrated: 6, seasonOne: 6, seasonTwo: 5 },
  { name: 'Dary', total: 11, local: 4, league: 7, localParts: [2, 2], wins: 7, losses: 7, migrated: 7, seasonOne: 4, seasonTwo: 3 },
  { name: 'Cristian', total: 8, local: 3, league: 5, localParts: [3], wins: 5, losses: 9, migrated: 8, seasonOne: 2, seasonTwo: 3 },
  { name: 'Juancho', total: 8, local: 3, league: 5, localParts: [1, 1, 1], wins: 5, losses: 8, migrated: 7, seasonOne: 3, seasonTwo: 2 },
  { name: 'Alci', total: 6, local: 2, league: 4, localParts: [2], wins: 4, losses: 7, migrated: 6, seasonOne: 2, seasonTwo: 2 },
  { name: 'Joaquin', total: 5, local: 2, league: 3, localParts: [1, 1], wins: 3, losses: 8, migrated: 6, seasonOne: 1, seasonTwo: 2 },
] as const;

function withDatabase(fn: (db: Database.Database, dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-transfer-'));
  const db = openDatabase(path.join(dir, 'ygo.sqlite'));
  try {
    fn(db, dir);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writeExport(dir: string, rowsByTable: Partial<Record<string, unknown[]>>): void {
  fs.mkdirSync(dir, { recursive: true });
  for (const table of DOMAIN_TABLES) {
    fs.writeFileSync(path.join(dir, `${table.name}.json`), JSON.stringify(rowsByTable[table.name] ?? []), 'utf8');
  }
}

function complete(tableName: string, values: Record<string, unknown>): Record<string, unknown> {
  const table = DOMAIN_TABLES.find((item) => item.name === tableName);
  if (!table) throw new Error(tableName);
  const row: Record<string, unknown> = {};
  for (const column of table.columns) {
    if (!Object.prototype.hasOwnProperty.call(values, column.name)) {
      throw new Error(`falta ${tableName}.${column.name}`);
    }
    row[column.name] = values[column.name];
  }
  return row;
}

function insertAdmin(db: Database.Database): void {
  db.prepare('INSERT INTO admins (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    'admin-1',
    'admin@example.com',
    'hash',
    NOW,
  );
}

function writeCensus(dir: string): void {
  const playerId = (name: string) => `player-${name}`;
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < ROSTER.length; i += 1) {
    for (let j = i + 1; j < ROSTER.length; j += 1) pairs.push([i, j]);
  }

  const players = ROSTER.map((player) =>
    complete('players', {
      id: playerId(player.name),
      name: player.name,
      photo_url: '',
      total_points: player.total,
      local_points: player.local,
      league_points: player.league,
      created_at: NOW,
    }),
  );

  const decks = [
    complete('decks', {
      id: 'deck-chino',
      player_id: playerId('Chino'),
      name: 'Dark Magician',
      archetype: 'Dark Magician',
      card_list: [],
      created_at: NOW,
    }),
    complete('decks', {
      id: 'deck-dary',
      player_id: playerId('Dary'),
      name: 'Blue Eyes',
      archetype: 'Blue Eyes',
      card_list: '[]',
      created_at: NOW,
    }),
  ];

  const tournaments = [
    ['tournament-dary', 'Torneo cumple Dary', 4],
    ['tournament-cristian', 'Torneo casa Cristian', 1],
    ['tournament-cristian-2', 'Torneo casa Cristian 2', 3],
  ].map(([id, name, round]) =>
    complete('tournaments', {
      id,
      name,
      format: '1v1',
      tournament_type: 'local',
      competition_mode: 'rounds',
      status: 'completed',
      current_round: round,
      event_date: '2026-05-24',
      created_at: NOW,
    }),
  );

  const participantGroups: Array<[string, number[]]> = [
    ['tournament-dary', ROSTER.map((_, index) => index)],
    ['tournament-cristian', [0, 5, 1, 2]],
    ['tournament-cristian-2', [0, 1, 2, 3, 4]],
  ];
  const participants = participantGroups.flatMap(([tournamentId, indexes]) =>
    indexes.map((index, position) =>
      complete('tournament_participants', {
        id: `tp-${tournamentId}-${index}`,
        tournament_id: tournamentId,
        player_id: playerId(ROSTER[index].name),
        deck_id: null,
        points_earned: tournamentId === 'tournament-dary' && position === 0 ? 78 : 0,
        wins: 0,
        losses: 0,
        ties: 0,
      }),
    ),
  );

  const matches = [
    complete('matches', {
      id: 'match-pending',
      tournament_id: 'tournament-cristian',
      round: 1,
      team_a_player1: playerId('Chino'),
      team_a_player2: null,
      team_b_player1: playerId('Juancho'),
      team_b_player2: null,
      winner_side: null,
      winner_games: null,
      loser_games: null,
      status: 'pending',
      created_at: NOW,
    }),
    ...Array.from({ length: 23 }, (_, index) =>
      complete('matches', {
        id: `match-${index}`,
        tournament_id: 'tournament-dary',
        round: 1,
        team_a_player1: playerId('Chino'),
        team_a_player2: null,
        team_b_player1: playerId('Facu'),
        team_b_player2: null,
        winner_side: 'a',
        winner_games: null,
        loser_games: null,
        status: 'completed',
        created_at: NOW,
      }),
    ),
  ];

  const leagues = [
    complete('leagues', {
      id: 'league-133',
      name: 'Liga 133',
      description: null,
      status: 'active',
      created_at: NOW,
    }),
    complete('leagues', {
      id: 'league-simple',
      name: 'Liga 133 Simple',
      description: null,
      status: 'active',
      created_at: NOW,
    }),
  ];

  const seasons = [
    complete('seasons', {
      id: 'season-invierno',
      league_id: 'league-133',
      season_number: 1,
      name: 'Invierno',
      match_format: 'best-of-3',
      status: 'in_progress',
      started_at: '2026-05-26',
      ended_at: null,
      created_at: NOW,
    }),
    complete('seasons', {
      id: 'season-simple-1',
      league_id: 'league-simple',
      season_number: 1,
      name: 'Liga 133 Simple',
      match_format: 'best-of-1',
      status: 'in_progress',
      started_at: '2026-06-25',
      ended_at: null,
      created_at: NOW,
    }),
    complete('seasons', {
      id: 'season-simple-2',
      league_id: 'league-simple',
      season_number: 2,
      name: null,
      match_format: 'best-of-1',
      status: 'in_progress',
      started_at: '2026-07-19',
      ended_at: null,
      created_at: NOW,
    }),
  ];

  const seasonRows = (seasonId: string, pointsOf: (player: (typeof ROSTER)[number]) => number) =>
    ROSTER.map((player) =>
      complete('season_participants', {
        season_id: seasonId,
        player_id: playerId(player.name),
        points: pointsOf(player),
        wins: pointsOf(player),
        losses: 0,
        joined_at: NOW,
      }),
    );
  const seasonParticipants = [
    ...seasonRows('season-invierno', () => 0),
    ...seasonRows('season-simple-1', (player) => player.seasonOne),
    ...seasonRows('season-simple-2', (player) => player.seasonTwo),
  ];

  const duels = [
    ['season-invierno', 'pending'],
    ['season-simple-1', 'completed'],
    ['season-simple-2', 'mixed'],
  ].flatMap(([seasonId, mode]) =>
    pairs.map(([left, right], index) => {
      const pending = mode === 'pending' || (mode === 'mixed' && index === pairs.length - 1);
      return complete('league_duels', {
        id: `duel-${seasonId}-${index}`,
        season_id: seasonId,
        player_a_id: playerId(ROSTER[left].name),
        player_b_id: playerId(ROSTER[right].name),
        winner_id: pending ? null : playerId(ROSTER[left].name),
        winner_games: null,
        loser_games: null,
        status: pending ? 'pending' : 'completed',
        played_at: pending ? null : '2026-10-24',
        created_at: NOW,
      });
    }),
  );

  const transactions: Array<Record<string, unknown>> = [];
  let sequence = 0;
  const pushTransaction = (values: Record<string, unknown>) => {
    sequence += 1;
    transactions.push(
      complete('point_transactions', {
        id: `tx-${sequence}`,
        tournament_id: null,
        match_id: null,
        season_id: null,
        reason: 'fixture',
        created_at: NOW,
        ...values,
      }),
    );
  };

  let threesLeft = 26;
  let withoutMatchLeft = 3;
  for (const player of ROSTER) {
    for (const points of player.localParts) {
      pushTransaction({
        player_id: playerId(player.name),
        tournament_id: 'tournament-cristian',
        points,
        source_type: 'local_tournament',
      });
    }
    for (let index = 0; index < player.wins; index += 1) {
      pushTransaction({
        player_id: playerId(player.name),
        season_id: 'season-simple-1',
        points: 1,
        source_type: 'league',
      });
    }
    for (let index = 0; index < player.losses; index += 1) {
      pushTransaction({
        player_id: playerId(player.name),
        season_id: 'season-simple-1',
        points: 0,
        source_type: 'league',
      });
    }
    for (let index = 0; index < player.migrated; index += 1) {
      const points = threesLeft > 0 ? 3 : 0;
      if (points === 3) threesLeft -= 1;
      const withMatch = withoutMatchLeft === 0;
      if (!withMatch) withoutMatchLeft -= 1;
      pushTransaction({
        player_id: playerId(player.name),
        match_id: withMatch ? 'match-pending' : null,
        points,
        source_type: 'migrated',
      });
    }
  }

  assert.equal(participants.length, 17);
  assert.equal(matches.length, 24);
  assert.equal(duels.length, 84);
  assert.equal(transactions.length, 172);

  writeExport(dir, {
    players,
    decks,
    tournaments,
    tournament_participants: participants,
    matches,
    leagues,
    seasons,
    season_participants: seasonParticipants,
    league_duels: duels,
    point_transactions: transactions,
  });
}

test('normaliza timestamptz, fechas, booleanos y JSON', () => {
  assert.match(
    String(normalizeCell({ name: 'created_at', kind: 'timestamp' }, '2026-05-22 15:43:13.181314+00', 'created_at')),
    /^2026-05-22T15:43:13\.\d{3}Z$/,
  );
  assert.match(
    String(
      normalizeCell({ name: 'created_at', kind: 'timestamp' }, '2026-05-22T15:46:47.498642+00:00', 'created_at'),
    ),
    /^2026-05-22T15:46:47\.\d{3}Z$/,
  );
  assert.equal(
    normalizeCell({ name: 'created_at', kind: 'timestamp' }, '2026-05-22T15:43:13.181Z', 'created_at'),
    '2026-05-22T15:43:13.181Z',
  );
  assert.equal(normalizeCell({ name: 'event_date', kind: 'date' }, '2026-10-24', 'event_date'), '2026-10-24');
  assert.equal(normalizeCell({ name: 'card_list', kind: 'json' }, [], 'card_list'), '[]');
  assert.equal(normalizeCell({ name: 'card_list', kind: 'json' }, ' [ ] ', 'card_list'), '[]');
  assert.equal(normalizeCell({ name: 'is_bye', kind: 'boolean' }, true, 'is_bye'), 1);
  assert.equal(normalizeCell({ name: 'is_bye', kind: 'boolean' }, 'f', 'is_bye'), 0);
  assert.equal(normalizeCell({ name: 'points', kind: 'integer' }, '3', 'points'), 3);
  assert.equal(normalizeCell({ name: 'photo_url', kind: 'text' }, null, 'photo_url'), null);
  assert.throws(() => normalizeCell({ name: 'event_date', kind: 'date' }, '2026-05-24T00:00:00.000Z', 'event_date'));
});

test('conserva UUID y reemplaza el dominio sin tocar admins', () => {
  withDatabase((db, dir) => {
    insertAdmin(db);
    const exportDir = path.join(dir, 'export');
    const playerId = '11111111-1111-4111-8111-111111111111';
    writeExport(exportDir, {
      players: [
        complete('players', {
          id: playerId,
          name: 'Chino',
          photo_url: null,
          total_points: 0,
          local_points: 0,
          league_points: 0,
          created_at: '2026-05-22 15:43:13.181314+00',
        }),
      ],
      decks: [
        complete('decks', {
          id: '55555555-5555-4555-8555-555555555555',
          player_id: playerId,
          name: 'Dark Magician',
          archetype: 'Dark Magician',
          card_list: [],
          created_at: '2026-05-22T15:43:35.436675+00:00',
        }),
      ],
      tournaments: [
        complete('tournaments', {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Torneo de prueba',
          format: '1v1',
          tournament_type: 'local',
          competition_mode: 'rounds',
          status: 'pending',
          current_round: 0,
          event_date: '2026-05-24',
          created_at: NOW,
        }),
      ],
      leagues: [
        complete('leagues', {
          id: '33333333-3333-4333-8333-333333333333',
          name: 'Liga',
          description: null,
          status: 'active',
          created_at: NOW,
        }),
      ],
      seasons: [
        complete('seasons', {
          id: '44444444-4444-4444-8444-444444444444',
          league_id: '33333333-3333-4333-8333-333333333333',
          season_number: 2,
          name: null,
          match_format: 'best-of-1',
          status: 'in_progress',
          started_at: '2026-07-19',
          ended_at: null,
          created_at: NOW,
        }),
      ],
      bracket_matches: [
        complete('bracket_matches', {
          id: '66666666-6666-4666-8666-666666666666',
          tournament_id: '22222222-2222-4222-8222-222222222222',
          round: 1,
          position: 1,
          player_a_id: null,
          player_b_id: null,
          winner_id: null,
          is_bye: true,
          status: 'pending',
        }),
      ],
    });

    const loaded = loadExport(db, exportDir);
    assert.equal(loaded.rows, 6);
    const player = db.prepare('SELECT id, photo_url, created_at FROM players').get() as {
      id: string;
      photo_url: string | null;
      created_at: string;
    };
    assert.equal(player.id, playerId);
    assert.equal(player.photo_url, null);
    assert.match(player.created_at, /^2026-05-22T15:43:13\.\d{3}Z$/);
    assert.equal((db.prepare('SELECT card_list FROM decks').get() as { card_list: string }).card_list, '[]');
    assert.equal((db.prepare('SELECT name, started_at FROM seasons').get() as { name: string | null; started_at: string }).name, null);
    assert.equal((db.prepare('SELECT started_at FROM seasons').get() as { started_at: string }).started_at, '2026-07-19');
    assert.equal((db.prepare('SELECT is_bye FROM bracket_matches').get() as { is_bye: number }).is_bye, 1);

    const replacement = path.join(dir, 'replacement');
    writeExport(replacement, {
      players: [
        complete('players', {
          id: 'segundo',
          name: 'Segundo',
          photo_url: '',
          total_points: 0,
          local_points: 0,
          league_points: 0,
          created_at: NOW,
        }),
      ],
    });
    loadExport(db, replacement);
    assert.equal((db.prepare('SELECT name FROM players').get() as { name: string }).name, 'Segundo');
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM decks').get() as { n: number }).n, 0);
    assert.equal((db.prepare('SELECT email FROM admins').get() as { email: string }).email, 'admin@example.com');
  });
});

test('si una fila falla, la transacción no deja una carga a medias', () => {
  withDatabase((db, dir) => {
    insertAdmin(db);
    db.prepare(
      'INSERT INTO players (id, name, photo_url, total_points, local_points, league_points, created_at) VALUES (?, ?, ?, 0, 0, 0, ?)',
    ).run('previo', 'Previo', '', NOW);
    const exportDir = path.join(dir, 'export');
    writeExport(exportDir, {
      players: [
        complete('players', {
          id: 'nuevo',
          name: 'Nuevo',
          photo_url: '',
          total_points: 0,
          local_points: 0,
          league_points: 0,
          created_at: NOW,
        }),
      ],
      decks: [
        complete('decks', {
          id: 'deck-huerfano',
          player_id: 'nadie',
          name: 'Mazo',
          archetype: '',
          card_list: [],
          created_at: NOW,
        }),
      ],
    });

    assert.throws(() => loadExport(db, exportDir), /FOREIGN KEY/);
    assert.equal((db.prepare("SELECT name FROM players WHERE id = 'previo'").get() as { name: string }).name, 'Previo');
    assert.equal(db.prepare("SELECT id FROM players WHERE id = 'nuevo'").get(), undefined);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM decks').get() as { n: number }).n, 0);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM admins').get() as { n: number }).n, 1);
  });
});

test('el censo del documento 06 cierra y un desvío hace fallar el verificador', () => {
  withDatabase((db, dir) => {
    insertAdmin(db);
    const exportDir = path.join(dir, 'census');
    writeCensus(exportDir);
    loadExport(db, exportDir);
    loadExport(db, exportDir);
    const checks = verifyDatabase(db);
    assert.equal(hasVerificationFailures(checks), false, formatReport(checks));
    assert.equal(verificationExitCode(checks), 0);
    assert.match(formatReport(checks), /controles OK/);

    db.prepare("UPDATE players SET total_points = total_points + 1 WHERE name = 'Chino'").run();
    const failed = verifyDatabase(db);
    assert.equal(verificationExitCode(failed), 1);
    const total = failed.find((check) => check.label === 'suma total_points');
    assert.deepEqual(total, { label: 'suma total_points', expected: 81, actual: 82 });
  });
});

test('una base vacía no pasa el verificador', () => {
  withDatabase((db) => {
    const checks = verifyDatabase(db);
    assert.equal(hasVerificationFailures(checks), true);
    assert.equal(verificationExitCode(checks), 1);
    const players = checks.find((check) => check.label === 'filas players');
    assert.deepEqual(players, { label: 'filas players', expected: 8, actual: 0 });
    const report = formatReport(checks);
    assert.match(report, /FALLO {2}filas players {2}esperado 8 {2}obtenido 0/);
    assert.match(report, /controles fallaron/);
    const escape = String.fromCharCode(27);
    assert.equal(
      colorizeReport('FALLO  filas players\n', true),
      `${escape}[31mFALLO${escape}[0m  filas players\n`,
    );
    assert.equal(colorizeReport('OK  fila\n', false), 'OK  fila\n');
  });
});

test('el export pagina y no escribe archivos si una tabla falla', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-export-'));
  try {
    const seen: string[] = [];
    const written = await exportDomainTables({
      supabaseUrl: 'https://example.supabase.co/',
      apiKey: 'clave-de-prueba',
      outDir: dir,
      pageSize: 2,
      fetchImpl: async (input, init) => {
        const table = new URL(String(input)).pathname.split('/').pop() ?? '';
        const headers = new Headers(init?.headers);
        assert.equal(headers.get('apikey'), 'clave-de-prueba');
        assert.equal(headers.get('authorization'), 'Bearer clave-de-prueba');
        seen.push(`${table}:${headers.get('range')}`);
        if (table === 'players' && headers.get('range') === '0-1') {
          return new Response(JSON.stringify([{ id: '1' }, { id: '2' }]), { status: 200 });
        }
        if (table === 'players' && headers.get('range') === '2-3') {
          return new Response(JSON.stringify([{ id: '3' }]), { status: 200 });
        }
        return new Response('[]', { status: 200 });
      },
    });

    assert.deepEqual(
      written.find((item) => item.table === 'players'),
      { table: 'players', rows: 3 },
    );
    assert.equal(fs.readdirSync(dir).filter((name) => name.endsWith('.json')).length, DOMAIN_TABLES.length);
    const players = JSON.parse(fs.readFileSync(path.join(dir, 'players.json'), 'utf8')) as Array<{ id: string }>;
    assert.deepEqual(players.map((player) => player.id), ['1', '2', '3']);
    assert.ok(seen.includes('players:0-1'));
    assert.ok(seen.includes('decks:0-1'));

    const failedDir = path.join(dir, 'failed');
    await assert.rejects(
      () =>
        exportDomainTables({
          supabaseUrl: 'https://example.supabase.co',
          apiKey: 'clave-de-prueba',
          outDir: failedDir,
          fetchImpl: async (input) => {
            const table = new URL(String(input)).pathname.split('/').pop();
            if (table === 'decks') return new Response('no', { status: 500 });
            return new Response('[]', { status: 200 });
          },
        }),
      /decks/,
    );
    assert.equal(fs.existsSync(failedDir), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
