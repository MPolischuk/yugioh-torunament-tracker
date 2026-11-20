import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { getNextMatchSlot } from '../src/lib/bracketGenerator.ts';
import type { CardEntry, PointSourceType } from '../src/lib/database.types.ts';
import { getMatchPoints, type MatchFormat } from '../src/lib/matchScoring.ts';
import { HttpError, rethrowConstraint } from './http.ts';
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

export type DomainHooks = {
  afterPlayerUpdate?: () => void;
};

type Outcome = 'win' | 'loss' | 'tie';

export type GameInput = {
  duel_number: number;
  winner_side: 'a' | 'b' | 'tie';
};

export type PairingInput = {
  player_a_id: string;
  player_b_id: string | null;
};

export type BracketSeedInput = {
  round: number;
  position: number;
  player_a_id: string | null;
  player_b_id: string | null;
  is_bye: boolean;
};

type LocalAward = {
  tournamentId: string;
  playerId: string;
  points: number;
  outcome: Outcome;
  reason: string;
  matchId: string | null;
  skipZeroTransaction?: boolean;
};

function runTx<T>(db: Database.Database, work: () => T): T {
  try {
    return db.transaction(work)();
  } catch (error) {
    rethrowConstraint(error);
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function today(): string {
  return nowIso().slice(0, 10);
}

function touch(hook?: DomainHooks): void {
  hook?.afterPlayerUpdate?.();
}

function playerRow(db: Database.Database, id: string): PlayerRow | undefined {
  return db.prepare('SELECT * FROM players WHERE id = ?').get(id) as PlayerRow | undefined;
}

function requirePlayer(db: Database.Database, id: string): PlayerRow {
  const row = playerRow(db, id);
  if (!row) throw new HttpError(404, 'No encontrado');
  return row;
}

function tournamentRow(db: Database.Database, id: string): TournamentRow | undefined {
  return db.prepare('SELECT * FROM tournaments WHERE id = ?').get(id) as TournamentRow | undefined;
}

function requireTournament(db: Database.Database, id: string): TournamentRow {
  const row = tournamentRow(db, id);
  if (!row) throw new HttpError(404, 'No encontrado');
  return row;
}

function matchFormatOf(format: TournamentRow['format']): MatchFormat {
  return format === 'best-of-3' ? 'best-of-3' : 'best-of-1';
}

function pointsFor(format: MatchFormat, wins: number, losses: number): number {
  try {
    return getMatchPoints(format, wins, losses);
  } catch {
    throw new HttpError(400, 'Marcador inválido.');
  }
}

function insertTransaction(
  db: Database.Database,
  fields: {
    playerId: string;
    tournamentId: string | null;
    seasonId: string | null;
    matchId: string | null;
    points: number;
    reason: string;
    sourceType: Exclude<PointSourceType, 'migrated'>;
  },
): PointTransactionRow {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO point_transactions (
       id, player_id, tournament_id, season_id, match_id, points, reason, source_type, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    fields.playerId,
    fields.tournamentId,
    fields.seasonId,
    fields.matchId,
    fields.points,
    fields.reason,
    fields.sourceType,
    nowIso(),
  );
  return db.prepare('SELECT * FROM point_transactions WHERE id = ?').get(id) as PointTransactionRow;
}

function awardLocal(db: Database.Database, award: LocalAward): PointTransactionRow | undefined {
  const part = db.prepare(
    'SELECT * FROM tournament_participants WHERE tournament_id = ? AND player_id = ?',
  ).get(award.tournamentId, award.playerId) as TournamentParticipantRow | undefined;
  if (!part) return undefined;

  db.prepare(
    `UPDATE tournament_participants
     SET points_earned = ?, wins = ?, losses = ?, ties = ?
     WHERE id = ?`,
  ).run(
    part.points_earned + award.points,
    part.wins + (award.outcome === 'win' ? 1 : 0),
    part.losses + (award.outcome === 'loss' ? 1 : 0),
    part.ties + (award.outcome === 'tie' ? 1 : 0),
    part.id,
  );

  const player = db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get(award.playerId) as
    | { total_points: number; local_points: number }
    | undefined;
  if (!player) return undefined;

  db.prepare('UPDATE players SET total_points = ?, local_points = ? WHERE id = ?').run(
    Math.max(0, player.total_points + award.points),
    Math.max(0, player.local_points + award.points),
    award.playerId,
  );

  if (award.skipZeroTransaction && award.points === 0) return undefined;
  return insertTransaction(db, {
    playerId: award.playerId,
    tournamentId: award.tournamentId,
    seasonId: null,
    matchId: award.matchId,
    points: award.points,
    reason: award.reason,
    sourceType: 'local_tournament',
  });
}

function outcomeDelta(winnerSide: MatchRow['winner_side'], forSide: 'a' | 'b') {
  if (winnerSide === 'tie') return { wins: 0, losses: 0, ties: 1 };
  if (winnerSide === null) return { wins: 0, losses: 0, ties: 0 };
  if (winnerSide === forSide) return { wins: 1, losses: 0, ties: 0 };
  return { wins: 0, losses: 1, ties: 0 };
}

function presentIds(values: Array<string | null>): string[] {
  return values.filter((value): value is string => value !== null);
}

function revertMatchTx(db: Database.Database, matchId: string): void {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as MatchRow | undefined;
  if (!match) throw new HttpError(404, 'No encontrado');

  const txs = db.prepare(
    `SELECT player_id, points FROM point_transactions
     WHERE match_id = ? AND source_type = 'local_tournament'`,
  ).all(matchId) as Array<{ player_id: string; points: number }>;
  const parts = db.prepare('SELECT * FROM tournament_participants WHERE tournament_id = ?').all(match.tournament_id) as TournamentParticipantRow[];

  if (parts.length > 0) {
    const aPlayers = presentIds([match.team_a_player1, match.team_a_player2]);
    const bPlayers = presentIds([match.team_b_player1, match.team_b_player2]);
    const pointsByPlayer = new Map<string, number>();
    for (const tx of txs) pointsByPlayer.set(tx.player_id, (pointsByPlayer.get(tx.player_id) ?? 0) + tx.points);

    for (const [playerId, points] of pointsByPlayer) {
      const player = db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get(playerId) as
        | { total_points: number; local_points: number }
        | undefined;
      if (player) {
        db.prepare('UPDATE players SET total_points = ?, local_points = ? WHERE id = ?').run(
          Math.max(0, player.total_points - points),
          Math.max(0, player.local_points - points),
          playerId,
        );
      }

      const part = parts.find((row) => row.player_id === playerId);
      if (!part) continue;
      const delta = aPlayers.includes(playerId)
        ? outcomeDelta(match.winner_side, 'a')
        : bPlayers.includes(playerId)
          ? outcomeDelta(match.winner_side, 'b')
          : { wins: 0, losses: 0, ties: 0 };
      db.prepare(
        `UPDATE tournament_participants
         SET points_earned = ?, wins = ?, losses = ?, ties = ?
         WHERE id = ?`,
      ).run(
        Math.max(0, part.points_earned - points),
        Math.max(0, part.wins - delta.wins),
        Math.max(0, part.losses - delta.losses),
        Math.max(0, part.ties - delta.ties),
        part.id,
      );
    }
  }

  db.prepare(`DELETE FROM point_transactions WHERE match_id = ? AND source_type = 'local_tournament'`).run(matchId);
  db.prepare('DELETE FROM match_duels WHERE match_id = ?').run(matchId);
  db.prepare(
    `UPDATE matches
     SET winner_side = NULL, winner_games = NULL, loser_games = NULL, status = 'pending'
     WHERE id = ?`,
  ).run(matchId);
}

function revertTournamentTx(db: Database.Database, tournamentId: string): void {
  const txs = db.prepare(
    `SELECT player_id, points FROM point_transactions
     WHERE tournament_id = ? AND source_type = 'local_tournament'`,
  ).all(tournamentId) as Array<{ player_id: string; points: number }>;
  const pointsByPlayer = new Map<string, number>();
  for (const tx of txs) pointsByPlayer.set(tx.player_id, (pointsByPlayer.get(tx.player_id) ?? 0) + tx.points);

  for (const [playerId, points] of pointsByPlayer) {
    const player = db.prepare('SELECT total_points, local_points FROM players WHERE id = ?').get(playerId) as
      | { total_points: number; local_points: number }
      | undefined;
    if (!player) continue;
    db.prepare('UPDATE players SET total_points = ?, local_points = ? WHERE id = ?').run(
      Math.max(0, player.total_points - points),
      Math.max(0, player.local_points - points),
      playerId,
    );
  }

  db.prepare(
    `UPDATE tournament_participants
     SET points_earned = 0, wins = 0, losses = 0, ties = 0
     WHERE tournament_id = ?`,
  ).run(tournamentId);
  db.prepare(`DELETE FROM point_transactions WHERE tournament_id = ? AND source_type = 'local_tournament'`).run(tournamentId);
}

function matchReason(outcome: Outcome, round: number): string {
  if (outcome === 'win') return `Victoria — Ronda ${round}`;
  if (outcome === 'tie') return `Empate — Ronda ${round}`;
  return `Derrota — Ronda ${round}`;
}

function sidePlayers(match: MatchRow, tournament: TournamentRow, side: 'a' | 'b'): string[] {
  if (side === 'a') {
    return [match.team_a_player1, ...(tournament.format === '2v2' && match.team_a_player2 ? [match.team_a_player2] : [])];
  }
  return [match.team_b_player1, ...(tournament.format === '2v2' && match.team_b_player2 ? [match.team_b_player2] : [])];
}

type MatchPlan = {
  winner: 'a' | 'b' | 'tie';
  winnerGames: number | null;
  loserGames: number | null;
  awards: Array<{ side: 'a' | 'b'; points: number; outcome: Outcome }>;
};

function planMatch(tournament: TournamentRow, games: GameInput[]): MatchPlan {
  if (games.length === 0) throw new HttpError(400, 'Falta el resultado.');
  const seen = new Set<number>();
  for (const game of games) {
    if (game.duel_number < 1 || game.duel_number > 3 || seen.has(game.duel_number)) {
      throw new HttpError(400, 'Marcador inválido.');
    }
    seen.add(game.duel_number);
  }

  const aWins = games.filter((game) => game.winner_side === 'a').length;
  const bWins = games.filter((game) => game.winner_side === 'b').length;
  const format = matchFormatOf(tournament.format);

  if (tournament.format !== 'best-of-3') {
    if (games.length !== 1 || games[0]?.duel_number !== 1) throw new HttpError(400, 'Marcador inválido.');
    const winner = games[0].winner_side;
    if (winner === 'tie') {
      return { winner, winnerGames: null, loserGames: null, awards: [
        { side: 'a', points: 0, outcome: 'tie' },
        { side: 'b', points: 0, outcome: 'tie' },
      ] };
    }
    const winnerSide = winner;
    const loserSide = winner === 'a' ? 'b' : 'a';
    return {
      winner,
      winnerGames: null,
      loserGames: null,
      awards: [
        { side: winnerSide, points: pointsFor(format, 1, 0), outcome: 'win' },
        { side: loserSide, points: pointsFor(format, 0, 1), outcome: 'loss' },
      ],
    };
  }

  let winner: 'a' | 'b' | 'tie' = 'tie';
  if (aWins >= 2) winner = 'a';
  else if (bWins >= 2) winner = 'b';

  if (winner === 'tie') {
    return { winner, winnerGames: null, loserGames: null, awards: [
      { side: 'a', points: 0, outcome: 'tie' },
      { side: 'b', points: 0, outcome: 'tie' },
    ] };
  }

  const winnerGames = winner === 'a' ? aWins : bWins;
  const loserGames = winner === 'a' ? bWins : aWins;
  if (winnerGames < 0 || winnerGames > 2 || loserGames < 0 || loserGames > 2) {
    throw new HttpError(400, 'Los juegos tienen que estar entre 0 y 2.');
  }
  const winnerSide = winner;
  const loserSide = winner === 'a' ? 'b' : 'a';
  return {
    winner,
    winnerGames,
    loserGames,
    awards: [
      { side: winnerSide, points: pointsFor(format, winnerGames, loserGames), outcome: 'win' },
      { side: loserSide, points: pointsFor(format, loserGames, winnerGames), outcome: 'loss' },
    ],
  };
}

function applyMatchPlan(db: Database.Database, match: MatchRow, tournament: TournamentRow, games: GameInput[], plan: MatchPlan): PointTransactionRow[] {
  if (tournament.format === 'best-of-3') {
    const insertDuel = db.prepare(
      `INSERT INTO match_duels (id, match_id, duel_number, winner_side, created_at) VALUES (?, ?, ?, ?, ?)`,
    );
    for (const game of games) insertDuel.run(randomUUID(), match.id, game.duel_number, game.winner_side, nowIso());
  }

  db.prepare(
    `UPDATE matches
     SET winner_side = ?, winner_games = ?, loser_games = ?, status = 'completed'
     WHERE id = ?`,
  ).run(plan.winner, plan.winnerGames, plan.loserGames, match.id);

  const written: PointTransactionRow[] = [];
  for (const award of plan.awards) {
    for (const playerId of sidePlayers(match, tournament, award.side)) {
      const tx = awardLocal(db, {
        tournamentId: tournament.id,
        playerId,
        points: award.points,
        outcome: award.outcome,
        reason: matchReason(award.outcome, match.round),
        matchId: match.id,
      });
      if (tx) written.push(tx);
    }
  }
  return written;
}

function awardBracket(db: Database.Database, tournamentId: string, winnerId: string, loserId: string | null): PointTransactionRow[] {
  const tournament = requireTournament(db, tournamentId);
  const format = matchFormatOf(tournament.format);
  const winnerPoints = format === 'best-of-3' ? pointsFor(format, 2, 0) : pointsFor(format, 1, 0);
  const loserPoints = loserId === null ? 0 : format === 'best-of-3' ? pointsFor(format, 0, 2) : pointsFor(format, 0, 1);
  const written: PointTransactionRow[] = [];
  const winnerTx = awardLocal(db, {
    tournamentId,
    playerId: winnerId,
    points: winnerPoints,
    outcome: 'win',
    reason: 'Eliminación — victoria',
    matchId: null,
  });
  if (winnerTx) written.push(winnerTx);
  if (loserId) {
    const loserTx = awardLocal(db, {
      tournamentId,
      playerId: loserId,
      points: loserPoints,
      outcome: 'loss',
      reason: 'Eliminación — derrota',
      matchId: null,
      skipZeroTransaction: true,
    });
    if (loserTx) written.push(loserTx);
  }
  return written;
}

function completeBracket(db: Database.Database, matchId: string, winnerId: string, hook?: DomainHooks): void {
  const row = db.prepare('SELECT * FROM bracket_matches WHERE id = ?').get(matchId) as BracketRow | undefined;
  if (!row) throw new HttpError(404, 'No encontrado');
  if (row.status === 'completed') throw new HttpError(400, 'Ese cruce ya tiene ganador.');
  const contenders = presentIds([row.player_a_id, row.player_b_id]);
  if (!contenders.includes(winnerId)) throw new HttpError(400, 'El ganador no juega ese cruce.');

  db.prepare(`UPDATE bracket_matches SET winner_id = ?, status = 'completed' WHERE id = ?`).run(winnerId, matchId);
  if (row.is_bye !== 1) {
    const loserId = row.player_a_id === winnerId ? row.player_b_id : row.player_a_id;
    awardBracket(db, row.tournament_id, winnerId, loserId);
    touch(hook);
  }

  const next = getNextMatchSlot(row.round, row.position);
  if (next.round < 1) return;
  const column = next.side === 'a' ? 'player_a_id' : 'player_b_id';
  const updated = db.prepare(
    `UPDATE bracket_matches SET ${column} = ? WHERE tournament_id = ? AND round = ? AND position = ?`,
  ).run(winnerId, row.tournament_id, next.round, next.position);
  if (updated.changes !== 1) throw new HttpError(404, 'No existe el siguiente cruce.');
}

function requireParticipant(db: Database.Database, tournamentId: string, playerId: string): void {
  const row = db.prepare(
    'SELECT id FROM tournament_participants WHERE tournament_id = ? AND player_id = ?',
  ).get(tournamentId, playerId);
  if (!row) throw new HttpError(404, 'No encontrado');
}

export function normalizeCards(value: unknown): CardEntry[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'La lista de cartas es inválida.');
  if (value.length > 300) throw new HttpError(400, 'La lista de cartas es demasiado larga.');
  const cards: CardEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') throw new HttpError(400, 'La lista de cartas es inválida.');
    const card = item as { name?: unknown; quantity?: unknown; type?: unknown };
    if (typeof card.name !== 'string' || !card.name.trim() || card.name.trim().length > 200) {
      throw new HttpError(400, 'La lista de cartas es inválida.');
    }
    if (typeof card.quantity !== 'number' || !Number.isInteger(card.quantity) || card.quantity < 1 || card.quantity > 99) {
      throw new HttpError(400, 'La lista de cartas es inválida.');
    }
    if (card.type !== 'main' && card.type !== 'extra' && card.type !== 'side') {
      throw new HttpError(400, 'La lista de cartas es inválida.');
    }
    cards.push({ name: card.name.trim(), quantity: card.quantity, type: card.type });
  }
  return cards;
}

