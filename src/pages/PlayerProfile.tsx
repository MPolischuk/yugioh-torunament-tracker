import { useEffect, useState } from 'react';
import { ArrowLeft, Users, Star, Plus, Trash2, X, Check, CreditCard as Edit2, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Player, Deck, CardEntry, TournamentParticipant, Tournament, PointTransaction } from '../lib/database.types';
import { formatEventDate } from '../lib/dates';
import { t, tournamentFormatLabel, tournamentStatusLabel } from '../lib/i18n';

interface PlayerProfileProps {
  playerId: string;
  onBack: () => void;
}

type CardType = 'main' | 'extra' | 'side';

export default function PlayerProfile({ playerId, onBack }: PlayerProfileProps) {
  const { canEdit } = useAuth();
  const [player, setPlayer] = useState<Player | null>(null);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [history, setHistory] = useState<(TournamentParticipant & { tournament: Tournament })[]>([]);
  const [transactions, setTransactions] = useState<PointTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [editingPhoto, setEditingPhoto] = useState(false);
  const [showDeckForm, setShowDeckForm] = useState(false);
  const [deckForm, setDeckForm] = useState({ name: '', archetype: '' });
  const [expandedDeck, setExpandedDeck] = useState<string | null>(null);
  const [cardForm, setCardForm] = useState({ name: '', quantity: '1', type: 'main' as CardType });
  const [addingCardTo, setAddingCardTo] = useState<string | null>(null);
  const [tab, setTab] = useState<'decks' | 'history' | 'points'>('decks');
  const [manualPoints, setManualPoints] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [savingPoints, setSavingPoints] = useState(false);

  useEffect(() => {
    load();
  }, [playerId]);

  async function load() {
    const [playerRes, decksRes, participantsRes, txRes] = await Promise.all([
      supabase.from('players').select('*').eq('id', playerId).maybeSingle(),
      supabase.from('decks').select('*').eq('player_id', playerId).order('created_at', { ascending: false }),
      supabase.from('tournament_participants').select('*, tournament:tournaments(*)').eq('player_id', playerId),
      supabase.from('point_transactions').select('*').eq('player_id', playerId).order('created_at', { ascending: false }).limit(20),
    ]);

    setPlayer(playerRes.data);
    setDecks(decksRes.data ?? []);
    setHistory((participantsRes.data ?? []) as (TournamentParticipant & { tournament: Tournament })[]);
    setTransactions(txRes.data ?? []);
    setLoading(false);
  }

  async function saveName() {
    if (!editName.trim() || !player) return;
    await supabase.from('players').update({ name: editName.trim() }).eq('id', player.id);
    setEditingName(false);
    load();
  }

  async function savePhoto() {
    if (!player) return;
    await supabase.from('players').update({ photo_url: editPhoto.trim() }).eq('id', player.id);
    setEditingPhoto(false);
    load();
  }

  async function createDeck() {
    if (!deckForm.name.trim() || !player) return;
    await supabase.from('decks').insert({ player_id: player.id, name: deckForm.name.trim(), archetype: deckForm.archetype.trim(), card_list: [] });
    setDeckForm({ name: '', archetype: '' });
    setShowDeckForm(false);
    load();
  }

  async function deleteDeck(deckId: string) {
    await supabase.from('decks').delete().eq('id', deckId);
    load();
  }

  async function addCard(deckId: string) {
    if (!cardForm.name.trim()) return;
    const deck = decks.find(d => d.id === deckId);
    if (!deck) return;
    const existing = deck.card_list as CardEntry[];
    const idx = existing.findIndex(c => c.name === cardForm.name.trim() && c.type === cardForm.type);
    let updated: CardEntry[];
    if (idx >= 0) {
      updated = existing.map((c, i) => i === idx ? { ...c, quantity: c.quantity + parseInt(cardForm.quantity) } : c);
    } else {
      updated = [...existing, { name: cardForm.name.trim(), quantity: parseInt(cardForm.quantity) || 1, type: cardForm.type }];
    }
    await supabase.from('decks').update({ card_list: updated }).eq('id', deckId);
    setCardForm({ name: '', quantity: '1', type: 'main' });
    setAddingCardTo(null);
    load();
  }

  async function removeCard(deckId: string, cardName: string, cardType: CardType) {
    const deck = decks.find(d => d.id === deckId);
    if (!deck) return;
    const updated = (deck.card_list as CardEntry[]).filter(c => !(c.name === cardName && c.type === cardType));
    await supabase.from('decks').update({ card_list: updated }).eq('id', deckId);
    load();
  }

  async function addManualPoints() {
    if (!manualPoints || !player) return;
    const pts = parseInt(manualPoints);
    if (isNaN(pts) || pts === 0) return;
    setSavingPoints(true);
    await supabase.from('point_transactions').insert({
      player_id: player.id,
      points: pts,
      reason: manualReason || (pts > 0 ? t.players.manualBonus : t.players.manualDeduction),
    });
    await supabase.from('players').update({ total_points: Math.max(0, player.total_points + pts) }).eq('id', player.id);
    setManualPoints('');
    setManualReason('');
    setSavingPoints(false);
    load();
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!player) return (
    <div className="text-center py-16 text-gray-500">{t.players.notFound}</div>
  );

  const cardsByType = (deck: Deck) => {
    const cards = deck.card_list as CardEntry[];
    return {
      main: cards.filter(c => c.type === 'main'),
      extra: cards.filter(c => c.type === 'extra'),
      side: cards.filter(c => c.type === 'side'),
    };
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm">
        <ArrowLeft className="w-4 h-4" /> {t.players.back}
      </button>

      {/* Profile card */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-transparent" />
        <div className="px-6 pb-6 -mt-10">
          <div className="flex items-end gap-4 mb-4">
            <div className="relative">
              <div className="w-20 h-20 rounded-2xl bg-gray-700 overflow-hidden flex items-center justify-center border-4 border-gray-900 shadow-lg">
                {player.photo_url ? (
                  <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                ) : (
                  <Users className="w-8 h-8 text-gray-400" />
                )}
              </div>
              {canEdit && (
                <button
                  onClick={() => { setEditPhoto(player.photo_url); setEditingPhoto(true); }}
                  className="absolute -bottom-1 -right-1 w-6 h-6 bg-amber-500 rounded-full flex items-center justify-center hover:bg-amber-400 transition-colors"
                >
                  <Edit2 className="w-3 h-3 text-gray-950" />
                </button>
              )}
            </div>
            <div className="flex-1 pb-1">
              {editingName ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    className="bg-gray-800 border border-amber-500 text-white rounded-lg px-3 py-1.5 focus:outline-none text-lg font-bold"
                    onKeyDown={e => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }}
                    autoFocus
                  />
                  <button onClick={saveName} className="text-amber-400 hover:text-amber-300"><Check className="w-4 h-4" /></button>
                  <button onClick={() => setEditingName(false)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-white">{player.name}</h1>
                  {canEdit && (
                    <button onClick={() => { setEditName(player.name); setEditingName(true); }} className="text-gray-500 hover:text-amber-400 transition-colors">
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {editingPhoto && (
            <div className="flex items-center gap-3 mb-4 bg-gray-800 rounded-xl p-3">
              <input
                type="text"
                value={editPhoto}
                onChange={e => setEditPhoto(e.target.value)}
                placeholder={t.players.photoUrlPlaceholder}
                className="flex-1 bg-transparent text-white text-sm focus:outline-none placeholder-gray-500"
                autoFocus
              />
              <button onClick={savePhoto} className="text-amber-400 hover:text-amber-300 text-sm font-medium">{t.common.save}</button>
              <button onClick={() => setEditingPhoto(false)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 text-amber-400" />
            <span className="text-amber-400 font-bold text-2xl">{player.total_points}</span>
            <span className="text-gray-500">{t.players.totalPoints}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-900 p-1 rounded-xl border border-gray-800">
        {(['decks', 'history', 'points'] as const).map(tabKey => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              tab === tabKey ? 'bg-amber-500 text-gray-950 shadow-md shadow-amber-500/20' : 'text-gray-400 hover:text-white'
            }`}
          >
            {tabKey === 'decks' ? t.players.decks : tabKey === 'history' ? t.players.tournamentHistory : t.players.pointsLog}
          </button>
        ))}
      </div>

      {/* Decks tab */}
      {tab === 'decks' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-gray-400 text-sm">{t.players.deckCount(decks.length)}</p>
            {canEdit && (
              <button
                onClick={() => setShowDeckForm(true)}
                className="flex items-center gap-2 text-amber-400 hover:text-amber-300 text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" /> {t.players.addDeck}
              </button>
            )}
          </div>

          {canEdit && showDeckForm && (
            <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-4 space-y-3">
              <h3 className="text-white font-semibold text-sm">{t.players.newDeck}</h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder={t.players.deckNamePlaceholder}
                  value={deckForm.name}
                  onChange={e => setDeckForm(f => ({ ...f, name: e.target.value }))}
                  className="bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 placeholder-gray-600"
                />
                <input
                  type="text"
                  placeholder={t.players.archetypePlaceholder}
                  value={deckForm.archetype}
                  onChange={e => setDeckForm(f => ({ ...f, archetype: e.target.value }))}
                  className="bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 placeholder-gray-600"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button onClick={() => setShowDeckForm(false)} className="text-gray-400 hover:text-white text-sm px-3 py-1.5 rounded-lg hover:bg-gray-800 transition-colors">{t.common.cancel}</button>
                <button onClick={createDeck} className="bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold text-sm px-4 py-1.5 rounded-lg transition-colors">{t.common.create}</button>
              </div>
            </div>
          )}

          {decks.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>{t.players.noDecks}</p>
            </div>
          ) : decks.map(deck => {
            const cards = cardsByType(deck);
            const mainCount = cards.main.reduce((s, c) => s + c.quantity, 0);
            const extraCount = cards.extra.reduce((s, c) => s + c.quantity, 0);
            const sideCount = cards.side.reduce((s, c) => s + c.quantity, 0);
            const isExpanded = expandedDeck === deck.id;

            return (
              <div key={deck.id} className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-4">
                  <BookOpen className="w-5 h-5 text-amber-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-semibold">{deck.name}</p>
                    {deck.archetype && <p className="text-gray-500 text-xs">{deck.archetype}</p>}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-400">
                    <span>{t.players.main}: <span className="text-white">{mainCount}</span></span>
                    <span>{t.players.extra}: <span className="text-white">{extraCount}</span></span>
                    <span>{t.players.side}: <span className="text-white">{sideCount}</span></span>
                  </div>
                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <button
                        onClick={() => { setAddingCardTo(addingCardTo === deck.id ? null : deck.id); setExpandedDeck(deck.id); }}
                        className="p-1.5 text-gray-400 hover:text-amber-400 hover:bg-gray-800 rounded-lg transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => setExpandedDeck(isExpanded ? null : deck.id)}
                      className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    {canEdit && (
                      <button
                        onClick={() => deleteDeck(deck.id)}
                        className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {canEdit && addingCardTo === deck.id && (
                  <div className="px-4 pb-4 border-t border-gray-800 pt-3 bg-gray-800/40">
                    <div className="flex gap-2 flex-wrap">
                      <input
                        type="text"
                        placeholder={t.players.cardNamePlaceholder}
                        value={cardForm.name}
                        onChange={e => setCardForm(f => ({ ...f, name: e.target.value }))}
                        className="flex-1 min-w-[140px] bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 placeholder-gray-600"
                        onKeyDown={e => e.key === 'Enter' && addCard(deck.id)}
                      />
                      <input
                        type="number"
                        min="1"
                        max="3"
                        value={cardForm.quantity}
                        onChange={e => setCardForm(f => ({ ...f, quantity: e.target.value }))}
                        className="w-16 bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 text-center"
                      />
                      <select
                        value={cardForm.type}
                        onChange={e => setCardForm(f => ({ ...f, type: e.target.value as CardType }))}
                        className="bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
                      >
                        <option value="main">{t.players.main}</option>
                        <option value="extra">{t.players.extra}</option>
                        <option value="side">{t.players.side}</option>
                      </select>
                      <button onClick={() => addCard(deck.id)} className="bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold text-sm px-3 py-2 rounded-lg transition-colors">
                        <Check className="w-4 h-4" />
                      </button>
                      <button onClick={() => setAddingCardTo(null)} className="text-gray-400 hover:text-white p-2 rounded-lg hover:bg-gray-800 transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="border-t border-gray-800">
                    {(['main', 'extra', 'side'] as CardType[]).map(type => {
                      const typeCards = cards[type];
                      if (typeCards.length === 0) return null;
                      return (
                        <div key={type} className="px-4 py-3 border-b border-gray-800 last:border-b-0">
                          <p className="text-gray-400 text-xs font-medium uppercase tracking-wider mb-2">
                            {t.players.deckSection(type === 'main' ? t.players.main : type === 'extra' ? t.players.extra : t.players.side, typeCards.reduce((s, c) => s + c.quantity, 0))}
                          </p>
                          <div className="space-y-1">
                            {typeCards.map(card => (
                              <div key={card.name} className="flex items-center justify-between group/card">
                                <span className="text-gray-300 text-sm">{card.name}</span>
                                <div className="flex items-center gap-2">
                                  <span className="text-gray-500 text-xs">x{card.quantity}</span>
                                  {canEdit && (
                                    <button
                                      onClick={() => removeCard(deck.id, card.name, type)}
                                      className="opacity-0 group-hover/card:opacity-100 p-0.5 text-gray-500 hover:text-red-400 transition-all"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tournament history tab */}
      {tab === 'history' && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="text-center py-12 text-gray-500">{t.players.noHistory}</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-800">
                  <th className="text-left text-gray-400 text-xs font-medium px-6 py-3">{t.common.tournaments}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3">{t.common.points}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.winShort}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.lossShort}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.tieShort}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {history.map(h => (
                  <tr key={h.id}>
                    <td className="px-6 py-4">
                      <p className="text-white font-medium">{h.tournament?.name ?? t.common.unknown}</p>
                      <p className="text-gray-500 text-xs">
                        {h.tournament?.event_date && formatEventDate(h.tournament.event_date)}
                        {h.tournament?.format && ` · ${tournamentFormatLabel(h.tournament.format)}`}
                        {h.tournament?.status && ` · ${tournamentStatusLabel(h.tournament.status)}`}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className="text-amber-400 font-bold">{h.points_earned}</span>
                    </td>
                    <td className="px-4 py-4 text-right text-green-400 font-medium hidden sm:table-cell">{h.wins}</td>
                    <td className="px-4 py-4 text-right text-red-400 font-medium hidden sm:table-cell">{h.losses}</td>
                    <td className="px-4 py-4 text-right text-gray-400 font-medium hidden sm:table-cell">{h.ties}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Points log tab */}
      {tab === 'points' && (
        <div className="space-y-4">
          {canEdit && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
              <h3 className="text-white font-semibold text-sm">{t.players.manualPoints}</h3>
              <div className="flex gap-3 flex-wrap">
                <input
                  type="number"
                  placeholder={t.players.pointsPlaceholder}
                  value={manualPoints}
                  onChange={e => setManualPoints(e.target.value)}
                  className="w-48 bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 placeholder-gray-600"
                />
                <input
                  type="text"
                  placeholder={t.players.reasonPlaceholder}
                  value={manualReason}
                  onChange={e => setManualReason(e.target.value)}
                  className="flex-1 min-w-[160px] bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 placeholder-gray-600"
                />
                <button
                  onClick={addManualPoints}
                  disabled={savingPoints || !manualPoints}
                  className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold text-sm px-4 py-2 rounded-lg transition-colors"
                >
                {t.common.apply}
              </button>
              </div>
            </div>
          )}

          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            {transactions.length === 0 ? (
              <div className="text-center py-12 text-gray-500">{t.players.noTransactions}</div>
            ) : (
              <div className="divide-y divide-gray-800">
                {transactions.map(tx => (
                  <div key={tx.id} className="flex items-center justify-between px-6 py-4">
                    <div>
                      <p className="text-white text-sm font-medium">{tx.reason}</p>
                      <p className="text-gray-500 text-xs">{new Date(tx.created_at).toLocaleString('es')}</p>
                    </div>
                    <span className={`font-bold text-lg ${tx.points > 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {tx.points > 0 ? '+' : ''}{tx.points}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
