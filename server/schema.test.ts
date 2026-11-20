import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type Database from 'better-sqlite3';
import { openDatabase } from './db.ts';

const DOMAIN_TABLES = [
  'admins',
  'bracket_matches',
  'day_session_players',
  'day_sessions',
  'decks',
  'league_duel_games',
  'league_duels',
  'leagues',
  'match_duels',
  'matches',
  'players',
  'point_transactions',
  'season_participants',
  'seasons',
  'sessions',
  'tournament_participants',
  'tournaments',
];

const INDEXES = [
  'idx_bracket_matches_tournament_id',
  'idx_day_sessions_season_id',
  'idx_decks_player_id',
  'idx_league_duels_players',
  'idx_league_duels_season_id',
  'idx_match_duels_match_id',
  'idx_matches_round',
  'idx_matches_tournament_id',
  'idx_point_transactions_match_id',
  'idx_point_transactions_player_id',
  'idx_point_transactions_source_type',
  'idx_point_transactions_tournament_id',
  'idx_season_participants_season_id',
  'idx_seasons_league_id',
  'idx_tournament_participants_player_id',
  'idx_tournament_participants_tournament_id',
  'idx_tournaments_event_date',
];

const NOW = '2026-11-20T15:00:00.000Z';

function withDatabase(fn: (db: Database.Database) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-schema-'));
  const filePath = path.join(dir, 'ygo.sqlite');
  const db = openDatabase(filePath);
  try {
    fn(db);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('crea las 17 tablas vacías, con foreign_keys, y se puede abrir dos veces', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-schema-'));
  const filePath = path.join(dir, 'ygo.sqlite');
  try {
    const first = openDatabase(filePath);
    first.close();
    const db = openDatabase(filePath);

    const tables = db
      .prepare(
        `SELECT name
         FROM sqlite_master
         WHERE type = 'table'
           AND name NOT LIKE 'sqlite_%'
           AND name != 'schema_migrations'
         ORDER BY name`,
      )
      .all() as Array<{ name: string }>;
    assert.deepEqual(
      tables.map((table) => table.name),
      DOMAIN_TABLES,
    );

    const indexes = db
      .prepare(
        `SELECT name
         FROM sqlite_master
         WHERE type = 'index'
           AND name LIKE 'idx_%'
         ORDER BY name`,
      )
      .all() as Array<{ name: string }>;
    assert.deepEqual(
      indexes.map((index) => index.name),
      INDEXES,
    );

    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    assert.equal(db.pragma('journal_mode', { simple: true }), 'wal');
    assert.equal(db.pragma('busy_timeout', { simple: true }), 5000);

    const migrations = db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get() as { n: number };
    assert.equal(migrations.n, 2);

    let rows = 0;
    for (const table of DOMAIN_TABLES) {
      const count = db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get() as { n: number };
      rows += count.n;
    }
    assert.equal(rows, 0);

    db.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rechaza una segunda temporada con el mismo número en la liga', () => {
  withDatabase((db) => {
    db.prepare('INSERT INTO leagues (id, name, created_at) VALUES (?, ?, ?)').run('league-1', 'Liga 133', NOW);
    db.prepare(
      'INSERT INTO seasons (id, league_id, season_number, started_at, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run('season-1', 'league-1', 1, '2026-11-20', NOW);

    assert.throws(
      () => {
        db.prepare(
          'INSERT INTO seasons (id, league_id, season_number, started_at, created_at) VALUES (?, ?, ?, ?, ?)',
        ).run('season-2', 'league-1', 1, '2026-11-20', NOW);
      },
      (error: unknown) => {
        const sqliteError = error as { code?: string; message?: string };
        assert.ok(
          sqliteError.code === 'SQLITE_CONSTRAINT_UNIQUE' || sqliteError.code === 'SQLITE_CONSTRAINT',
          sqliteError.code ?? 'sin código SQLite',
        );
        assert.match(sqliteError.message ?? '', /UNIQUE/i);
        return true;
      },
    );

    const seasons = db.prepare('SELECT COUNT(*) AS n FROM seasons').get() as { n: number };
    assert.equal(seasons.n, 1);
  });
});

test('borrar un jugador borra sus mazos', () => {
  withDatabase((db) => {
    db.prepare('INSERT INTO players (id, name, created_at) VALUES (?, ?, ?)').run('player-1', 'Chino', NOW);
    db.prepare('INSERT INTO decks (id, player_id, name, created_at) VALUES (?, ?, ?, ?)').run(
      'deck-1',
      'player-1',
      'Dark Magician',
      NOW,
    );

    const deleted = db.prepare('DELETE FROM players WHERE id = ?').run('player-1');
    assert.equal(deleted.changes, 1);

    const decks = db.prepare('SELECT COUNT(*) AS n FROM decks').get() as { n: number };
    const players = db.prepare('SELECT COUNT(*) AS n FROM players').get() as { n: number };
    assert.equal(decks.n, 0);
    assert.equal(players.n, 0);
  });
});