export function createPlayer(db: Database.Database, input: { name: string; photoUrl: string }) {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO players (id, name, photo_url, total_points, local_points, league_points, created_at)
     VALUES (?, ?, ?, 0, 0, 0, ?)`,
  ).run(id, input.name, input.photoUrl, nowIso());
  return mapPlayer(requirePlayer(db, id));
}

export function updatePlayer(db: Database.Database, id: string, patch: { name?: string; photoUrl?: string }) {
  const current = requirePlayer(db, id);
  const name = patch.name ?? current.name;
  const photo = patch.photoUrl ?? current.photo_url ?? '';
  db.prepare('UPDATE players SET name = ?, photo_url = ? WHERE id = ?').run(name, photo, id);
  return mapPlayer(requirePlayer(db, id));
}

export function deletePlayer(db: Database.Database, id: string): void {
  requirePlayer(db, id);
  try {
    db.prepare('DELETE FROM players WHERE id = ?').run(id);
  } catch (error) {
    rethrowConstraint(error);
  }
}

export function createDeck(db: Database.Database, playerId: string, input: { name: string; archetype: string; cards: CardEntry[] }) {
  requirePlayer(db, playerId);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO decks (id, player_id, name, archetype, card_list, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, playerId, input.name, input.archetype, JSON.stringify(input.cards), nowIso());
  return mapDeck(db.prepare('SELECT * FROM decks WHERE id = ?').get(id) as DeckRow);
}

export function updateDeckCards(db: Database.Database, playerId: string, deckId: string, cards: CardEntry[]) {
  const deck = db.prepare('SELECT * FROM decks WHERE id = ? AND player_id = ?').get(deckId, playerId) as DeckRow | undefined;
  if (!deck) throw new HttpError(404, 'No encontrado');
  db.prepare('UPDATE decks SET card_list = ? WHERE id = ?').run(JSON.stringify(cards), deckId);
  return mapDeck(db.prepare('SELECT * FROM decks WHERE id = ?').get(deckId) as DeckRow);
}

export function deleteDeck(db: Database.Database, playerId: string, deckId: string): void {
  const deck = db.prepare('SELECT id FROM decks WHERE id = ? AND player_id = ?').get(deckId, playerId);
  if (!deck) throw new HttpError(404, 'No encontrado');
  db.prepare('DELETE FROM decks WHERE id = ?').run(deckId);
}

export function adjustPlayerPoints(
  db: Database.Database,
  playerId: string,
  points: number,
  reason: string,
  hook?: DomainHooks,
) {
  requirePlayer(db, playerId);
  if (points === 0 || Math.abs(points) > 1_000_000) throw new HttpError(400, 'El ajuste de puntos es inválido.');
  const text = reason.trim() || (points > 0 ? 'Bonificación manual' : 'Deducción manual');
  return runTx(db, () => {
    const fresh = requirePlayer(db, playerId);
    db.prepare('UPDATE players SET total_points = ? WHERE id = ?').run(Math.max(0, fresh.total_points + points), playerId);
    touch(hook);
    const tx = insertTransaction(db, {
      playerId,
      tournamentId: null,
      seasonId: null,
      matchId: null,
      points,
      reason: text,
      sourceType: 'manual',
    });
    return { player: mapPlayer(requirePlayer(db, playerId)), transaction: mapTransaction(tx) };
  });
}

export function createTournament(
  db: Database.Database,
  input: { name: string; format: TournamentRow['format']; competitionMode: TournamentRow['competition_mode']; eventDate: string },
) {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO tournaments (
       id, name, format, tournament_type, competition_mode, status, current_round, event_date, created_at
     ) VALUES (?, ?, ?, 'local', ?, 'pending', 0, ?, ?)`,
  ).run(id, input.name, input.format, input.competitionMode, input.eventDate, nowIso());
  return mapTournament(requireTournament(db, id));
}

