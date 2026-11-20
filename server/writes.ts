import type { Context, Hono } from 'hono';
import { deleteCookie, getCookie } from 'hono/cookie';
import type Database from 'better-sqlite3';
import { SESSION_COOKIE, readSession } from './auth.ts';
import {
  dateText,
  HttpError,
  oneOf,
  optionalText,
  readJson,
  requiredId,
  requiredInteger,
  requiredText,
  send,
} from './http.ts';
import {
  addSeasonParticipant,
  addTournamentParticipant,
  adjustPlayerPoints,
  createBracket,
  createDeck,
  createLeague,
  createLeagueDuel,
  createMatch,
  createPlayer,
  createSeason,
  createTournament,
  deleteDeck,
  deletePlayer,
  deleteTournament,
  finishTournament,
  normalizeCards,
  openRound,
  recordBracketResult,
  recordMatchResult,
  registerLeagueDuelResult,
  removeTournamentParticipant,
  revertMatch,
  updateDeckCards,
  updatePlayer,
  updateTournament,
  type BracketSeedInput,
  type GameInput,
  type PairingInput,
} from './mutations.ts';

type WriteOptions = {
  sessionSecret: string;
  secureCookie: boolean;
};

function routeId(value: string | undefined, label: string): string {
  return requiredId(value, label);
}

