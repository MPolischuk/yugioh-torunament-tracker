import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Plus, X, Check, Users, Shuffle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { LeagueDuel, Player, Season, SeasonParticipant } from '../lib/database.types';
import { t } from '../lib/i18n';
import DaySessionWizard from '../components/DaySessionWizard';
import SeasonDuelList from '../components/SeasonDuelList';
import { getCompletedPairKeys } from '../lib/leagueDuelUtils';
import type { MatchFormat } from '../lib/matchScoring';
import { compareByStanding } from '../lib/rankingSort';

interface SeasonDetailProps {
  seasonId: string;
  onBack: () => void;
  onNavigatePlayer: (id: string) => void;
}

export default function SeasonDetail({ seasonId, onBack, onNavigatePlayer }: SeasonDetailProps) {
  const { canEdit } = useAuth();
  const [season, setSeason] = useState<Season | null>(null);
  const [participants, setParticipants] = useState<(SeasonParticipant & { player: Player })[]>([]);
  const [duels, setDuels] = useState<LeagueDuel[]>([]);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [showRandomizer, setShowRandomizer] = useState(false);
  const [recordingDuelId, setRecordingDuelId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');

  useEffect(() => { void load(); }, [seasonId]);

  async function load() {
    setLoading(true);
    const [seasonRes, participantsRes, duelsRes, playersRes] = await Promise.all([
      supabase.from('seasons').select('*').eq('id', seasonId).maybeSingle(),
      supabase.from('season_participants').select('*, player:players(*)').eq('season_id', seasonId),
      supabase.from('league_duels').select('*').eq('season_id', seasonId).order('created_at', { ascending: false }),
      supabase.from('players').select('*').order('name', { ascending: true }),
    ]);

    setSeason((seasonRes.data as Season) ?? null);
    setParticipants((participantsRes.data ?? []) as (SeasonParticipant & { player: Player })[]);
    setDuels((duelsRes.data ?? []) as LeagueDuel[]);
    setAllPlayers((playersRes.data ?? []) as Player[]);
    setLoading(false);
  }

  const participantPlayers = useMemo(() => participants.map(p => p.player), [participants]);

  const playersById = useMemo(
    () => new Map(participantPlayers.map(p => [p.id, p])),
    [participantPlayers],
  );

  const completedPairKeys = useMemo(() => getCompletedPairKeys(duels), [duels]);

  const seasonActive = season?.status !== 'completed';
  const matchFormat = (season?.match_format ?? 'best-of-1') as MatchFormat;

  const availablePlayers = useMemo(
    () => allPlayers.filter(p => !participants.some(sp => sp.player_id === p.id)),
    [allPlayers, participants],
  );

  function handleRecorded() {
    setRecordingDuelId(null);
    void load();
  }

  async function addParticipant() {
    if (!selectedPlayerId || !season) return;

    setSaving(true);

    await supabase.from('season_participants').insert({
      season_id: seasonId,
      player_id: selectedPlayerId,
      points: 0,
      wins: 0,
      losses: 0,
    });

    const existing = participants.map(p => p.player_id);
    for (const otherId of existing) {
      await supabase.from('league_duels').insert({
        season_id: seasonId,
        player_a_id: selectedPlayerId,
        player_b_id: otherId,
        status: 'pending',
      });
    }

    setSaving(false);
    setShowAdd(false);
    setSelectedPlayerId('');
    void load();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!season) {
    return <div className="text-center py-16 text-gray-500">Temporada no encontrada</div>;
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Volver
      </button>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">
            Temporada {season.season_number}{season.name ? ` — ${season.name}` : ''}
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            {season.match_format === 'best-of-3' ? 'Mejor de 3' : 'Mejor de 1'} ·{' '}
            {season.status === 'completed' ? 'Completada' : 'En curso'}
          </p>
        </div>

        {canEdit && seasonActive && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setShowRandomizer(v => !v);
              }}
              className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-white font-medium px-3 py-2 rounded-lg transition-colors text-sm border border-gray-700"
            >
              <Shuffle className="w-4 h-4" /> Randomizador
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRandomizer(false);
                setShowAdd(true);
              }}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors shadow-md shadow-amber-500/20 text-sm"
            >
              <Plus className="w-4 h-4" /> Agregar duelista
            </button>
          </div>
        )}
      </div>

      {canEdit && showRandomizer && seasonActive && (
        <DaySessionWizard
          players={participantPlayers}
          completedPairKeys={completedPairKeys}
          onClose={() => setShowRandomizer(false)}
        />
      )}

      {canEdit && showAdd && (
        <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-5 space-y-4">
          <h3 className="text-white font-semibold">Agregar duelista</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.duelist}</label>
              <select
                value={selectedPlayerId}
                onChange={e => setSelectedPlayerId(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors text-sm"
              >
                <option value="">Selecciona un duelista...</option>
                {availablePlayers.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={() => { setShowAdd(false); setSelectedPlayerId(''); }}
              className="flex items-center gap-2 text-gray-400 hover:text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
            >
              <X className="w-4 h-4" /> {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => void addParticipant()}
              disabled={saving || !selectedPlayerId}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
            >
              <Check className="w-4 h-4" /> {saving ? t.common.saving : t.common.add}
            </button>
          </div>
        </div>
      )}

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-amber-400" />
          <h3 className="text-white font-semibold">Participantes ({participants.length})</h3>
        </div>
        {participants.length === 0 ? (
          <p className="text-gray-500 text-sm">Aún no hay duelistas en la temporada.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {participants
              .slice()
              .sort((a, b) =>
                compareByStanding(
                  { points: a.points, wins: a.wins, losses: a.losses },
                  { points: b.points, wins: b.wins, losses: b.losses },
                ),
              )
              .map(sp => (
                <button
                  key={sp.player_id}
                  type="button"
                  onClick={() => onNavigatePlayer(sp.player_id)}
                  className="bg-gray-950/40 border border-gray-800 hover:border-amber-500/40 rounded-lg p-3 text-left transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-white font-medium truncate">{sp.player.name}</div>
                      <div className="text-gray-500 text-xs mt-0.5">{sp.wins}V · {sp.losses}D</div>
                    </div>
                    <div className="text-amber-400 font-bold">{sp.points}</div>
                  </div>
                </button>
              ))}
          </div>
        )}
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <h3 className="text-white font-semibold mb-4">Duelos</h3>
        {duels.length === 0 ? (
          <p className="text-gray-500 text-sm">Aún no hay duelos generados. Agrega duelistas para crear el calendario.</p>
        ) : (
          <SeasonDuelList
            duels={duels}
            playersById={playersById}
            format={matchFormat}
            seasonId={seasonId}
            canEdit={canEdit && seasonActive}
            recordingDuelId={recordingDuelId}
            onStartRecord={id => setRecordingDuelId(id)}
            onCancelRecord={() => setRecordingDuelId(null)}
            onRecorded={handleRecorded}
            onNavigatePlayer={onNavigatePlayer}
          />
        )}
      </div>
    </div>
  );
}
