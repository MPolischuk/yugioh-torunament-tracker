import type { LeagueDuel } from './database.types';

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function findDuelBetween(
  duels: LeagueDuel[],
  playerA: string,
  playerB: string,
): LeagueDuel | undefined {
  return duels.find(
    d =>
      (d.player_a_id === playerA && d.player_b_id === playerB) ||
      (d.player_a_id === playerB && d.player_b_id === playerA),
  );
}

export function getCompletedPairKeys(duels: LeagueDuel[]): Set<string> {
  const keys = new Set<string>();
  for (const d of duels) {
    if (d.status === 'completed') {
      keys.add(pairKey(d.player_a_id, d.player_b_id));
    }
  }
  return keys;
}
