import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { LeagueDuel } from '../lib/database.types';
import { registerLeagueDuelResult } from '../lib/leaguePoints';
import type { MatchFormat } from '../lib/matchScoring';
import { t } from '../lib/i18n';

export default function LeagueDuelRecorder(props: {
  duel: LeagueDuel;
  playerAName: string;
  playerBName: string;
  format: MatchFormat;
  seasonId: string;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const [duelResults, setDuelResults] = useState<Record<number, 'a' | 'b'>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxDuels = props.format === 'best-of-3' ? 3 : 1;

  const aWins = Object.values(duelResults).filter(v => v === 'a').length;
  const bWins = Object.values(duelResults).filter(v => v === 'b').length;

  const canSubmit =
    props.format === 'best-of-3'
      ? aWins >= 2 || bWins >= 2
      : duelResults[1] === 'a' || duelResults[1] === 'b';

  async function submit() {
    setError(null);

    let winnerId: string;
    let winnerGames: number;
    let loserGames: number;

    if (props.format === 'best-of-3') {
      if (aWins >= 2) {
        winnerId = props.duel.player_a_id;
        winnerGames = aWins;
        loserGames = bWins;
      } else if (bWins >= 2) {
        winnerId = props.duel.player_b_id;
        winnerGames = bWins;
        loserGames = aWins;
      } else {
        setError('Registra los duelos hasta que alguien gane 2.');
        return;
      }
    } else {
      const side = duelResults[1];
      if (side === 'a') {
        winnerId = props.duel.player_a_id;
        winnerGames = 1;
        loserGames = 0;
      } else if (side === 'b') {
        winnerId = props.duel.player_b_id;
        winnerGames = 1;
        loserGames = 0;
      } else {
        setError('Selecciona un ganador.');
        return;
      }
    }

    setSaving(true);
    try {
      await registerLeagueDuelResult({
        duelId: props.duel.id,
        seasonId: props.seasonId,
        playerAId: props.duel.player_a_id,
        playerBId: props.duel.player_b_id,
        format: props.format,
        winnerId,
        winnerGames,
        loserGames,
      });
      props.onSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el resultado.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-t border-gray-800 bg-gray-800/50 p-4 space-y-3">
      <p className="text-gray-400 text-xs font-medium uppercase tracking-wider">
        {props.format === 'best-of-3'
          ? t.tournaments.recordDuelsHint
          : t.tournaments.selectMatchResult}
      </p>

      {Array.from({ length: maxDuels }, (_, i) => i + 1).map(duelNum => (
        <div key={duelNum} className="flex items-center gap-2">
          {props.format === 'best-of-3' && (
            <span className="text-gray-500 text-xs w-12">{t.tournaments.duel(duelNum)}</span>
          )}
          <div className="flex gap-2 flex-1">
            {([
              { side: 'a' as const, label: props.playerAName, active: 'bg-green-500 text-white', idle: 'bg-gray-800 hover:bg-gray-700 text-gray-300' },
              { side: 'b' as const, label: props.playerBName, active: 'bg-blue-500 text-white', idle: 'bg-gray-800 hover:bg-gray-700 text-gray-300' },
            ]).map(({ side, label, active, idle }) => (
              <button
                key={side}
                type="button"
                onClick={() => setDuelResults(prev => ({ ...prev, [duelNum]: side }))}
                className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all truncate px-2 ${
                  duelResults[duelNum] === side ? active : idle
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}

      {props.format === 'best-of-3' && (aWins > 0 || bWins > 0) && (
        <p className="text-gray-500 text-xs">
          Marcador parcial: {props.playerAName} {aWins} — {bWins} {props.playerBName}
        </p>
      )}

      {error && <p className="text-red-400 text-xs">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={props.onCancel}
          disabled={saving}
          className="flex-1 py-2 text-sm text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors"
        >
          <span className="inline-flex items-center justify-center gap-1">
            <X className="w-3.5 h-3.5" /> {t.common.cancel}
          </span>
        </button>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!canSubmit || saving}
          className="flex-1 flex items-center justify-center gap-2 py-2 text-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-gray-950 font-semibold rounded-lg transition-colors"
        >
          <Check className="w-4 h-4" /> {saving ? t.common.saving : t.common.confirm}
        </button>
      </div>
    </div>
  );
}
