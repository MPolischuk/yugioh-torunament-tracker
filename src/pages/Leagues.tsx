import { useEffect, useState } from 'react';
import { Plus, X, Check, ChevronRight, Trophy } from 'lucide-react';
import { getLeagues, writesEnabled } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { League } from '../lib/database.types';
import { t } from '../lib/i18n';

interface LeaguesProps {
  onNavigate: (page: string, id?: string) => void;
}

export default function Leagues({ onNavigate }: LeaguesProps) {
  const { canEdit: isAdmin } = useAuth();
  const canEdit = isAdmin && writesEnabled;
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });

  useEffect(() => { void load(); }, []);

  async function load() {
    setLoading(true);
    try {
      setLeagues(await getLeagues());
    } catch {
      setLeagues([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate() {
    if (!form.name.trim()) return;
    setSaving(true);
    await supabase.from('leagues').insert({
      name: form.name.trim(),
      description: form.description.trim() || null,
      status: 'active',
    });
    setSaving(false);
    setShowForm(false);
    setForm({ name: '', description: '' });
    load();
  }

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
            <Trophy className="w-5 h-5 text-gray-950" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Liga</h1>
            <p className="text-gray-400 text-sm">{leagues.length} en total</p>
          </div>
        </div>
        {canEdit && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors shadow-md shadow-amber-500/20 text-sm"
          >
            <Plus className="w-4 h-4" /> Nueva liga
          </button>
        )}
      </div>

      {canEdit && showForm && (
        <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-5 space-y-4">
          <h3 className="text-white font-semibold">Nueva liga</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.nameRequired}</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-600 text-sm"
              />
            </div>
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">Descripción</label>
              <input
                type="text"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-600 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => { setShowForm(false); setForm({ name: '', description: '' }); }}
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

      {leagues.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Trophy className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Aún no hay ligas.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {leagues.map(lg => (
            <button
              key={lg.id}
              onClick={() => onNavigate('league', lg.id)}
              className="w-full bg-gray-900 border border-gray-800 hover:border-amber-500/40 rounded-xl p-5 text-left transition-all duration-200 group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-gray-800 flex items-center justify-center flex-shrink-0 group-hover:bg-amber-500/10 transition-colors">
                  <Trophy className="w-5 h-5 text-amber-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-semibold group-hover:text-amber-400 transition-colors truncate">{lg.name}</h3>
                  {lg.description && <p className="text-gray-400 text-xs mt-1 truncate">{lg.description}</p>}
                </div>
                <ChevronRight className="w-5 h-5 text-gray-600 group-hover:text-amber-400 transition-colors flex-shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