export function updateTournament(
  db: Database.Database,
  id: string,
  patch: { status?: TournamentRow['status']; currentRound?: number },
) {
  const current = requireTournament(db, id);
  const status = patch.status ?? current.status;
  const currentRound = patch.currentRound ?? current.current_round;
  if (currentRound < 0 || currentRound > 1000) throw new HttpError(400, 'La ronda es inválida.');
  db.prepare('UPDATE tournaments SET status = ?, current_round = ? WHERE id = ?').run(status, currentRound, id);
  return mapTournament(requireTournament(db, id));
}

export function finishTournament(db: Database.Database, id: string) {
  requireTournament(db, id);
  return updateTournament(db, id, { status: 'completed' });
}

export function deleteTournament(db: Database.Database, id: string): void {
  requireTournament(db, id);
  runTx(db, () => {
    revertTournamentTx(db, id);
    db.prepare('DELETE FROM tournaments WHERE id = ?').run(id);
  });
}

export function addTournamentParticipant(db: Database.Database, tournamentId: string, playerId: string, deckId: string | null) {
  requireTournament(db, tournamentId);
  requirePlayer(db, playerId);
  if (deckId) {
    const deck = db.prepare('SELECT player_id FROM decks WHERE id = ?').get(deckId) as { player_id: string } | undefined;
    if (!deck || deck.player_id !== playerId) throw new HttpError(400, 'El mazo no pertenece a ese duelista.');
  }
  const id = randomUUID();
  try {
    db.prepare(
      `INSERT INTO tournament_participants (
         id, tournament_id, player_id, deck_id, points_earned, wins, losses, ties
       ) VALUES (?, ?, ?, ?, 0, 0, 0, 0)`,
    ).run(id, tournamentId, playerId, deckId);
  } catch (error) {
    rethrowConstraint(error);
  }
  return mapParticipant(db.prepare('SELECT * FROM tournament_participants WHERE id = ?').get(id) as TournamentParticipantRow);
}

