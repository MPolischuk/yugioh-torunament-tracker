import { pairKey } from './leagueDuelUtils';

export function randomizeDayPairings(
  presentPlayerIds: string[],
  completedPairKeys: Set<string> = new Set(),
): [string, string][] {
  if (presentPlayerIds.length < 2) return [];

  const shuffled = [...presentPlayerIds].sort(() => Math.random() - 0.5);
  const pairs: [string, string][] = [];
  const used = new Set<string>();

  for (const a of shuffled) {
    if (used.has(a)) continue;

    const candidates = shuffled.filter(
      id => id !== a && !used.has(id) && !completedPairKeys.has(pairKey(a, id)),
    );
    if (candidates.length === 0) continue;

    const b = candidates[Math.floor(Math.random() * candidates.length)];
    pairs.push([a, b]);
    used.add(a);
    used.add(b);
  }

  return pairs;
}
