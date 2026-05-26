export interface BracketMatchSeed {
  round: number;
  position: number;
  player_a_id: string | null;
  player_b_id: string | null;
  is_bye: boolean;
}

function nextPowerOfTwo(n: number) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

export function generateBracket(participantsSeeded: string[]): BracketMatchSeed[] {
  const n = participantsSeeded.length;
  const size = nextPowerOfTwo(n);
  const rounds = Math.log2(size);

  const byes = size - n;
  const withByes: (string | null)[] = [];

  // Simple seeding: keep order as provided (callers can pre-sort by ranking).
  // Top seeds get byes as null opponents.
  for (let i = 0; i < n; i++) withByes.push(participantsSeeded[i]);
  while (withByes.length < size) withByes.push(null);

  const firstRound: BracketMatchSeed[] = [];
  let pos = 1;
  for (let i = 0; i < size; i += 2) {
    const a = withByes[i];
    const b = withByes[i + 1];
    const isBye = Boolean((a && !b) || (!a && b) || (!a && !b));
    firstRound.push({
      round: rounds,
      position: pos++,
      player_a_id: a,
      player_b_id: b,
      is_bye: isBye,
    });
  }

  // Pre-create empty matches for upper rounds
  const upper: BracketMatchSeed[] = [];
  for (let r = rounds - 1; r >= 1; r--) {
    const count = Math.pow(2, r - 1);
    for (let p = 1; p <= count; p++) {
      upper.push({
        round: r,
        position: p,
        player_a_id: null,
        player_b_id: null,
        is_bye: false,
      });
    }
  }

  // If we had byes, we can auto-advance winners into next round slots later in logic.
  void byes;
  return [...firstRound, ...upper];
}

export function getNextMatchSlot(round: number, position: number): { round: number; position: number; side: 'a' | 'b' } {
  const nextRound = round - 1;
  const nextPosition = Math.ceil(position / 2);
  const side: 'a' | 'b' = position % 2 === 1 ? 'a' : 'b';
  return { round: nextRound, position: nextPosition, side };
}

