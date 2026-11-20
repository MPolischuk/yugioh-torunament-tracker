import type { Context, Hono } from 'hono';
import type Database from 'better-sqlite3';
import type { Player } from '../src/lib/database.types.ts';
import {
  mapBracket,
  mapDeck,
  mapLeague,
  mapLeagueDuel,
  mapMatch,
  mapMatchDuel,
  mapParticipant,
  mapPlayer,
  mapSeason,
  mapSeasonParticipant,
  mapTournament,
  mapTransaction,
  type BracketRow,
  type DeckRow,
  type LeagueDuelRow,
  type LeagueRow,
  type MatchDuelRow,
  type MatchRow,
  type PlayerRow,
  type PointTransactionRow,
  type SeasonParticipantRow,
  type SeasonRow,
  type TournamentParticipantRow,
  type TournamentRow,
} from './rows.ts';

const PLAYERS_BY_POINTS = 'SELECT * FROM players ORDER BY total_points DESC, name ASC';

function send(c: Context, body: unknown, status: 200 | 404 = 200) {
  return c.json(body, status, { 'Cache-Control': 'no-store' });
}

function many<T>(db: Database.Database, sql: string, ...params: string[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

function first<T>(db: Database.Database, sql: string, ...params: string[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

function count(db: Database.Database, sql: string): number {
  const row = db.prepare(sql).get() as { n: number };
  return row.n;
}

function playersByIds(db: Database.Database, ids: string[]): Map<string, Player> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const marks = unique.map(() => '?').join(', ');
  const rows = db.prepare(`SELECT * FROM players WHERE id IN (${marks})`).all(...unique) as PlayerRow[];
  return new Map(rows.map((row) => [row.id, mapPlayer(row)]));
}

export function listPlayers(db: Database.Database): Player[] {
  return many<PlayerRow>(db, PLAYERS_BY_POINTS).map(mapPlayer);
}

export function getPlayerDetail(db: Database.Database, id: string) {
  const player = first<PlayerRow>(db, 'SELECT * FROM players WHERE id = ?', id);
  if (!player) return undefined;

  const decks = many<DeckRow>(
    db,
    'SELECT * FROM decks WHERE player_id = ? ORDER BY created_at DESC, id DESC',
    id,
  ).map(mapDeck);

  const participations = many<TournamentParticipantRow>(
    db,
    'SELECT * FROM tournament_participants WHERE player_id = ?',
    id,
  );
  const tournamentIds = participations.map((row) => row.tournament_id);
  const tournaments = new Map<string, ReturnType<typeof mapTournament>>();
  if (tournamentIds.length > 0) {
    const marks = tournamentIds.map(() => '?').join(', ');
    const rows = db.prepare(`SELECT * FROM tournaments WHERE id IN (${marks})`).all(...tournamentIds) as TournamentRow[];
    for (const row of rows) tournaments.set(row.id, mapTournament(row));
  }

  const transactions = many<PointTransactionRow>(
    db,
    `SELECT * FROM point_transactions
     WHERE player_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 20`,
    id,
  ).map(mapTransaction);

  return {
    player: mapPlayer(player),
    decks,
    participations: participations
      .flatMap((row) => {
        const tournament = tournaments.get(row.tournament_id);
        if (!tournament) return [];
        return [{ ...mapParticipant(row), tournament }];
      })
      .sort((a, b) => {
        const byDate = b.tournament.event_date.localeCompare(a.tournament.event_date);
        if (byDate !== 0) return byDate;
        return a.tournament.name.localeCompare(b.tournament.name, 'es');
      }),
    transactions,
  };
}

export function listTournaments(db: Database.Database) {
  return many<TournamentRow>(db, 'SELECT * FROM tournaments ORDER BY event_date DESC, name ASC').map(mapTournament);
}

export function getTournamentDetail(db: Database.Database, id: string) {
  const tournament = first<TournamentRow>(db, 'SELECT * FROM tournaments WHERE id = ?', id);
  if (!tournament) return undefined;

  const participantRows = many<TournamentParticipantRow>(
    db,
    'SELECT * FROM tournament_participants WHERE tournament_id = ?',
    id,
  );
  const deckIds = participantRows.flatMap((row) => (row.deck_id ? [row.deck_id] : []));
  const decks = new Map<string, ReturnType<typeof mapDeck>>();
  if (deckIds.length > 0) {
    const marks = deckIds.map(() => '?').join(', ');
    const rows = db.prepare(`SELECT * FROM decks WHERE id IN (${marks})`).all(...deckIds) as DeckRow[];
    for (const row of rows) decks.set(row.id, mapDeck(row));
  }

  const matches = many<MatchRow>(
    db,
    'SELECT * FROM matches WHERE tournament_id = ? ORDER BY round ASC, created_at ASC, id ASC',
    id,
  ).map(mapMatch);

  const matchIds = matches.map((match) => match.id);
  let duels: ReturnType<typeof mapMatchDuel>[] = [];
  if (matchIds.length > 0) {
    const marks = matchIds.map(() => '?').join(', ');
    duels = (db.prepare(
      `SELECT * FROM match_duels WHERE match_id IN (${marks}) ORDER BY match_id ASC, duel_number ASC`,
    ).all(...matchIds) as MatchDuelRow[]).map(mapMatchDuel);
  }

  const citedIds = [
    ...participantRows.map((row) => row.player_id),
    ...matches.flatMap((match) => [
      match.team_a_player1,
      match.team_b_player1,
      ...(match.team_a_player2 ? [match.team_a_player2] : []),
      ...(match.team_b_player2 ? [match.team_b_player2] : []),
    ]),
  ];
  const cited = playersByIds(db, citedIds);
  const players = [...cited.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const participants = participantRows
    .flatMap((row) => {
      const player = cited.get(row.player_id);
      if (!player) return [];
      return [{
        ...mapParticipant(row),
        player,
        deck: row.deck_id ? decks.get(row.deck_id) ?? null : null,
      }];
    })
    .sort((a, b) => a.player.name.localeCompare(b.player.name, 'es'));

  const bracket = many<BracketRow>(
    db,
    'SELECT * FROM bracket_matches WHERE tournament_id = ? ORDER BY round DESC, position ASC',
    id,
  ).map(mapBracket);

  return {
    tournament: mapTournament(tournament),
    participants,
    matches,
    duels,
    players,
    bracket,
  };
}

export function listLeagues(db: Database.Database) {
  return many<LeagueRow>(db, 'SELECT * FROM leagues ORDER BY created_at DESC, name ASC').map(mapLeague);
}

export function getLeagueDetail(db: Database.Database, id: string) {
  const league = first<LeagueRow>(db, 'SELECT * FROM leagues WHERE id = ?', id);
  if (!league) return undefined;
  const seasons = many<SeasonRow>(
    db,
    'SELECT * FROM seasons WHERE league_id = ? ORDER BY season_number DESC',
    id,
  ).map(mapSeason);
  return { league: mapLeague(league), seasons };
}

export function getSeasonDetail(db: Database.Database, id: string) {
  const season = first<SeasonRow>(db, 'SELECT * FROM seasons WHERE id = ?', id);
  if (!season) return undefined;

  const participantRows = many<SeasonParticipantRow>(
    db,
    'SELECT * FROM season_participants WHERE season_id = ?',
    id,
  );
  const linked = playersByIds(db, participantRows.map((row) => row.player_id));
  const participants = participantRows
    .flatMap((row) => {
      const player = linked.get(row.player_id);
      if (!player) return [];
      return [{ ...mapSeasonParticipant(row), player }];
    })
    .sort((a, b) => a.player.name.localeCompare(b.player.name, 'es'));

  const duels = many<LeagueDuelRow>(
    db,
    'SELECT * FROM league_duels WHERE season_id = ? ORDER BY created_at DESC, id DESC',
    id,
  ).map(mapLeagueDuel);

  const players = many<PlayerRow>(db, 'SELECT * FROM players ORDER BY name ASC').map(mapPlayer);

  return { season: mapSeason(season), participants, duels, players };
}

export function getRankings(db: Database.Database) {
  return {
    players: listPlayers(db),
    tournament_participants: many<TournamentParticipantRow>(db, 'SELECT * FROM tournament_participants').map(mapParticipant),
    season_participants: many<SeasonParticipantRow>(db, 'SELECT * FROM season_participants').map(mapSeasonParticipant),
  };
}

function leader(db: Database.Database, column: 'total_points' | 'local_points' | 'league_points'): Player | null {
  const row = first<PlayerRow>(db, `SELECT * FROM players ORDER BY ${column} DESC, name ASC LIMIT 1`);
  return row ? mapPlayer(row) : null;
}

export function getDashboard(db: Database.Database) {
  return {
    top_players: many<PlayerRow>(db, `${PLAYERS_BY_POINTS} LIMIT 5`).map(mapPlayer),
    recent_tournaments: many<TournamentRow>(
      db,
      'SELECT * FROM tournaments ORDER BY event_date DESC, name ASC LIMIT 5',
    ).map(mapTournament),
    counts: {
      players: count(db, 'SELECT COUNT(*) AS n FROM players'),
      tournaments: count(db, 'SELECT COUNT(*) AS n FROM tournaments'),
      active_tournaments: count(db, "SELECT COUNT(*) AS n FROM tournaments WHERE status = 'active'"),
    },
    leaders: {
      global: leader(db, 'total_points'),
      local: leader(db, 'local_points'),
      league: leader(db, 'league_points'),
    },
  };
}

export function registerReads(app: Hono, db: Database.Database): void {
  app.get('/api/players', (c) => send(c, listPlayers(db)));

  app.get('/api/players/:id', (c) => {
    const detail = getPlayerDetail(db, c.req.param('id'));
    if (!detail) return send(c, { error: 'No encontrado' }, 404);
    return send(c, detail);
  });

  app.get('/api/tournaments', (c) => send(c, listTournaments(db)));

  app.get('/api/tournaments/:id', (c) => {
    const detail = getTournamentDetail(db, c.req.param('id'));
    if (!detail) return send(c, { error: 'No encontrado' }, 404);
    return send(c, detail);
  });

  app.get('/api/leagues', (c) => send(c, listLeagues(db)));

  app.get('/api/leagues/:id', (c) => {
    const detail = getLeagueDetail(db, c.req.param('id'));
    if (!detail) return send(c, { error: 'No encontrado' }, 404);
    return send(c, detail);
  });

  app.get('/api/seasons/:id', (c) => {
    const detail = getSeasonDetail(db, c.req.param('id'));
    if (!detail) return send(c, { error: 'No encontrado' }, 404);
    return send(c, detail);
  });

  app.get('/api/rankings', (c) => send(c, getRankings(db)));
  app.get('/api/dashboard', (c) => send(c, getDashboard(db)));
}