export function registerWrites(app: Hono, db: Database.Database, options: WriteOptions): void {
  function authorized(c: Context): boolean {
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) return false;
    const session = readSession(db, options.sessionSecret, token);
    if (session) return true;
    deleteCookie(c, SESSION_COOKIE, {
      path: '/',
      secure: options.secureCookie,
      sameSite: 'Lax',
      httpOnly: true,
    });
    return false;
  }

  function guarded(work: (c: Context) => Promise<Response> | Response) {
    return async (c: Context) => {
      if (!authorized(c)) return send(c, { error: 'No autenticado' }, 401);
      try {
        return await work(c);
      } catch (error) {
        if (error instanceof HttpError) return send(c, { error: error.message }, error.status);
        console.error(error);
        return send(c, { error: 'Error interno' }, 500);
      }
    };
  }

  app.post('/api/players', guarded(async (c) => {
    const body = await readJson(c);
    const player = createPlayer(db, {
      name: requiredText(body.name, 'El nombre', 120),
      photoUrl: optionalText(body.photo_url, 'La foto', 2000),
    });
    return send(c, player);
  }));

  app.patch('/api/players/:id', guarded(async (c) => {
    const body = await readJson(c);
    if (body.name === undefined && body.photo_url === undefined) {
      throw new HttpError(400, 'No hay cambios.');
    }
    const player = updatePlayer(db, routeId(c.req.param('id'), 'El duelista'), {
      name: body.name === undefined ? undefined : requiredText(body.name, 'El nombre', 120),
      photoUrl: body.photo_url === undefined ? undefined : optionalText(body.photo_url, 'La foto', 2000),
    });
    return send(c, player);
  }));

  app.delete('/api/players/:id', guarded((c) => {
    deletePlayer(db, routeId(c.req.param('id'), 'El duelista'));
    return send(c, { ok: true });
  }));

  app.post('/api/players/:id/decks', guarded(async (c) => {
    const body = await readJson(c);
    const deck = createDeck(db, routeId(c.req.param('id'), 'El duelista'), {
      name: requiredText(body.name, 'El nombre', 120),
      archetype: optionalText(body.archetype, 'El arquetipo', 120),
      cards: body.card_list === undefined ? [] : normalizeCards(body.card_list),
    });
    return send(c, deck);
  }));

  app.patch('/api/players/:id/decks/:deckId', guarded(async (c) => {
    const body = await readJson(c);
    const deck = updateDeckCards(
      db,
      routeId(c.req.param('id'), 'El duelista'),
      routeId(c.req.param('deckId'), 'El mazo'),
      normalizeCards(body.card_list),
    );
    return send(c, deck);
  }));

  app.delete('/api/players/:id/decks/:deckId', guarded((c) => {
    deleteDeck(db, routeId(c.req.param('id'), 'El duelista'), routeId(c.req.param('deckId'), 'El mazo'));
    return send(c, { ok: true });
  }));

  app.post('/api/players/:id/point-adjustments', guarded(async (c) => {
    const body = await readJson(c);
    const result = adjustPlayerPoints(
      db,
      routeId(c.req.param('id'), 'El duelista'),
      requiredInteger(body.points, 'Los puntos'),
      optionalText(body.reason, 'El motivo', 500),
    );
    return send(c, result);
  }));

  app.post('/api/tournaments', guarded(async (c) => {
    const body = await readJson(c);
    const tournament = createTournament(db, {
      name: requiredText(body.name, 'El nombre', 120),
      format: oneOf(body.format, 'El formato', ['1v1', 'best-of-3', '2v2'] as const),
      competitionMode: oneOf(body.competition_mode, 'El modo', ['rounds', 'elimination'] as const),
      eventDate: dateText(body.event_date, 'La fecha'),
    });
    return send(c, tournament);
  }));

  app.patch('/api/tournaments/:id', guarded(async (c) => {
    const body = await readJson(c);
    if (body.status === undefined && body.current_round === undefined) throw new HttpError(400, 'No hay cambios.');
    const tournament = updateTournament(db, routeId(c.req.param('id'), 'El torneo'), {
      status: body.status === undefined ? undefined : oneOf(body.status, 'El estado', ['pending', 'active', 'completed'] as const),
      currentRound: body.current_round === undefined ? undefined : requiredInteger(body.current_round, 'La ronda'),
    });
    return send(c, tournament);
  }));

  app.delete('/api/tournaments/:id', guarded((c) => {
    deleteTournament(db, routeId(c.req.param('id'), 'El torneo'));
    return send(c, { ok: true });
  }));

  app.post('/api/tournaments/:id/participants', guarded(async (c) => {
    const body = await readJson(c);
    const deckId = body.deck_id === undefined || body.deck_id === null ? null : requiredId(body.deck_id, 'El mazo');
    const participant = addTournamentParticipant(
      db,
      routeId(c.req.param('id'), 'El torneo'),
      requiredId(body.player_id, 'El duelista'),
      deckId,
    );
    return send(c, participant);
  }));

  app.delete('/api/tournaments/:id/participants/:participantId', guarded((c) => {
    removeTournamentParticipant(
      db,
      routeId(c.req.param('id'), 'El torneo'),
      routeId(c.req.param('participantId'), 'La inscripción'),
    );
    return send(c, { ok: true });
  }));

  app.post('/api/tournaments/:id/matches', guarded(async (c) => {
    const body = await readJson(c);
    const match = createMatch(db, routeId(c.req.param('id'), 'El torneo'), {
      round: requiredInteger(body.round, 'La ronda'),
      teamA: requiredId(body.team_a_player1, 'El duelista'),
      teamA2: body.team_a_player2 === undefined || body.team_a_player2 === null ? null : requiredId(body.team_a_player2, 'El duelista'),
      teamB: requiredId(body.team_b_player1, 'El duelista'),
      teamB2: body.team_b_player2 === undefined || body.team_b_player2 === null ? null : requiredId(body.team_b_player2, 'El duelista'),
    });
    return send(c, match);
  }));

  app.post('/api/tournaments/:id/rounds', guarded(async (c) => {
    const body = await readJson(c);
    const round = openRound(db, routeId(c.req.param('id'), 'El torneo'), pairingsFrom(body.pairings));
    return send(c, round);
  }));

  app.post('/api/tournaments/:id/bracket', guarded(async (c) => {
    const body = await readJson(c);
    const bracket = createBracket(db, routeId(c.req.param('id'), 'El torneo'), seedsFrom(body.matches));
    return send(c, bracket);
  }));

  app.post('/api/tournaments/:id/finish', guarded((c) => {
    return send(c, finishTournament(db, routeId(c.req.param('id'), 'El torneo')));
  }));

  app.post('/api/matches/:id/result', guarded(async (c) => {
    const body = await readJson(c);
    const result = recordMatchResult(db, routeId(c.req.param('id'), 'El partido'), gamesFrom(body.games));
    return send(c, result);
  }));

  app.post('/api/matches/:id/revert', guarded((c) => {
    return send(c, revertMatch(db, routeId(c.req.param('id'), 'El partido')));
  }));

  app.post('/api/bracket-matches/:id/result', guarded(async (c) => {
    const body = await readJson(c);
    const result = recordBracketResult(
      db,
      routeId(c.req.param('id'), 'El cruce'),
      requiredId(body.winner_id, 'El ganador'),
    );
    return send(c, result);
  }));

  app.post('/api/leagues', guarded(async (c) => {
    const body = await readJson(c);
    const description = optionalText(body.description, 'La descripción', 1000);
    const league = createLeague(db, {
      name: requiredText(body.name, 'El nombre', 120),
      description: description || null,
    });
    return send(c, league);
  }));

  app.post('/api/leagues/:id/seasons', guarded(async (c) => {
    const body = await readJson(c);
    const name = optionalText(body.name, 'El nombre', 120);
    const season = createSeason(db, routeId(c.req.param('id'), 'La liga'), {
      seasonNumber: requiredInteger(body.season_number, 'El número de temporada'),
      name: name || null,
      matchFormat: oneOf(body.match_format, 'El formato', ['best-of-1', 'best-of-3'] as const),
      startedAt: body.started_at === undefined ? new Date().toISOString().slice(0, 10) : dateText(body.started_at, 'La fecha'),
    });
    return send(c, season);
  }));

  app.post('/api/seasons/:id/participants', guarded(async (c) => {
    const body = await readJson(c);
    const result = addSeasonParticipant(
      db,
      routeId(c.req.param('id'), 'La temporada'),
      requiredId(body.player_id, 'El duelista'),
    );
    return send(c, result);
  }));

  app.post('/api/seasons/:id/duels', guarded(async (c) => {
    const body = await readJson(c);
    const duel = createLeagueDuel(
      db,
      routeId(c.req.param('id'), 'La temporada'),
      requiredId(body.player_a_id, 'El duelista'),
      requiredId(body.player_b_id, 'El duelista'),
    );
    return send(c, duel);
  }));

  app.post('/api/league-duels/:id/result', guarded(async (c) => {
    const body = await readJson(c);
    const result = registerLeagueDuelResult(db, routeId(c.req.param('id'), 'El duelo'), {
      winnerId: requiredId(body.winner_id, 'El ganador'),
      winnerGames: requiredInteger(body.winner_games, 'Los juegos'),
      loserGames: requiredInteger(body.loser_games, 'Los juegos'),
      playedAt: body.played_at === undefined ? undefined : dateText(body.played_at, 'La fecha'),
    });
    return send(c, result);
  }));
}