export function removeTournamentParticipant(db: Database.Database, tournamentId: string, participantId: string): void {
  const row = db.prepare('SELECT id FROM tournament_participants WHERE id = ? AND tournament_id = ?').get(participantId, tournamentId);
  if (!row) throw new HttpError(404, 'No encontrado');
  db.prepare('DELETE FROM tournament_participants WHERE id = ?').run(participantId);
}

export function createMatch(
  db: Database.Database,
  tournamentId: string,
  input: { round: number; teamA: string; teamA2: string | null; teamB: string; teamB2: string | null },
) {
  requireTournament(db, tournamentId);
  if (input.round < 1 || input.round > 1000) throw new HttpError(400, 'La ronda es inválida.');
  const ids = presentIds([input.teamA, input.teamA2, input.teamB, input.teamB2]);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Un duelo no puede repetir duelistas.');
  for (const id of ids) requirePlayer(db, id);
  const id = randomUUID();
  try {
    db.prepare(
      `INSERT INTO matches (
         id, tournament_id, round, team_a_player1, team_a_player2, team_b_player1, team_b_player2,
         winner_side, winner_games, loser_games, status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 'pending', ?)`,
    ).run(id, tournamentId, input.round, input.teamA, input.teamA2, input.teamB, input.teamB2, nowIso());
  } catch (error) {
    rethrowConstraint(error);
  }
  return mapMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id) as MatchRow);
}

