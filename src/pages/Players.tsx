import { useEffect, useState } from 'react';
import { Users, Plus, Search, Star, CreditCard as Edit2, Trash2, X, Check } from 'lucide-react';
import { getPlayers, writesEnabled } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Player } from '../lib/database.types';
import { t } from '../lib/i18n';

interface PlayersProps {
  onNavigate: (page: string, id?: string) => void;
}

export default function Players({ onNavigate }: PlayersProps) {
  const { canEdit: isAdmin } = useAuth();
  const canEdit = isAdmin && writesEnabled;
  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', photo_url: '' });
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      setPlayers(await getPlayers());
    } catch {
      setPlayers([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate() {
    if (!form.name.trim()) return;
    setSaving(true);
    await supabase.from('players').insert({ name: form.name.trim(), photo_url: form.photo_url.trim() });
    setForm({ name: '', photo_url: '' });
    setShowForm(false);
    setSaving(false);
    load();
  }

  async function handleDelete(id: string) {
    await supabase.from('players').delete().eq('id', id);
    setDeleteConfirm(null);
    load();
  }

  const filtered = players.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));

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
            <Users className="w-5 h-5 text-gray-950" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{t.players.title}</h1>
            <p className="text-gray-400 text-sm">{t.players.registered(players.length)}</p>
          </div>
        </div>
        {canEdit && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors shadow-md shadow-amber-500/20 text-sm"
          >
            <Plus className="w-4 h-4" />
            {t.players.addDuelist}
          </button>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder={t.players.searchPlaceholder}
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-500"
        />
      </div>

      {/* Add form */}
      {canEdit && showForm && (
        <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-5 space-y-4">
          <h3 className="text-white font-semibold">{t.players.newDuelist}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.common.nameRequired}</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder={t.players.namePlaceholder}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-600 text-sm"
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
              />
            </div>
            <div>
              <label className="text-gray-400 text-xs font-medium block mb-1.5">{t.players.photoUrl}</label>
              <input
                type="text"
                value={form.photo_url}
                onChange={e => setForm(f => ({ ...f, photo_url: e.target.value }))}
                placeholder="https://..."
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 transition-colors placeholder-gray-600 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => { setShowForm(false); setForm({ name: '', photo_url: '' }); }}
              className="flex items-center gap-2 text-gray-400 hover:text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
            >
              <X className="w-4 h-4" /> {t.common.cancel}
            </button>
            <button
              onClick={handleCreate}
              disabled={saving || !form.name.trim()}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
            >
              <Check className="w-4 h-4" /> {saving ? t.common.saving : t.common.create}
            </button>
          </div>
        </div>
      )}

      {/* Players grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>{search ? t.players.noSearchResults : t.players.empty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(player => (
            <div
              key={player.id}
              className="bg-gray-900 border border-gray-800 rounded-xl p-5 hover:border-amber-500/40 transition-all duration-200 group"
            >
              <div className="flex items-start justify-between mb-4">
                <button
                  onClick={() => onNavigate('player', player.id)}
                  className="flex items-center gap-3 flex-1 min-w-0"
                >
                  <div className="w-12 h-12 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0 border-2 border-gray-600 group-hover:border-amber-500/50 transition-colors">
                    {player.photo_url ? (
                      <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-6 h-6 text-gray-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-white font-semibold truncate group-hover:text-amber-400 transition-colors">{player.name}</p>
                    <p className="text-gray-500 text-xs">{t.players.since(new Date(player.created_at).toLocaleDateString('es'))}</p>
                  </div>
                </button>
                {canEdit && (
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                    <button
                      onClick={() => onNavigate('player', player.id)}
                      className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {deleteConfirm === player.id ? (
                      <div className="flex gap-1">
                        <button onClick={() => handleDelete(player.id)} className="p-1.5 text-red-400 hover:bg-red-400/10 rounded-lg transition-colors">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setDeleteConfirm(null)} className="p-1.5 text-gray-400 hover:bg-gray-700 rounded-lg transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeleteConfirm(player.id)}
                        className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-gray-800">
                <div className="flex items-center gap-1">
                  <Star className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-400 font-bold text-lg">{player.total_points}</span>
                  <span className="text-gray-500 text-xs">{t.common.pts}</span>
                </div>
                <button
                  onClick={() => onNavigate('player', player.id)}
                  className="text-xs text-gray-400 hover:text-amber-400 transition-colors"
                >
                  {t.players.viewProfile}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
