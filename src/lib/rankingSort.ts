export interface StandingsSortable {
  points: number;
  wins: number;
  losses: number;
}

/** Orden de clasificación: más puntos, menos derrotas, más victorias. */
export function compareByStanding(a: StandingsSortable, b: StandingsSortable): number {
  if (b.points !== a.points) return b.points - a.points;
  if (a.losses !== b.losses) return a.losses - b.losses;
  if (b.wins !== a.wins) return b.wins - a.wins;
  return 0;
}