export function openRound(db: Database.Database, tournamentId: string, pairings: PairingInput[], hook?: DomainHooks) {
  const tournament = requireTournament(db, tournamentId);
  if (tournament.status === 'completed') throw new HttpError(400, 'El torneo ya está finalizado.');
  if (pairings.length === 0 || pairings.length > 64) throw new HttpError(400, 'La ronda no tiene duelos válidos.');

  const seen = new Set<string>();
  for (const pairing of pairings) {
    if (pairing.player_b_id !== null && pairing.player_a_id === pairing.player_b_id) {
      throw new HttpError(400, 'Un duelo no puede tener dos veces al mismo duelista.');
    }
    for (const id of presentIds([pairing.player_a_id, pairing.player_b_id])) {
      if (seen.has(id)) throw new HttpError(400, 'Un duelista no puede aparecer dos veces en la ronda.');
      seen.add(id);
      requirePlayer(db, id);
      requireParticipant(db, tournamentId, id);
    }
  }

  const nextRound = tournament.current_round + 1;
  const format = matchFormatOf(tournament.format);
  const byePoints = format === 'best-of-3' ? pointsFor(format, 2, 0) : pointsFor(format, 1, 0);

  return runTx(db, () => {
    const matches: MatchRow[] = [];
    for (const pairing of pairings) {
      if (pairing.player_b_id === null) {
        awardLocal(db, {
          tournamentId,
          playerId: pairing.player_a_id,
          points: byePoints,
          outcome: 'win',
          reason: `Pase automático - Ronda ${nextRound}`,
          matchId: null,
        });
        continue;
      }
      const id = randomUUID();
      db.prepare(
        `INSERT INTO matches (
           id, tournament_id, round, team_a_player1, team_a_player2, team_b_player1, team_b_player2,
           winner_side, winner_games, loser_games, status, created_at
         ) VALUES (?, ?, ?, ?, NULL, ?, NULL, NULL, NULL, NULL, 'pending', ?)`,
      ).run(id, tournamentId, nextRound, pairing.player_a_id, pairing.player_b_id, nowIso());
      matches.push(db.prepare('SELECT * FROM matches WHERE id = ?').get(id) as MatchRow);
    }
    touch(hook);
    db.prepare(`UPDATE tournaments SET current_round = ?, status = 'active' WHERE id = ?`).run(nextRound, tournamentId);
    return {
      tournament: mapTournament(requireTournament(db, tournamentId)),
      matches: matches.map(mapMatch),
    };
  });
}

