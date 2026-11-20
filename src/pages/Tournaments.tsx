import { useEffect, useState } from 'react';
import { Swords, Plus, X, Check, Clock, Play, Trophy, ChevronRight } from 'lucide-react';
import { getTournaments, writesEnabled } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Tournament, TournamentFormat } from '../lib/database.types';
import { formatEventDate, todayDateInputValue } from '../lib/dates';
import { t, tournamentFormatLabel, tournamentStatusLabel } from '../lib/i18n';

interface TournamentsProps {
  onNavigate: (page: string, id?: string) => void;
}

export default function Tournaments({ onNavigate }: TournamentsProps) {
  const { canEdit: isAdmin } = useAuth();
  const canEdit = isAdmin && writesEnabled;
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    format: '1v1' as TournamentFormat,
    competition_mode: 'rounds' as 'rounds' | 'elimination',
    event_date: todayDateInputValue(),
  });
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'active' | 'completed'>('all');

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      setTournaments(await getTournaments());
    } catch {
      setTournaments([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate() {
    if (!form.name.trim()) return;
    setSaving(true);
    await supabase.from('tournaments').insert({
      name: form.name.trim(),
      format: form.format,
      competition_mode: form.competition_mode,
      event_date: form.event_date,
    });
    setForm({ name: '', format: '1v1', competition_mode: 'rounds', event_date: todayDateInputValue() });
    setShowForm(false);
    setSaving(false);
    load();
  }

  const statusConfig = {
    pending: { label: tournamentStatusLabel('pending'), Icon: Clock, cls: 'bg-gray-700 text-gray-300', dot: 'bg-gray-400' },
    active: { label: tournamentStatusLabel('active'), Icon: Play, cls: 'bg-green-500/15 text-green-400 border border-green-500/30', dot: 'bg-green-400' },
    completed: { label: tournamentStatusLabel('completed'), Icon: Trophy, cls: 'bg-amber-500/15 text-amber-400 border border-amber-500/30', dot: 'bg-amber-400' },
  };

  const filtered = tournaments.filter(t => filter === 'all' || t.status === filter);

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center shadow-md shadow-amber-500/30">
            <Swords className="w-5 h-5 text-gray-950" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{t.tournaments.title}</h1>
            <p className="text-gray-400 text-sm">{t.tournaments.total(tournaments.length)}</p>
          </div>
        </div>
        {canEdit && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors shadow-md shadow-amber-500/20 text-sm"
          >
            <Plus className="w-4 h-4" /> {t.tournaments.newTournament}
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 bg-gray-900 p-1 rounded-xl border border-gray-800 w-fit">
        {(['all', 'pending', 'active', 'completed'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              filter === f ? 'bg-amber-500 text-gray-950 shadow-md shadow-amber-500/20' : 'text-gray-400 hover:text-white'
            }`}
          >
            {t.tournamentFilter[f]}
          </button>
        ))}
      </div>

      {/* Create form */}
      {canEdit && showForm && (
        <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-5 space-y-4">
          <h3 className="text-white font-semibold">{t.tournaments.newTournamentForm}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.nameRequired}</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder={t.tournaments.namePlaceholder}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-600 text-sm"
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
              />
            </div>
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.dateRequired}</label>
              <input
                type="date"
                required
                value={form.event_date}
                onChange={e => setForm(f => ({ ...f, event_date: e.target.value }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors text-sm [color-scheme:dark]"
              />
            </div>
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.format}</label>
              <select
                value={form.format}
                onChange={e => setForm(f => ({ ...f, format: e.target.value as TournamentFormat }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors text-sm"
              >
                <option value="1v1">{t.tournamentFormat['1v1']}</option>
                <option value="best-of-3">{t.tournamentFormat['best-of-3']}</option>
              </select>
            </div>
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.mode}</label>
              <select
                value={form.competition_mode}
                onChange={e => setForm(f => ({ ...f, competition_mode: e.target.value as 'rounds' | 'elimination' }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors text-sm"
              >
                <option value="rounds">{t.tournaments.competitionMode.rounds}</option>
                <option value="elimination">{t.tournaments.competitionMode.elimination}</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => { setShowForm(false); setForm({ name: '', format: '1v1', competition_mode: 'rounds', event_date: todayDateInputValue() }); }}
              className="flex items-center gap-2 text-gray-400 hover:text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
            >
              <X className="w-4 h-4" /> {t.common.cancel}
            </button>
            <button
              onClick={handleCreate}
              disabled={saving || !form.name.trim()}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
            >
              <Check className="w-4 h-4" /> {saving ? t.common.creating : t.common.create}
            </button>
          </div>
        </div>
      )}

      {/* Tournament list */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Swords className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>{filter === 'all' ? t.tournaments.emptyAll : t.tournaments.emptyFilter(t.tournamentFilter[filter])}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(tor => {
            const cfg = statusConfig[tor.status];
            return (
              <button
                key={tor.id}
                onClick={() => onNavigate('tournament', tor.id)}
                className="w-full bg-gray-900 border border-gray-800 hover:border-amber-500/40 rounded-xl p-5 text-left transition-all duration-200 group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-gray-800 flex items-center justify-center flex-shrink-0 group-hover:bg-amber-500/10 transition-colors">
                    <Swords className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-white font-semibold group-hover:text-amber-400 transition-colors truncate">{tor.name}</h3>
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium flex-shrink-0 ${cfg.cls}`}>
                        <span className={`inline-block w-1.5 h-1.5 rounded-full ${cfg.dot} mr-1.5`} />
                        {cfg.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-gray-400 text-xs">
                      <span>{tournamentFormatLabel(tor.format)}</span>
                      {tor.current_round > 0 && <span>{t.common.round} {tor.current_round}</span>}
                      <span>{formatEventDate(tor.event_date)}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-600 group-hover:text-amber-400 transition-colors flex-shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
