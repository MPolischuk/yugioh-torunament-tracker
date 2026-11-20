import type Database from 'better-sqlite3';
import { databaseFilePath, openDatabase } from './db.ts';

const PLAYERS = [
  { id: 'player-chino', name: 'Chino', total_points: 15, local_points: 6, league_points: 9 },
  { id: 'player-facu', name: 'Facu', total_points: 14, local_points: 3, league_points: 11 },
  { id: 'player-marcos', name: 'Marcos', total_points: 14, local_points: 3, league_points: 11 },
  { id: 'player-dary', name: 'Dary', total_points: 11, local_points: 4, league_points: 7 },
  { id: 'player-cristian', name: 'Cristian', total_points: 8, local_points: 3, league_points: 5 },
  { id: 'player-juancho', name: 'Juancho', total_points: 8, local_points: 3, league_points: 5 },
  { id: 'player-alci', name: 'Alci', total_points: 6, local_points: 2, league_points: 4 },
  { id: 'player-joaquin', name: 'Joaquin', total_points: 5, local_points: 2, league_points: 3 },
] as const;

const TOURNAMENTS = [
  {
    id: 'tournament-casa-cristian',
    name: 'Torneo casa Cristian',
    current_round: 1,
    event_date: '2026-05-24',
    created_at: '2026-05-24T15:00:00.000Z',
  },
  {
    id: 'tournament-casa-cristian-2',
    name: 'Torneo casa Cristian 2',
    current_round: 3,
    event_date: '2026-05-24',
    created_at: '2026-05-24T18:00:00.000Z',
  },
  {
    id: 'tournament-cumple-dary',
    name: 'Torneo cumple Dary',
    current_round: 4,
    event_date: '2026-05-23',
    created_at: '2026-05-23T15:00:00.000Z',
  },
] as const;

const LEAGUES = [
  { id: 'league-133-simple', name: 'Liga 133 Simple', created_at: '2026-06-25T15:00:00.000Z' },
  { id: 'league-133', name: 'Liga 133', created_at: '2026-05-26T15:00:00.000Z' },
] as const;

const SEASONS = [
  {
    id: 'season-invierno',
    league_id: 'league-133',
    season_number: 1,
    name: 'Invierno',
    match_format: 'best-of-3',
    started_at: '2026-05-26',
    created_at: '2026-05-26T15:00:00.000Z',
  },
  {
    id: 'season-simple-1',
    league_id: 'league-133-simple',
    season_number: 1,
    name: 'Liga 133 Simple',
    match_format: 'best-of-1',
    started_at: '2026-06-25',
    created_at: '2026-06-25T15:00:00.000Z',
  },
  {
    id: 'season-simple-2',
    league_id: 'league-133-simple',
    season_number: 2,
    name: null,
    match_format: 'best-of-1',
    started_at: '2026-07-19',
    created_at: '2026-07-19T15:00:00.000Z',
  },
] as const;

const PLAYER_CREATED_AT = '2026-05-22T15:00:00.000Z';

export function seedMinimal(db: Database.Database): boolean {
  const apply = db.transaction(() => {
    const existing = db.prepare('SELECT COUNT(*) AS n FROM players').get() as { n: number };
    if (existing.n > 0) return false;

    const insertPlayer = db.prepare(
      `INSERT INTO players (id, name, photo_url, total_points, local_points, league_points, created_at)
       VALUES (?, ?, '', ?, ?, ?, ?)`,
    );
    for (const player of PLAYERS) {
      insertPlayer.run(
        player.id,
        player.name,
        player.total_points,
        player.local_points,
        player.league_points,
        PLAYER_CREATED_AT,
      );
    }

    const insertTournament = db.prepare(
      `INSERT INTO tournaments (
         id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
       ) VALUES (?, ?, '1v1', 'local', 'rounds', 'completed', ?, ?, ?)`,
    );
    for (const tournament of TOURNAMENTS) {
      insertTournament.run(
        tournament.id,
        tournament.name,
        tournament.current_round,
        tournament.event_date,
        tournament.created_at,
      );
    }

    const insertLeague = db.prepare(
      `INSERT INTO leagues (id, name, description, status, created_at)
       VALUES (?, ?, NULL, 'active', ?)`,
    );
    for (const league of LEAGUES) {
      insertLeague.run(league.id, league.name, league.created_at);
    }

    const insertSeason = db.prepare(
      `INSERT INTO seasons (
         id, league_id, season_number, name, match_format, status, started_at, ended_at, created_at
       ) VALUES (?, ?, ?, ?, ?, 'in_progress', ?, NULL, ?)`,
    );
    for (const season of SEASONS) {
      insertSeason.run(
        season.id,
        season.league_id,
        season.season_number,
        season.name,
        season.match_format,
        season.started_at,
        season.created_at,
      );
    }

    return true;
  });

  return apply();
}

function isDirectRun(): boolean {
  const entry = process.argv[1]?.replace(/\\/g, '/');
  return entry?.endsWith('/seed.ts') === true || entry?.endsWith('/seed.js') === true;
}

if (isDirectRun()) {
  const filePath = databaseFilePath();
  const db = openDatabase(filePath);
  try {
    if (seedMinimal(db)) {
      console.log(`Seed mínimo cargado en ${filePath}`);
    } else {
      console.log(`La base ya tiene jugadores. No se cargó el seed: ${filePath}`);
    }
  } finally {
    db.close();
  }
}