export function recordMatchResult(db: Database.Database, matchId: string, games: GameInput[], hook?: DomainHooks) {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as MatchRow | undefined;
  if (!match) throw new HttpError(404, 'No encontrado');
  const tournament = requireTournament(db, match.tournament_id);
  const plan = planMatch(tournament, games);

  const transactions = runTx(db, () => {
    const fresh = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as MatchRow | undefined;
    if (!fresh) throw new HttpError(404, 'No encontrado');
    if (fresh.status === 'completed') revertMatchTx(db, matchId);
    const current = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as MatchRow;
    const written = applyMatchPlan(db, current, tournament, games, plan);
    touch(hook);
    return written;
  });

  return {
    match: mapMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as MatchRow),
    duels: (db.prepare('SELECT * FROM match_duels WHERE match_id = ? ORDER BY duel_number ASC').all(matchId) as MatchDuelRow[]).map(mapMatchDuel),
    transactions: transactions.map(mapTransaction),
  };
}

export function revertMatch(db: Database.Database, matchId: string) {
  const match = db.prepare('SELECT id FROM matches WHERE id = ?').get(matchId);
  if (!match) throw new HttpError(404, 'No encontrado');
  runTx(db, () => {
    revertMatchTx(db, matchId);
  });
  return mapMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as MatchRow);
}

export function createBracket(db: Database.Database, tournamentId: string, seeds: BracketSeedInput[]) {
  requireTournament(db, tournamentId);
  if (seeds.length === 0 || seeds.length > 256) throw new HttpError(400, 'La grilla es inválida.');
  const occupied = db.prepare('SELECT COUNT(*) AS n FROM bracket_matches WHERE tournament_id = ?').get(tournamentId) as { n: number };
  if (occupied.n > 0) throw new HttpError(409, 'Ese torneo ya tiene bracket.');

  const slots = new Set<string>();
  const playerIds = new Set<string>();
  for (const seed of seeds) {
    if (seed.round < 1 || seed.round > 32 || seed.position < 1 || seed.position > 256) {
      throw new HttpError(400, 'La grilla es inválida.');
    }
    const key = `${seed.round}:${seed.position}`;
    if (slots.has(key)) throw new HttpError(400, 'La grilla repite un cruce.');
    slots.add(key);
    if (seed.player_a_id && seed.player_a_id === seed.player_b_id) {
      throw new HttpError(400, 'Un cruce no puede repetir duelistas.');
    }
    for (const id of presentIds([seed.player_a_id, seed.player_b_id])) playerIds.add(id);
  }
  for (const id of playerIds) requirePlayer(db, id);

  return runTx(db, () => {
    const insert = db.prepare(
      `INSERT INTO bracket_matches (
         id, tournament_id, round, position, player_a_id, player_b_id, winner_id, is_bye, status
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'pending')`,
    );
    const rows = seeds.map((seed) => ({ ...seed, id: randomUUID() }));
    for (const row of rows) {
      insert.run(row.id, tournamentId, row.round, row.position, row.player_a_id, row.player_b_id, row.is_bye ? 1 : 0);
    }
    for (const row of rows) {
      if (!row.is_bye) continue;
      const winnerId = row.player_a_id ?? row.player_b_id;
      if (!winnerId) continue;
      completeBracket(db, row.id, winnerId);
    }
    const stored = db.prepare(
      'SELECT * FROM bracket_matches WHERE tournament_id = ? ORDER BY round DESC, position ASC',
    ).all(tournamentId) as BracketRow[];
    return stored.map(mapBracket);
  });
}

export function recordBracketResult(db: Database.Database, matchId: string, winnerId: string, hook?: DomainHooks) {
  const existing = db.prepare('SELECT id FROM bracket_matches WHERE id = ?').get(matchId);
  if (!existing) throw new HttpError(404, 'No encontrado');
  requirePlayer(db, winnerId);
  runTx(db, () => {
    completeBracket(db, matchId, winnerId, hook);
  });
  const match = db.prepare('SELECT * FROM bracket_matches WHERE id = ?').get(matchId) as BracketRow;
  return { match: mapBracket(match) };
}