function pairingsFrom(value: unknown): PairingInput[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'La ronda es inválida.');
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new HttpError(400, 'La ronda es inválida.');
    const pairing = item as { player_a_id?: unknown; player_b_id?: unknown };
    return {
      player_a_id: requiredId(pairing.player_a_id, 'El duelista'),
      player_b_id: pairing.player_b_id === null ? null : requiredId(pairing.player_b_id, 'El duelista'),
    };
  });
}

function gamesFrom(value: unknown): GameInput[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'Falta el resultado.');
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new HttpError(400, 'Falta el resultado.');
    const game = item as { duel_number?: unknown; winner_side?: unknown };
    return {
      duel_number: requiredInteger(game.duel_number, 'El juego'),
      winner_side: oneOf(game.winner_side, 'El resultado', ['a', 'b', 'tie'] as const),
    };
  });
}

function seedsFrom(value: unknown): BracketSeedInput[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'La grilla es inválida.');
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new HttpError(400, 'La grilla es inválida.');
    const seed = item as {
      round?: unknown;
      position?: unknown;
      player_a_id?: unknown;
      player_b_id?: unknown;
      is_bye?: unknown;
    };
    if (typeof seed.is_bye !== 'boolean') throw new HttpError(400, 'La grilla es inválida.');
    return {
      round: requiredInteger(seed.round, 'La ronda'),
      position: requiredInteger(seed.position, 'La posición'),
      player_a_id: seed.player_a_id === null ? null : requiredId(seed.player_a_id, 'El duelista'),
      player_b_id: seed.player_b_id === null ? null : requiredId(seed.player_b_id, 'El duelista'),
      is_bye: seed.is_bye,
    };
  });
}
