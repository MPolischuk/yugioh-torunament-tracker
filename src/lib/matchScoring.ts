export type MatchFormat = 'best-of-1' | 'best-of-3';

export function getBo3Points(wins: number, losses: number): number {
  if (wins === 2 && losses === 0) return 3;
  if (wins === 2 && losses === 1) return 2;
  if (wins === 1 && losses === 2) return 1;
  if (wins === 0 && losses === 2) return 0;
  throw new Error(`Marcador BO3 inválido: ${wins}-${losses}`);
}

export function getMatchPoints(format: MatchFormat, wins: number, losses: number): number {
  if (format === 'best-of-1') {
    if (wins === 1 && losses === 0) return 1;
    if (wins === 0 && losses === 1) return 0;
    if (wins === 0 && losses === 0) return 0; // empate (solo torneos locales)
    throw new Error(`Marcador BO1 inválido: ${wins}-${losses}`);
  }

  return getBo3Points(wins, losses);
}