export function createLeague(db: Database.Database, input: { name: string; description: string | null }) {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO leagues (id, name, description, status, created_at) VALUES (?, ?, ?, 'active', ?)`,
  ).run(id, input.name, input.description, nowIso());
  return mapLeague(db.prepare('SELECT * FROM leagues WHERE id = ?').get(id) as LeagueRow);
}

export function createSeason(
  db: Database.Database,
  leagueId: string,
  input: { seasonNumber: number; name: string | null; matchFormat: SeasonRow['match_format']; startedAt: string },
) {
  const league = db.prepare('SELECT id FROM leagues WHERE id = ?').get(leagueId);
  if (!league) throw new HttpError(404, 'No encontrado');
  if (input.seasonNumber < 1 || input.seasonNumber > 1000) throw new HttpError(400, 'El número de temporada es inválido.');
  const id = randomUUID();
  try {
    db.prepare(
      `INSERT INTO seasons (
         id, league_id, season_number, name, match_format, status, started_at, ended_at, created_at
       ) VALUES (?, ?, ?, ?, ?, 'in_progress', ?, NULL, ?)`,
    ).run(id, leagueId, input.seasonNumber, input.name, input.matchFormat, input.startedAt, nowIso());
  } catch (error) {
    rethrowConstraint(error);
  }
  return mapSeason(db.prepare('SELECT * FROM seasons WHERE id = ?').get(id) as SeasonRow);
}

export function addSeasonParticipant(db: Database.Database, seasonId: string, playerId: string) {
  const season = db.prepare('SELECT id FROM seasons WHERE id = ?').get(seasonId);
  if (!season) throw new HttpError(404, 'No encontrado');
  requirePlayer(db, playerId);
  const existing = db.prepare('SELECT player_id FROM season_participants WHERE season_id = ?').all(seasonId) as Array<{ player_id: string }>;
  if (existing.some((row) => row.player_id === playerId)) throw new HttpError(409, 'Ese duelista ya está inscripto.');

  return runTx(db, () => {
    db.prepare(
      `INSERT INTO season_participants (season_id, player_id, points, wins, losses, joined_at)
       VALUES (?, ?, 0, 0, 0, ?)`,
    ).run(seasonId, playerId, nowIso());
    const duels: LeagueDuelRow[] = [];
    const insert = db.prepare(
      `INSERT INTO league_duels (
         id, season_id, player_a_id, player_b_id, winner_id, winner_games, loser_games, status, played_at, created_at
       ) VALUES (?, ?, ?, ?, NULL, NULL, NULL, 'pending', NULL, ?)`,
    );
    for (const other of existing) {
      const id = randomUUID();
      insert.run(id, seasonId, playerId, other.player_id, nowIso());
      duels.push(db.prepare('SELECT * FROM league_duels WHERE id = ?').get(id) as LeagueDuelRow);
    }
    const participant = db.prepare(
      'SELECT * FROM season_participants WHERE season_id = ? AND player_id = ?',
    ).get(seasonId, playerId) as SeasonParticipantRow;
    return { participant: mapSeasonParticipant(participant), duels: duels.map(mapLeagueDuel) };
  });
}

export function createLeagueDuel(db: Database.Database, seasonId: string, playerAId: string, playerBId: string) {
  const season = db.prepare('SELECT id FROM seasons WHERE id = ?').get(seasonId);
  if (!season) throw new HttpError(404, 'No encontrado');
  if (playerAId === playerBId) throw new HttpError(400, 'Un duelo no puede tener dos veces al mismo duelista.');
  requirePlayer(db, playerAId);
  requirePlayer(db, playerBId);
  const id = randomUUID();
  try {
    db.prepare(
      `INSERT INTO league_duels (
         id, season_id, player_a_id, player_b_id, winner_id, winner_games, loser_games, status, played_at, created_at
       ) VALUES (?, ?, ?, ?, NULL, NULL, NULL, 'pending', NULL, ?)`,
    ).run(id, seasonId, playerAId, playerBId, nowIso());
  } catch (error) {
    rethrowConstraint(error);
  }
  return mapLeagueDuel(db.prepare('SELECT * FROM league_duels WHERE id = ?').get(id) as LeagueDuelRow);
}

export function registerLeagueDuelResult(
  db: Database.Database,
  duelId: string,
  input: { winnerId: string; winnerGames: number; loserGames: number; playedAt?: string },
  hook?: DomainHooks,
) {
  const duel = db.prepare('SELECT * FROM league_duels WHERE id = ?').get(duelId) as LeagueDuelRow | undefined;
  if (!duel) throw new HttpError(404, 'No encontrado');
  if (duel.status === 'completed') throw new HttpError(400, 'Ese duelo ya tiene resultado.');
  const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(duel.season_id) as SeasonRow | undefined;
  if (!season) throw new HttpError(404, 'No encontrado');
  if (input.winnerId !== duel.player_a_id && input.winnerId !== duel.player_b_id) {
    throw new HttpError(400, 'El ganador tiene que ser uno de los dos duelistas.');
  }
  if (input.winnerGames < 0 || input.winnerGames > 2 || input.loserGames < 0 || input.loserGames > 2) {
    throw new HttpError(400, 'Los juegos tienen que estar entre 0 y 2.');
  }
  const format = season.match_format;
  if (format === 'best-of-1' && !(input.winnerGames === 1 && input.loserGames === 0)) {
    throw new HttpError(400, 'Marcador inválido.');
  }
  if (format === 'best-of-3' && input.winnerGames !== 2) throw new HttpError(400, 'Marcador inválido.');

  const aWins = input.winnerId === duel.player_a_id ? input.winnerGames : input.loserGames;
  const bWins = input.winnerId === duel.player_b_id ? input.winnerGames : input.loserGames;
  const aPts = pointsFor(format, aWins, bWins);
  const bPts = pointsFor(format, bWins, aWins);
  const playedAt = input.playedAt ?? today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(playedAt)) throw new HttpError(400, 'La fecha es inválida.');

  const readyA = db.prepare(
    'SELECT player_id FROM season_participants WHERE season_id = ? AND player_id = ?',
  ).get(duel.season_id, duel.player_a_id);
  const readyB = db.prepare(
    'SELECT player_id FROM season_participants WHERE season_id = ? AND player_id = ?',
  ).get(duel.season_id, duel.player_b_id);
  if (!readyA || !readyB) throw new HttpError(400, 'Los participantes de la temporada no existen.');

  return runTx(db, () => {
    db.prepare(
      `UPDATE league_duels
       SET winner_id = ?, winner_games = ?, loser_games = ?, status = 'completed', played_at = ?
       WHERE id = ?`,
    ).run(input.winnerId, input.winnerGames, input.loserGames, playedAt, duelId);

    const freshA = db.prepare(
      'SELECT * FROM season_participants WHERE season_id = ? AND player_id = ?',
    ).get(duel.season_id, duel.player_a_id) as SeasonParticipantRow | undefined;
    const freshB = db.prepare(
      'SELECT * FROM season_participants WHERE season_id = ? AND player_id = ?',
    ).get(duel.season_id, duel.player_b_id) as SeasonParticipantRow | undefined;
    if (!freshA || !freshB) throw new HttpError(400, 'Los participantes de la temporada no existen.');

    const aWon = input.winnerId === duel.player_a_id;
    db.prepare(
      `UPDATE season_participants SET points = ?, wins = ?, losses = ? WHERE season_id = ? AND player_id = ?`,
    ).run(freshA.points + aPts, freshA.wins + (aWon ? 1 : 0), freshA.losses + (aWon ? 0 : 1), duel.season_id, duel.player_a_id);
    db.prepare(
      `UPDATE season_participants SET points = ?, wins = ?, losses = ? WHERE season_id = ? AND player_id = ?`,
    ).run(freshB.points + bPts, freshB.wins + (aWon ? 0 : 1), freshB.losses + (aWon ? 1 : 0), duel.season_id, duel.player_b_id);

    const playerA = playerRow(db, duel.player_a_id);
    const playerB = playerRow(db, duel.player_b_id);
    if (!playerA || !playerB) throw new HttpError(400, 'Los duelistas no existen.');
    db.prepare('UPDATE players SET total_points = ?, league_points = ? WHERE id = ?').run(
      Math.max(0, playerA.total_points + aPts),
      Math.max(0, playerA.league_points + aPts),
      duel.player_a_id,
    );
    db.prepare('UPDATE players SET total_points = ?, league_points = ? WHERE id = ?').run(
      Math.max(0, playerB.total_points + bPts),
      Math.max(0, playerB.league_points + bPts),
      duel.player_b_id,
    );
    touch(hook);

    const aReason = `Liga — duelo ${format === 'best-of-3' ? `${aWins}-${bWins}` : aWon ? 'Victoria' : 'Derrota'}`;
    const bReason = `Liga — duelo ${format === 'best-of-3' ? `${bWins}-${aWins}` : aWon ? 'Derrota' : 'Victoria'}`;
    const transactions = [
      insertTransaction(db, {
        playerId: duel.player_a_id,
        tournamentId: null,
        seasonId: duel.season_id,
        matchId: null,
        points: aPts,
        reason: aReason,
        sourceType: 'league',
      }),
      insertTransaction(db, {
        playerId: duel.player_b_id,
        tournamentId: null,
        seasonId: duel.season_id,
        matchId: null,
        points: bPts,
        reason: bReason,
        sourceType: 'league',
      }),
    ];

    return {
      duel: mapLeagueDuel(db.prepare('SELECT * FROM league_duels WHERE id = ?').get(duelId) as LeagueDuelRow),
      participants: [
        mapSeasonParticipant(db.prepare('SELECT * FROM season_participants WHERE season_id = ? AND player_id = ?').get(duel.season_id, duel.player_a_id) as SeasonParticipantRow),
        mapSeasonParticipant(db.prepare('SELECT * FROM season_participants WHERE season_id = ? AND player_id = ?').get(duel.season_id, duel.player_b_id) as SeasonParticipantRow),
      ],
      players: [mapPlayer(requirePlayer(db, duel.player_a_id)), mapPlayer(requirePlayer(db, duel.player_b_id))],
      transactions: transactions.map(mapTransaction),
    };
  });
}
