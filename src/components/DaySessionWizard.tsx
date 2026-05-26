import { useMemo, useState } from 'react';
import { Shuffle, X, RefreshCw } from 'lucide-react';
import type { Player } from '../lib/database.types';
import { randomizeDayPairings } from '../lib/leagueScheduler';
import { t } from '../lib/i18n';

export default function DaySessionWizard(props: {
  players: Player[];
  completedPairKeys: Set<string>;
  onClose: () => void;
}) {
  const [presentIds, setPresentIds] = useState<string[]>([]);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  const playersById = useMemo(
    () => new Map(props.players.map(p => [p.id, p])),
    [props.players],
  );

  const pairs = useMemo(
    () => randomizeDayPairings(presentIds, props.completedPairKeys),
    [presentIds, props.completedPairKeys, shuffleSeed],
  );

  const unpairedCount = presentIds.length - pairs.length * 2;

  return (
    <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-5 space-y-4">
      <div>
        <h3 className="text-white font-semibold">Randomizador de jornada</h3>
        <p className="text-gray-500 text-xs mt-1">
          Marca los duelistas presentes para obtener una ronda aleatoria. No repite enfrentamientos ya jugados en la temporada.
          Registra los resultados en la lista de duelos.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {props.players.map(p => {
          const checked = presentIds.includes(p.id);
          return (
            <label
              key={p.id}
              className="flex items-center gap-2 text-sm text-gray-300 bg-gray-950/40 border border-gray-800 rounded-lg px-3 py-2 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  setPresentIds(ids =>
                    checked ? ids.filter(x => x !== p.id) : [...ids, p.id],
                  )
                }
              />
              <span className="truncate">{p.name}</span>
            </label>
          );
        })}
      </div>

      <div className="bg-gray-950/40 border border-gray-800 rounded-lg p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-gray-400 text-xs font-medium">
            <Shuffle className="w-3.5 h-3.5" /> Ronda sugerida ({pairs.length} duelo{pairs.length !== 1 ? 's' : ''})
          </div>
          {presentIds.length >= 2 && (
            <button
              type="button"
              onClick={() => setShuffleSeed(s => s + 1)}
              className="flex items-center gap-1 text-amber-400 hover:text-amber-300 text-xs"
            >
              <RefreshCw className="w-3 h-3" /> Volver a mezclar
            </button>
          )}
        </div>

        {pairs.length === 0 ? (
          <div className="text-gray-500 text-sm">
            {presentIds.length < 2
              ? 'Selecciona al menos 2 presentes.'
              : 'No hay emparejamientos posibles: los presentes ya se enfrentaron entre sí en duelos jugados.'}
          </div>
        ) : (
          <div className="space-y-1.5 text-sm text-gray-300">
            {pairs.map(([a, b], idx) => (
              <div key={`${a}-${b}-${idx}`} className="flex items-center justify-between gap-2">
                <span className="truncate">{playersById.get(a)?.name ?? a}</span>
                <span className="text-gray-500 flex-shrink-0">{t.common.vs}</span>
                <span className="truncate text-right">{playersById.get(b)?.name ?? b}</span>
              </div>
            ))}
          </div>
        )}

        {unpairedCount > 0 && pairs.length > 0 && (
          <p className="text-amber-400/90 text-xs mt-2">
            {unpairedCount} duelista{unpairedCount !== 1 ? 's' : ''} sin emparejar en esta ronda.
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={props.onClose}
          className="flex items-center gap-2 text-gray-400 hover:text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
        >
          <X className="w-4 h-4" /> Cerrar
        </button>
      </div>
    </div>
  );
}
