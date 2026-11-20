import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { hash } from 'bcryptjs';
import type { Hono } from 'hono';
import type Database from 'better-sqlite3';
import { createApp } from './app.ts';
import { bootstrapAdmin } from './auth.ts';
import { openDatabase } from './db.ts';
import { registerLeagueDuelResult } from './mutations.ts';

const SECRET = 'test-session-secret-32-characters!';
const EMAIL = 'admin@example.com';
const PASSWORD = 'clave-correcta';
const NOW = '2026-11-20T15:00:00.000Z';

let passwordHash = '';

test.before(async () => {
  passwordHash = await hash(PASSWORD, 12);
});

function withApp(fn: (ctx: { db: Database.Database; app: Hono }) => Promise<void> | void): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-writes-'));
  const db = openDatabase(path.join(dir, 'ygo.sqlite'));
  const app = createApp(db, { sessionSecret: SECRET });
  return Promise.resolve(fn({ db, app })).finally(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

async function login(app: Hono): Promise<string> {
  const response = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  assert.equal(response.status, 200);
  const pair = response.headers.getSetCookie().map((header) => header.split(';')[0] ?? '').find((value) => value.startsWith('session='));
  assert.ok(pair);
  return pair;
}

function authed(app: Hono, cookie: string, method: string, url: string, body?: unknown): Promise<Response> {
  return Promise.resolve(app.request(url, {
    method,
    headers: {
      cookie,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
}

function snapshot(db: Database.Database) {
  return {
    players: db.prepare('SELECT id, total_points, local_points, league_points FROM players ORDER BY id').all(),
    participants: db.prepare('SELECT season_id, player_id, points, wins, losses FROM season_participants ORDER BY player_id').all(),
    duels: db.prepare('SELECT id, status, winner_id, winner_games, loser_games FROM league_duels ORDER BY id').all(),
    transactions: db.prepare('SELECT player_id, points, source_type, reason FROM point_transactions ORDER BY player_id, source_type').all(),
  };
}

function insertPlayer(db: Database.Database, id: string, name: string, points = { total: 4, local: 1, league: 3 }): void {
  db.prepare(
    `INSERT INTO players (id, name, photo_url, total_points, local_points, league_points, created_at)
     VALUES (?, ?, '', ?, ?, ?, ?)`,
  ).run(id, name, points.total, points.local, points.league, NOW);
}

test('sin cookie una escritura responde 401 y no toca la base', async () => {
  await withApp(async ({ db, app }) => {
    const response = await app.request('/api/players', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Nadie' }),
    });
    assert.equal(response.status, 401);
    const count = db.prepare('SELECT COUNT(*) AS n FROM players').get() as { n: number };
    assert.equal(count.n, 0);
  });
});

test('una transacción que falla después de actualizar al jugador deja el sqlite igual', async () => {
  await withApp(async ({ db }) => {
    insertPlayer(db, 'ana', 'Ana');
    insertPlayer(db, 'bao', 'Bao');
    db.prepare(
      `INSERT INTO leagues (id, name, description, status, created_at) VALUES ('liga', 'Liga', NULL, 'active', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO seasons (
         id, league_id, season_number, name, match_format, status, started_at, ended_at, created_at
       ) VALUES ('temp', 'liga', 1, NULL, 'best-of-1', 'in_progress', '2026-11-20', NULL, ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO season_participants (season_id, player_id, points, wins, losses, joined_at) VALUES ('temp', 'ana', 0, 0, 0, ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO season_participants (season_id, player_id, points, wins, losses, joined_at) VALUES ('temp', 'bao', 0, 0, 0, ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO league_duels (
         id, season_id, player_a_id, player_b_id, winner_id, winner_games, loser_games, status, played_at, created_at
       ) VALUES ('duelo', 'temp', 'ana', 'bao', NULL, NULL, NULL, 'pending', NULL, ?)`,
    ).run(NOW);

    const before = snapshot(db);
    assert.throws(
      () => registerLeagueDuelResult(db, 'duelo', { winnerId: 'ana', winnerGames: 1, loserGames: 0 }, {
        afterPlayerUpdate() {
          throw new Error('fallo a mitad');
        },
      }),
      /fallo a mitad/,
    );
    assert.deepEqual(snapshot(db), before);
  });
});

test('registra un duelo de liga y rechaza el marcador inválido sin escribir', async () => {
  await withApp(async ({ db, app }) => {
    bootstrapAdmin(db, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD_HASH: passwordHash });
    const cookie = await login(app);
    const ana = await authed(app, cookie, 'POST', '/api/players', { name: 'Ana', photo_url: '' });
    const bao = await authed(app, cookie, 'POST', '/api/players', { name: 'Bao', photo_url: '' });
    assert.equal(ana.status, 200);
    assert.equal(bao.status, 200);
    const anaId = ((await ana.json()) as { id: string }).id;
    const baoId = ((await bao.json()) as { id: string }).id;

    const league = await authed(app, cookie, 'POST', '/api/leagues', { name: 'Prueba', description: null });
    assert.equal(league.status, 200);
    const leagueId = ((await league.json()) as { id: string }).id;
    const season = await authed(app, cookie, 'POST', `/api/leagues/${leagueId}/seasons`, {
      season_number: 1,
      name: null,
      match_format: 'best-of-1',
      started_at: '2026-11-20',
    });
    assert.equal(season.status, 200);
    const seasonId = ((await season.json()) as { id: string }).id;
    const duplicate = await authed(app, cookie, 'POST', `/api/leagues/${leagueId}/seasons`, {
      season_number: 1,
      name: null,
      match_format: 'best-of-1',
    });
    assert.equal(duplicate.status, 409);

    assert.equal((await authed(app, cookie, 'POST', `/api/seasons/${seasonId}/participants`, { player_id: anaId })).status, 200);
    const added = await authed(app, cookie, 'POST', `/api/seasons/${seasonId}/participants`, { player_id: baoId });
    assert.equal(added.status, 200);
    const duelId = ((await added.json()) as { duels: Array<{ id: string }> }).duels[0]?.id;
    assert.ok(duelId);

    const same = await authed(app, cookie, 'POST', `/api/seasons/${seasonId}/duels`, {
      player_a_id: anaId,
      player_b_id: anaId,
    });
    assert.equal(same.status, 400);
    const beforeInvalid = snapshot(db);

    const invalid = await authed(app, cookie, 'POST', `/api/league-duels/${duelId}/result`, {
      winner_id: anaId,
      winner_games: 3,
      loser_games: 0,
    });
    assert.equal(invalid.status, 400);
    assert.deepEqual(snapshot(db), beforeInvalid);

    const recorded = await authed(app, cookie, 'POST', `/api/league-duels/${duelId}/result`, {
      winner_id: anaId,
      winner_games: 1,
      loser_games: 0,
    });
    assert.equal(recorded.status, 200);
    const body = (await recorded.json()) as {
      duel: { status: string };
      transactions: Array<{ source_type: string; points: number; player_id: string }>;
    };
    assert.equal(body.duel.status, 'completed');
    assert.deepEqual(body.transactions.map((tx) => tx.source_type), ['league', 'league']);

    const anaRow = db.prepare('SELECT total_points, local_points, league_points FROM players WHERE id = ?').get(anaId) as {
      total_points: number;
      local_points: number;
      league_points: number;
    };
    const baoRow = db.prepare('SELECT total_points, local_points, league_points FROM players WHERE id = ?').get(baoId) as {
      total_points: number;
      local_points: number;
      league_points: number;
    };
    assert.deepEqual(anaRow, { total_points: 1, local_points: 0, league_points: 1 });
    assert.deepEqual(baoRow, { total_points: 0, local_points: 0, league_points: 0 });

    const again = await authed(app, cookie, 'POST', `/api/league-duels/${duelId}/result`, {
      winner_id: baoId,
      winner_games: 1,
      loser_games: 0,
    });
    assert.equal(again.status, 400);
    assert.deepEqual(
      db.prepare('SELECT total_points, league_points FROM players WHERE id = ?').get(anaId),
      { total_points: 1, league_points: 1 },
    );
  });
});

test('registra y revierte un partido sin tocar una transacción migrated', async () => {
  await withApp(async ({ db, app }) => {
    bootstrapAdmin(db, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD_HASH: passwordHash });
    const cookie = await login(app);
    insertPlayer(db, 'ana', 'Ana', { total: 5, local: 5, league: 0 });
    insertPlayer(db, 'bao', 'Bao', { total: 5, local: 5, league: 0 });

    const created = await authed(app, cookie, 'POST', '/api/tournaments', {
      name: 'Local',
      format: 'best-of-3',
      competition_mode: 'rounds',
      event_date: '2026-11-20',
    });
    assert.equal(created.status, 200);
    const tournamentId = ((await created.json()) as { id: string }).id;
    assert.equal((await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/participants`, { player_id: 'ana', deck_id: null })).status, 200);
    assert.equal((await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/participants`, { player_id: 'bao', deck_id: null })).status, 200);
    const duplicate = await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/participants`, { player_id: 'ana', deck_id: null });
    assert.equal(duplicate.status, 409);

    const matchResponse = await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/matches`, {
      round: 1,
      team_a_player1: 'ana',
      team_b_player1: 'bao',
    });
    assert.equal(matchResponse.status, 200);
    const matchId = ((await matchResponse.json()) as { id: string }).id;

    const missing = await authed(app, cookie, 'POST', '/api/matches/no-esta/revert');
    assert.equal(missing.status, 404);

    const recorded = await authed(app, cookie, 'POST', `/api/matches/${matchId}/result`, {
      games: [
        { duel_number: 1, winner_side: 'a' },
        { duel_number: 2, winner_side: 'b' },
        { duel_number: 3, winner_side: 'a' },
      ],
    });
    assert.equal(recorded.status, 200);
    const anaAfter = db.prepare('SELECT total_points, local_points, league_points FROM players WHERE id = ?').get('ana') as {
      total_points: number;
      local_points: number;
      league_points: number;
    };
    const baoAfter = db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get('bao') as {
      total_points: number;
      local_points: number;
    };
    assert.deepEqual(anaAfter, { total_points: 7, local_points: 7, league_points: 0 });
    assert.deepEqual(baoAfter, { total_points: 6, local_points: 6 });
    const reasons = db.prepare(
      `SELECT reason, points, source_type FROM point_transactions WHERE match_id = ? ORDER BY points DESC`,
    ).all(matchId) as Array<{ reason: string; points: number; source_type: string }>;
    assert.deepEqual(reasons, [
      { reason: 'Victoria — Ronda 1', points: 2, source_type: 'local_tournament' },
      { reason: 'Derrota — Ronda 1', points: 1, source_type: 'local_tournament' },
    ]);

    db.prepare(
      `INSERT INTO point_transactions (
         id, player_id, tournament_id, season_id, match_id, points, reason, source_type, created_at
       ) VALUES ('mig', 'ana', ?, NULL, ?, 9, 'Histórica', 'migrated', ?)`,
    ).run(tournamentId, matchId, NOW);

    const reverted = await authed(app, cookie, 'POST', `/api/matches/${matchId}/revert`);
    assert.equal(reverted.status, 200);
    assert.equal(((await reverted.json()) as { status: string }).status, 'pending');
    assert.deepEqual(
      db.prepare('SELECT total_points, local_points, league_points FROM players WHERE id = ?').get('ana'),
      { total_points: 5, local_points: 5, league_points: 0 },
    );
    assert.deepEqual(
      db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get('bao'),
      { total_points: 5, local_points: 5 },
    );
    const left = db.prepare('SELECT id, source_type, points FROM point_transactions ORDER BY id').all() as Array<{
      id: string;
      source_type: string;
      points: number;
    }>;
    assert.deepEqual(left, [{ id: 'mig', source_type: 'migrated', points: 9 }]);
    const duels = db.prepare('SELECT COUNT(*) AS n FROM match_duels WHERE match_id = ?').get(matchId) as { n: number };
    assert.equal(duels.n, 0);

    const manual = await authed(app, cookie, 'POST', '/api/players/ana/point-adjustments', { points: -2, reason: 'Ajuste' });
    assert.equal(manual.status, 200);
    assert.deepEqual(
      db.prepare('SELECT total_points, local_points, league_points FROM players WHERE id = ?').get('ana'),
      { total_points: 3, local_points: 5, league_points: 0 },
    );
    const manualTx = db.prepare(`SELECT source_type FROM point_transactions WHERE source_type = 'manual'`).get() as { source_type: string };
    assert.equal(manualTx.source_type, 'manual');
  });
});

