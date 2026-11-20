import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Hono } from 'hono';
import type Database from 'better-sqlite3';
import { createApp } from './app.ts';
import { openDatabase } from './db.ts';
import { seedMinimal } from './seed.ts';

const SECRET = 'test-session-secret-32-characters!';
const NOW = '2026-11-20T15:00:00.000Z';

function withApp(fn: (ctx: { db: Database.Database; app: Hono }) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ygo-reads-'));
  const db = openDatabase(path.join(dir, 'ygo.sqlite'));
  const app = createApp(db, { sessionSecret: SECRET });
  return fn({ db, app }).finally(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

function insertPlayer(
  db: Database.Database,
  id: string,
  name: string,
  points: { total?: number; local?: number; league?: number } = {},
): void {
  db.prepare(
    `INSERT INTO players (id, name, photo_url, total_points, local_points, league_points, created_at)
     VALUES (?, ?, '', ?, ?, ?, ?)`,
  ).run(id, name, points.total ?? 0, points.local ?? 0, points.league ?? 0, NOW);
}

test('las lecturas vacías responden listas y el detalle inexistente responde 404', async () => {
  await withApp(async ({ app }) => {
    const players = await app.request('/api/players');
    assert.equal(players.status, 200);
    assert.deepEqual(await players.json(), []);
    assert.match(players.headers.get('cache-control') ?? '', /no-store/);

    const dashboard = await app.request('/api/dashboard');
    assert.equal(dashboard.status, 200);
    assert.deepEqual(await dashboard.json(), {
      top_players: [],
      recent_tournaments: [],
      counts: { players: 0, tournaments: 0, active_tournaments: 0 },
      leaders: { global: null, local: null, league: null },
    });

    for (const path of ['/api/players/no-esta', '/api/tournaments/no-esta', '/api/leagues/no-esta', '/api/seasons/no-esta']) {
      const missing = await app.request(path);
      assert.equal(missing.status, 404);
      assert.deepEqual(await missing.json(), { error: 'No encontrado' });
    }

    const write = await app.request('/api/players', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(write.status, 401);
  });
});

test('ordena jugadores por puntos y torneos por fecha', async () => {
  await withApp(async ({ db, app }) => {
    insertPlayer(db, 'p-bajo', 'AAA', { total: 1, local: 1 });
    insertPlayer(db, 'p-alto', 'ZZZ', { total: 5, local: 2, league: 3 });
    insertPlayer(db, 'p-empate', 'MMM', { total: 5, local: 2, league: 3 });

    db.prepare(
      `INSERT INTO tournaments (
         id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
       ) VALUES (?, ?, '1v1', 'local', 'rounds', ?, 0, ?, ?)`,
    ).run('t-viejo', 'Viejo', 'completed', '2026-05-01', NOW);
    db.prepare(
      `INSERT INTO tournaments (
         id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
       ) VALUES (?, ?, '1v1', 'local', 'rounds', ?, 1, ?, ?)`,
    ).run('t-nuevo-b', 'Beta', 'active', '2026-06-01', NOW);
    db.prepare(
      `INSERT INTO tournaments (
         id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
       ) VALUES (?, ?, '1v1', 'local', 'rounds', ?, 1, ?, ?)`,
    ).run('t-nuevo-a', 'Alfa', 'pending', '2026-06-01', NOW);

    const players = (await (await app.request('/api/players')).json()) as Array<{ name: string }>;
    assert.deepEqual(players.map((player) => player.name), ['MMM', 'ZZZ', 'AAA']);

    const tournaments = (await (await app.request('/api/tournaments')).json()) as Array<{ name: string }>;
    assert.deepEqual(tournaments.map((tournament) => tournament.name), ['Alfa', 'Beta', 'Viejo']);

    const dashboard = (await (await app.request('/api/dashboard')).json()) as {
      counts: { players: number; tournaments: number; active_tournaments: number };
      leaders: { global: { name: string }; league: { name: string } };
      recent_tournaments: Array<{ name: string }>;
    };
    assert.deepEqual(dashboard.counts, { players: 3, tournaments: 3, active_tournaments: 1 });
    assert.equal(dashboard.leaders.global.name, 'MMM');
    assert.equal(dashboard.leaders.league.name, 'MMM');
    assert.deepEqual(dashboard.recent_tournaments.map((tournament) => tournament.name), ['Alfa', 'Beta', 'Viejo']);
  });
});

test('el detalle de jugador devuelve mazos, participación y las últimas 20 transacciones', async () => {
  await withApp(async ({ db, app }) => {
    insertPlayer(db, 'chino', 'Chino', { total: 15, local: 6, league: 9 });
    db.prepare(
      `INSERT INTO decks (id, player_id, name, archetype, card_list, created_at)
       VALUES ('deck-ok', 'chino', 'Dark Magician', 'Dark Magician', ?, ?)`,
    ).run(JSON.stringify([{ name: 'Dark Magician', quantity: 3, type: 'main' }]), '2026-05-02T00:00:00.000Z');
    db.prepare(
      `INSERT INTO decks (id, player_id, name, archetype, card_list, created_at)
       VALUES ('deck-bad', 'chino', 'Roto', '', 'no-json', ?)`,
    ).run('2026-05-01T00:00:00.000Z');
    db.prepare(
      `INSERT INTO tournaments (
         id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
       ) VALUES ('torneo', 'Torneo casa Cristian', '1v1', 'local', 'rounds', 'completed', 1, '2026-05-24', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO tournament_participants (
         id, tournament_id, player_id, deck_id, points_earned, wins, losses, ties
       ) VALUES ('part', 'torneo', 'chino', 'deck-ok', 3, 1, 0, 0)`,
    ).run();

    const insertTx = db.prepare(
      `INSERT INTO point_transactions (
         id, player_id, tournament_id, match_id, season_id, points, reason, source_type, created_at
       ) VALUES (?, 'chino', NULL, NULL, NULL, ?, ?, 'manual', ?)`,
    );
    for (let index = 0; index < 21; index += 1) {
      insertTx.run(`tx-${index}`, index, `motivo ${index}`, `2026-01-01T00:00:${String(index).padStart(2, '0')}.000Z`);
    }

    const response = await app.request('/api/players/chino');
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      player: { name: string; total_points: number; photo_url: string };
      decks: Array<{ id: string; card_list: Array<{ name: string; quantity: number; type: string }> }>;
      participations: Array<{ points_earned: number; tournament: { name: string; event_date: string } }>;
      transactions: Array<{ id: string; points: number }>;
    };

    assert.equal(body.player.name, 'Chino');
    assert.equal(body.player.total_points, 15);
    assert.equal(body.player.photo_url, '');
    assert.deepEqual(body.decks.map((deck) => deck.id), ['deck-ok', 'deck-bad']);
    assert.deepEqual(body.decks[0]?.card_list, [{ name: 'Dark Magician', quantity: 3, type: 'main' }]);
    assert.deepEqual(body.decks[1]?.card_list, []);
    assert.equal(body.participations.length, 1);
    assert.equal(body.participations[0]?.tournament.name, 'Torneo casa Cristian');
    assert.equal(body.participations[0]?.points_earned, 3);
    assert.equal(body.transactions.length, 20);
    assert.equal(body.transactions[0]?.id, 'tx-20');
    assert.equal(body.transactions.some((tx) => tx.id === 'tx-0'), false);
  });
});

test('el detalle de torneo cita jugadores, parsea el bye y no incluye ajenos', async () => {
  await withApp(async ({ db, app }) => {
    insertPlayer(db, 'chino', 'Chino');
    insertPlayer(db, 'juancho', 'Juancho');
    insertPlayer(db, 'ajeno', 'Ajeno');
    db.prepare(
      `INSERT INTO decks (id, player_id, name, archetype, card_list, created_at)
       VALUES ('deck', 'chino', 'Dark Magician', 'Dark Magician', '[]', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO tournaments (
         id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
       ) VALUES ('casa', 'Torneo casa Cristian', '1v1', 'local', 'rounds', 'completed', 1, '2026-05-24', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO tournament_participants (
         id, tournament_id, player_id, deck_id, points_earned, wins, losses, ties
       ) VALUES ('part-chino', 'casa', 'chino', 'deck', 0, 0, 0, 0)`,
    ).run();
    db.prepare(
      `INSERT INTO tournament_participants (
         id, tournament_id, player_id, deck_id, points_earned, wins, losses, ties
       ) VALUES ('part-juancho', 'casa', 'juancho', NULL, 3, 1, 0, 0)`,
    ).run();
    db.prepare(
      `INSERT INTO matches (
         id, tournament_id, round, team_a_player1, team_a_player2, team_b_player1, team_b_player2,
         winner_side, winner_games, loser_games, status, created_at
       ) VALUES ('match', 'casa', 1, 'chino', NULL, 'juancho', NULL, NULL, NULL, NULL, 'pending', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO match_duels (id, match_id, duel_number, winner_side, created_at)
       VALUES ('duel', 'match', 1, 'b', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO bracket_matches (
         id, tournament_id, round, position, player_a_id, player_b_id, winner_id, is_bye, status
       ) VALUES ('bracket', 'casa', 1, 0, 'chino', NULL, 'chino', 1, 'completed')`,
    ).run();

    const body = (await (await app.request('/api/tournaments/casa')).json()) as {
      tournament: { name: string };
      participants: Array<{ player: { name: string }; deck: { name: string } | null }>;
      matches: Array<{ status: string; winner_side: string | null }>;
      duels: Array<{ winner_side: string }>;
      players: Array<{ name: string }>;
      bracket: Array<{ is_bye: boolean; winner_id: string }>;
    };

    assert.equal(body.tournament.name, 'Torneo casa Cristian');
    assert.deepEqual(body.participants.map((row) => row.player.name), ['Chino', 'Juancho']);
    assert.equal(body.participants[0]?.deck?.name, 'Dark Magician');
    assert.equal(body.participants[1]?.deck, null);
    assert.equal(body.matches[0]?.status, 'pending');
    assert.equal(body.matches[0]?.winner_side, null);
    assert.equal(body.duels[0]?.winner_side, 'b');
    assert.deepEqual(body.players.map((player) => player.name), ['Chino', 'Juancho']);
    assert.equal(body.bracket[0]?.is_bye, true);
    assert.equal(body.bracket[0]?.winner_id, 'chino');
  });
});

test('la liga trae temporadas y la temporada trae participantes, duelos y jugadores', async () => {
  await withApp(async ({ db, app }) => {
    insertPlayer(db, 'facu', 'Facu');
    insertPlayer(db, 'marcos', 'Marcos');
    db.prepare(
      `INSERT INTO leagues (id, name, description, status, created_at) VALUES ('liga', 'Liga 133 Simple', NULL, 'active', ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO seasons (
         id, league_id, season_number, name, match_format, status, started_at, ended_at, created_at
       ) VALUES ('s1', 'liga', 1, 'Liga 133 Simple', 'best-of-1', 'in_progress', '2026-06-25', NULL, ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO seasons (
         id, league_id, season_number, name, match_format, status, started_at, ended_at, created_at
       ) VALUES ('s2', 'liga', 2, NULL, 'best-of-1', 'in_progress', '2026-07-19', NULL, ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO season_participants (season_id, player_id, points, wins, losses, joined_at)
       VALUES ('s2', 'facu', 11, 11, 4, ?)`,
    ).run(NOW);
    db.prepare(
      `INSERT INTO league_duels (
         id, season_id, player_a_id, player_b_id, winner_id, winner_games, loser_games, status, played_at, created_at
       ) VALUES ('nuevo', 's2', 'facu', 'marcos', 'facu', NULL, NULL, 'completed', '2026-10-24', '2026-10-24T15:00:00.000Z')`,
    ).run();
    db.prepare(
      `INSERT INTO league_duels (
         id, season_id, player_a_id, player_b_id, winner_id, winner_games, loser_games, status, played_at, created_at
       ) VALUES ('viejo', 's2', 'marcos', 'facu', NULL, NULL, NULL, 'pending', NULL, '2026-07-19T15:00:00.000Z')`,
    ).run();

    const league = (await (await app.request('/api/leagues/liga')).json()) as {
      league: { description: string | null };
      seasons: Array<{ season_number: number; name: string | null }>;
    };
    assert.equal(league.league.description, null);
    assert.deepEqual(
      league.seasons.map((season) => season.season_number),
      [2, 1],
    );
    assert.equal(league.seasons[0]?.name, null);

    const season = (await (await app.request('/api/seasons/s2')).json()) as {
      season: { name: string | null };
      participants: Array<{ player: { name: string }; points: number }>;
      duels: Array<{ id: string; status: string; played_at: string | null; winner_id: string | null }>;
      players: Array<{ name: string }>;
    };
    assert.equal(season.season.name, null);
    assert.equal(season.participants[0]?.player.name, 'Facu');
    assert.equal(season.participants[0]?.points, 11);
    assert.deepEqual(season.duels.map((duel) => duel.id), ['nuevo', 'viejo']);
    assert.equal(season.duels[1]?.status, 'pending');
    assert.equal(season.duels[1]?.winner_id, null);
    assert.equal(season.duels[1]?.played_at, null);
    assert.deepEqual(season.players.map((player) => player.name), ['Facu', 'Marcos']);
  });
});

test('el seed mínimo deja el ranking del inventario y no se vuelve a cargar', async () => {
  await withApp(async ({ db, app }) => {
    assert.equal(seedMinimal(db), true);
    assert.equal(seedMinimal(db), false);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM players').get() as { n: number }).n, 8);

    const rankings = (await (await app.request('/api/rankings')).json()) as {
      players: Array<{ name: string; total_points: number; local_points: number; league_points: number }>;
      tournament_participants: unknown[];
      season_participants: unknown[];
    };
    assert.equal(rankings.players[0]?.name, 'Chino');
    assert.equal(rankings.players[0]?.total_points, 15);
    assert.equal(rankings.players.reduce((sum, player) => sum + player.total_points, 0), 81);
    assert.equal(rankings.players.reduce((sum, player) => sum + player.local_points, 0), 26);
    assert.equal(rankings.players.reduce((sum, player) => sum + player.league_points, 0), 55);
    assert.deepEqual(rankings.players.map((player) => player.name), [
      'Chino',
      'Facu',
      'Marcos',
      'Dary',
      'Cristian',
      'Juancho',
      'Alci',
      'Joaquin',
    ]);
    assert.equal(rankings.tournament_participants.length, 0);
    assert.equal(rankings.season_participants.length, 0);

    const dashboard = (await (await app.request('/api/dashboard')).json()) as {
      counts: { players: number; tournaments: number; active_tournaments: number };
      leaders: { global: { name: string; total_points: number }; local: { name: string }; league: { name: string; league_points: number } };
    };
    assert.equal(dashboard.leaders.global.name, 'Chino');
    assert.equal(dashboard.leaders.global.total_points, 15);
    assert.equal(dashboard.leaders.local.name, 'Chino');
    assert.equal(dashboard.leaders.league.name, 'Facu');
    assert.equal(dashboard.leaders.league.league_points, 11);
    assert.deepEqual(dashboard.counts, { players: 8, tournaments: 3, active_tournaments: 0 });

    const tournaments = (await (await app.request('/api/tournaments')).json()) as Array<{ name: string; status: string }>;
    assert.deepEqual(tournaments.map((tournament) => tournament.name), [
      'Torneo casa Cristian',
      'Torneo casa Cristian 2',
      'Torneo cumple Dary',
    ]);
    assert.equal(tournaments.every((tournament) => tournament.status === 'completed'), true);

    const leagues = (await (await app.request('/api/leagues')).json()) as Array<{ id: string; name: string }>;
    assert.deepEqual(leagues.map((league) => league.name), ['Liga 133 Simple', 'Liga 133']);
    const simple = (await (await app.request(`/api/leagues/${leagues[0]?.id}`)).json()) as {
      seasons: Array<{ season_number: number; name: string | null; match_format: string }>;
    };
    assert.equal(simple.seasons[0]?.season_number, 2);
    assert.equal(simple.seasons[0]?.name, null);
    assert.equal(simple.seasons[0]?.match_format, 'best-of-1');
    assert.equal(simple.seasons[1]?.name, 'Liga 133 Simple');
  });
});
