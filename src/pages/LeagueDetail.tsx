import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Plus, X, Check, CalendarDays } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { League, Season } from '../lib/database.types';
import { t } from '../lib/i18n';

interface LeagueDetailProps {
  leagueId: string;
  onBack: () => void;
  onNavigateSeason: (seasonId: string) => void;
}

export default function LeagueDetail({ leagueId, onBack, onNavigateSeason }: LeagueDetailProps) {
  const { canEdit } = useAuth();
  const [league, setLeague] = useState<League | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const nextSeasonNumber = useMemo(() => (seasons.reduce((m, s) => Math.max(m, s.season_number), 0) + 1), [seasons]);
  const [form, setForm] = useState({
    name: '',
    match_format: 'best-of-1' as 'best-of-1' | 'best-of-3',
  });

  useEffect(() => { void load(); }, [leagueId]);

  async function load() {
    setLoading(true);
    const [leagueRes, seasonsRes] = await Promise.all([
      supabase.from('leagues').select('*').eq('id', leagueId).maybeSingle(),
      supabase.from('seasons').select('*').eq('league_id', leagueId).order('season_number', { ascending: false }),
    ]);
    setLeague((leagueRes.data as League) ?? null);
    setSeasons((seasonsRes.data ?? []) as Season[]);
    setLoading(false);
  }

  async function handleCreateSeason() {
    setSaving(true);
    await supabase.from('seasons').insert({
      league_id: leagueId,
      season_number: nextSeasonNumber,
      name: form.name.trim() || null,
      match_format: form.match_format,
      status: 'in_progress',
      started_at: new Date().toISOString().slice(0, 10),
    });
    setSaving(false);
    setShowForm(false);
    setForm({ name: '', match_format: 'best-of-1' });
    load();
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!league) return (
    <div className="text-center py-16 text-gray-500">Liga no encontrada</div>
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Volver
      </button>

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">{league.name}</h1>
          {league.description && <p className="text-gray-400 text-sm mt-1">{league.description}</p>}
        </div>
        {canEdit && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors shadow-md shadow-amber-500/20 text-sm"
          >
            <Plus className="w-4 h-4" /> Nueva temporada
          </button>
        )}
      </div>

      {canEdit && showForm && (
        <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-5 space-y-4">
          <h3 className="text-white font-semibold">Temporada {nextSeasonNumber}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">Nombre (opcional)</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-600 text-sm"
              />
            </div>
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.format}</label>
              <select
                value={form.match_format}
                onChange={e => setForm(f => ({ ...f, match_format: e.target.value as 'best-of-1' | 'best-of-3' }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors text-sm"
              >
                <option value="best-of-1">Mejor de 1</option>
                <option value="best-of-3">Mejor de 3</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => { setShowForm(false); setForm({ name: '', match_format: 'best-of-1' }); }}
              className="flex items-center gap-2 text-gray-400 hover:text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
            >
              <X className="w-4 h-4" /> {t.common.cancel}
            </button>
            <button
              onClick={handleCreateSeason}
              disabled={saving}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
            >
              <Check className="w-4 h-4" /> {saving ? t.common.creating : t.common.create}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {seasons.map(s => (
          <button
            key={s.id}
            onClick={() => onNavigateSeason(s.id)}
            className="w-full bg-gray-900 border border-gray-800 hover:border-amber-500/40 rounded-xl p-5 text-left transition-all duration-200 group"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <h3 className="text-white font-semibold truncate">Temporada {s.season_number}{s.name ? ` — ${s.name}` : ''}</h3>
                </div>
                <p className="text-gray-400 text-xs mt-1">
                  {s.match_format === 'best-of-3' ? 'Mejor de 3' : 'Mejor de 1'} · {s.status === 'completed' ? 'Completada' : 'En curso'}
                </p>
              </div>
              <span className="text-gray-400 text-xs flex-shrink-0">{s.started_at}</span>
            </div>
          </button>
        ))}

        {seasons.length === 0 && (
          <div className="text-center py-16 text-gray-500">
            <p>Aún no hay temporadas.</p>
          </div>
        )}
      </div>
    </div>
  );
}