test('el resultado de eliminación suma puntos locales y avanza el cruce', async () => {
  await withApp(async ({ db, app }) => {
    bootstrapAdmin(db, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD_HASH: passwordHash });
    const cookie = await login(app);
    insertPlayer(db, 'ana', 'Ana', { total: 0, local: 0, league: 0 });
    insertPlayer(db, 'bao', 'Bao', { total: 0, local: 0, league: 0 });
    const created = await authed(app, cookie, 'POST', '/api/tournaments', {
      name: 'Copa',
      format: '1v1',
      competition_mode: 'elimination',
      event_date: '2026-11-20',
    });
    const tournamentId = ((await created.json()) as { id: string }).id;
    await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/participants`, { player_id: 'ana', deck_id: null });
    await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/participants`, { player_id: 'bao', deck_id: null });
    const bracket = await authed(app, cookie, 'POST', `/api/tournaments/${tournamentId}/bracket`, {
      matches: [
        { round: 1, position: 1, player_a_id: 'ana', player_b_id: 'bao', is_bye: false },
      ],
    });
    assert.equal(bracket.status, 200);
    const matchId = ((await bracket.json()) as Array<{ id: string }>)[0]?.id;
    assert.ok(matchId);
    const result = await authed(app, cookie, 'POST', `/api/bracket-matches/${matchId}/result`, { winner_id: 'ana' });
    assert.equal(result.status, 200);
    assert.deepEqual(
      db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get('ana'),
      { total_points: 1, local_points: 1 },
    );
    assert.deepEqual(
      db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get('bao'),
      { total_points: 0, local_points: 0 },
    );
    const part = db.prepare('SELECT wins, losses, points_earned FROM tournament_participants WHERE player_id = ?').get('bao') as {
      wins: number;
      losses: number;
      points_earned: number;
    };
    assert.deepEqual(part, { wins: 0, losses: 1, points_earned: 0 });
    const loserTx = db.prepare(`SELECT COUNT(*) AS n FROM point_transactions WHERE player_id = 'bao'`).get() as { n: number };
    assert.equal(loserTx.n, 0);
  });
});
