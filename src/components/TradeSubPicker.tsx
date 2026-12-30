import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  Pencil,
  Phone,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Subcontractor, Trade } from '../types';

export const TRADE_SWATCH_COLORS = [
  '#475569',
  '#ef4444',
  '#78716c',
  '#d97706',
  '#0284c7',
  '#9333ea',
  '#ca8a04',
  '#0891b2',
  '#0d9488',
  '#db2777',
  '#4f46e5',
  '#b91c1c',
];

interface TradeSubManagementPanelProps {
  mode: 'picker' | 'manage';
  selectedTradeId: string;
  selectedSubcontractorId?: string | null;
  onSelectTrade: (tradeId: string) => void;
  onSelectSubcontractor?: (subcontractorId: string | null) => void;
}

export const TradeSubManagementPanel: React.FC<TradeSubManagementPanelProps> = ({
  mode,
  selectedTradeId,
  selectedSubcontractorId = null,
  onSelectTrade,
  onSelectSubcontractor,
}) => {
  const {
    trades,
    subcontractors,
    addTrade,
    updateTrade,
    deleteTrade,
    addSubcontractor,
    updateSubcontractor,
    deleteSubcontractor,
  } = useStore();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline Trade Edit state
  const [editingTradeId, setEditingTradeId] = useState<string | null>(null);
  const [editTradeName, setEditTradeName] = useState('');
  const [editTradeColor, setEditTradeColor] = useState('#475569');
  const [editTradeSelfPerformed, setEditTradeSelfPerformed] = useState(false);
  const [confirmDeleteTradeId, setConfirmDeleteTradeId] = useState<string | null>(null);

  // Inline Add Trade form
  const [showAddTrade, setShowAddTrade] = useState(false);
  const [newTradeName, setNewTradeName] = useState('');
  const [newTradeColor, setNewTradeColor] = useState('#0284c7');
  const [newTradeSelfPerformed, setNewTradeSelfPerformed] = useState(false);

  // Inline Subcontractor Edit state
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editSubContact, setEditSubContact] = useState('');
  const [editSubPhone, setEditSubPhone] = useState('');
  const [editSubTradeId, setEditSubTradeId] = useState('');
  const [editSubNote, setEditSubNote] = useState('');
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<string | null>(null);

  // Inline Add Subcontractor form
  const [showAddSub, setShowAddSub] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubContact, setNewSubContact] = useState('');
  const [newSubPhone, setNewSubPhone] = useState('');
  const [newSubNote, setNewSubNote] = useState('');

  const resolvedTradeId = useMemo(() => {
    if (trades.some((t) => t.id === selectedTradeId)) return selectedTradeId;
    return trades[0]?.id ?? '';
  }, [trades, selectedTradeId]);

  const selectedTrade = useMemo(
    () => trades.find((t) => t.id === resolvedTradeId) ?? trades[0] ?? null,
    [trades, resolvedTradeId]
  );

  const subCountByTrade = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sub of subcontractors) {
      counts.set(sub.trade_id, (counts.get(sub.trade_id) ?? 0) + 1);
    }
    return counts;
  }, [subcontractors]);

  const tradeSubcontractors = useMemo(
    () => subcontractors.filter((sub) => sub.trade_id === resolvedTradeId),
    [subcontractors, resolvedTradeId]
  );

  const startEditingTrade = (trade: Trade) => {
    setEditingTradeId(trade.id);
    setEditTradeName(trade.name);
    setEditTradeColor(trade.color);
    setEditTradeSelfPerformed(Boolean(trade.is_self_performed));
    setConfirmDeleteTradeId(null);
    setErrorMsg(null);
  };

  const saveTradeEdit = (tradeId: string) => {
    if (!editTradeName.trim()) return;
    updateTrade(tradeId, editTradeName, editTradeColor, editTradeSelfPerformed);
    setEditingTradeId(null);
    setConfirmDeleteTradeId(null);
  };

  const handleDeleteTrade = (tradeId: string) => {
    if (confirmDeleteTradeId !== tradeId) {
      setConfirmDeleteTradeId(tradeId);
      return;
    }
    const fallback = trades.find((t) => t.id !== tradeId);
    const res = deleteTrade(tradeId);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
      return;
    }
    setEditingTradeId(null);
    setConfirmDeleteTradeId(null);
    if (tradeId === resolvedTradeId && fallback) {
      onSelectTrade(fallback.id);
      onSelectSubcontractor?.(null);
    }
  };

  const handleCreateTrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTradeName.trim()) return;
    const created = addTrade(newTradeName, newTradeColor, newTradeSelfPerformed);
    if (created) {
      onSelectTrade(created.id);
      onSelectSubcontractor?.(null);
      setNewTradeName('');
      setNewTradeSelfPerformed(false);
      setShowAddTrade(false);
      setErrorMsg(null);
    }
  };

  const startEditingSub = (sub: Subcontractor) => {
    setEditingSubId(sub.id);
    setEditSubName(sub.name);
    setEditSubContact(sub.contact_name ?? '');
    setEditSubPhone(sub.phone ?? '');
    setEditSubTradeId(sub.trade_id);
    setEditSubNote(sub.note ?? '');
    setConfirmDeleteSubId(null);
  };

  const saveSubEdit = (subId: string) => {
    if (!editSubName.trim()) return;
    updateSubcontractor(subId, {
      name: editSubName,
      contact_name: editSubContact,
      phone: editSubPhone,
      trade_id: editSubTradeId || resolvedTradeId,
      note: editSubNote,
    });
    if (editSubTradeId && editSubTradeId !== resolvedTradeId && selectedSubcontractorId === subId) {
      onSelectTrade(editSubTradeId);
    }
    setEditingSubId(null);
    setConfirmDeleteSubId(null);
  };

  const handleDeleteSub = (subId: string) => {
    if (confirmDeleteSubId !== subId) {
      setConfirmDeleteSubId(subId);
      return;
    }
    deleteSubcontractor(subId);
    if (selectedSubcontractorId === subId) {
      onSelectSubcontractor?.(null);
    }
    setEditingSubId(null);
    setConfirmDeleteSubId(null);
  };

  const handleCreateSub = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !resolvedTradeId) return;
    const created = addSubcontractor({
      trade_id: resolvedTradeId,
      name: newSubName,
      contact_name: newSubContact,
      phone: newSubPhone,
      note: newSubNote,
    });
    if (created) {
      onSelectSubcontractor?.(created.id);
      setNewSubName('');
      setNewSubContact('');
      setNewSubPhone('');
      setNewSubNote('');
      setShowAddSub(false);
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="rounded-lg bg-red-500/15 px-3 py-2 text-[13px] font-semibold text-[#b91c1c] dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* ================================================================= */}
      {/* TRADES LIST + INLINE EDIT / ADD                                   */}
      {/* ================================================================= */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
              {mode === 'picker' ? '1. Select Trade' : 'Trades & Bubble Colors'}
            </h3>
            <p className="text-[12px] text-[#42524a] dark:text-[#94a3b8]">
              {mode === 'picker'
                ? 'Tap a trade to select it and view its subcontractors.'
                : 'Tap a trade to manage its subcontractors; tap the pencil to rename or change color.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAddTrade((prev) => !prev);
              setEditingTradeId(null);
            }}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#80ad95] px-2.5 py-1.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
            <span>Add Trade</span>
          </button>
        </div>

        {showAddTrade && (
          <form
            onSubmit={handleCreateTrade}
            className="mb-2.5 space-y-2 rounded-lg border border-[#80ad95] bg-white p-2.5 dark:bg-[#1e293b]"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="New trade color"
                value={newTradeColor}
                onChange={(e) => setNewTradeColor(e.target.value)}
                className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[#d1dad5] bg-transparent p-0.5 dark:border-[#334155]"
              />
              <input
                type="text"
                autoFocus
                value={newTradeName}
                onChange={(e) => setNewTradeName(e.target.value)}
                placeholder="Trade name (e.g., Masonry, Roofing)..."
                className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {TRADE_SWATCH_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewTradeColor(hex)}
                  style={{ backgroundColor: hex }}
                  aria-label={`Select color ${hex}`}
                  className={`h-6 w-6 rounded-full transition-transform ${
                    newTradeColor === hex
                      ? 'scale-110 ring-2 ring-[#80ad95] ring-offset-2 dark:ring-offset-[#1e293b]'
                      : 'hover:scale-105'
                  }`}
                />
              ))}
            </div>
            <label className="flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
              <span className="text-[13px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                Self-performed (GC / ME)
              </span>
              <input
                type="checkbox"
                checked={newTradeSelfPerformed}
                onChange={(e) => setNewTradeSelfPerformed(e.target.checked)}
                className="h-4 w-4 rounded accent-[#80ad95]"
              />
            </label>
            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setShowAddTrade(false);
                  setNewTradeName('');
                  setNewTradeSelfPerformed(false);
                }}
                className="min-h-[36px] rounded-lg border border-[#d1dad5] px-3 text-[12px] font-semibold text-[#42524a] hover:bg-[#f2f5f3] dark:border-[#334155] dark:text-[#94a3b8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newTradeName.trim()}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#80ad95] px-3 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                <span>Save &amp; Select</span>
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#d1dad5] overflow-hidden rounded-lg border border-[#d1dad5] bg-white dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
          {trades.map((trade) => {
            const isSelected = trade.id === resolvedTradeId;
            const isEditing = editingTradeId === trade.id;
            const subCount = subCountByTrade.get(trade.id) ?? 0;

            return (
              <div
                key={trade.id}
                className={
                  isSelected
                    ? 'bg-[#80ad95]/15 dark:bg-[#80ad95]/15'
                    : 'bg-white dark:bg-[#1e293b]'
                }
              >
                {!isEditing ? (
                  <div className="flex items-center gap-1 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (trade.id !== resolvedTradeId) {
                          onSelectTrade(trade.id);
                          if (selectedSubcontractorId) {
                            const currentSub = subcontractors.find(
                              (s) => s.id === selectedSubcontractorId
                            );
                            if (currentSub && currentSub.trade_id !== trade.id) {
                              onSelectSubcontractor?.(null);
                            }
                          }
                        }
                      }}
                      className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 text-left"
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10"
                        style={{ backgroundColor: trade.color }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                        {trade.name}
                      </span>
                      {trade.is_self_performed && (
                        <span className="shrink-0 rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-wide text-[#0c1d14]">
                          ME
                        </span>
                      )}
                      {subCount > 0 && (
                        <span className="font-mono-tabular shrink-0 rounded bg-[#f2f5f3] px-1.5 py-0.5 text-[11px] font-bold text-[#42524a] dark:bg-[#0f172a] dark:text-[#94a3b8]">
                          {subCount} sub{subCount === 1 ? '' : 's'}
                        </span>
                      )}
                      {isSelected && (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#80ad95] text-[#0c1d14]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => startEditingTrade(trade)}
                      aria-label={`Edit trade ${trade.name}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 p-2.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        aria-label={`Color for ${trade.name}`}
                        value={editTradeColor}
                        onChange={(e) => setEditTradeColor(e.target.value)}
                        className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[#d1dad5] bg-transparent p-0.5 dark:border-[#334155]"
                      />
                      <input
                        type="text"
                        autoFocus
                        value={editTradeName}
                        onChange={(e) => setEditTradeName(e.target.value)}
                        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TRADE_SWATCH_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setEditTradeColor(hex)}
                          style={{ backgroundColor: hex }}
                          aria-label={`Pick color ${hex}`}
                          className={`h-6 w-6 rounded-full transition-transform ${
                            editTradeColor === hex
                              ? 'scale-110 ring-2 ring-[#80ad95] ring-offset-2 dark:ring-offset-[#1e293b]'
                              : 'hover:scale-105'
                          }`}
                        />
                      ))}
                    </div>
                    <label className="flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                      <span className="text-[13px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                        Self-performed (GC / ME)
                      </span>
                      <input
                        type="checkbox"
                        checked={editTradeSelfPerformed}
                        onChange={(e) => setEditTradeSelfPerformed(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#80ad95]"
                      />
                    </label>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {trades.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteTrade(trade.id)}
                          className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-[12px] font-bold transition-colors ${
                            confirmDeleteTradeId === trade.id
                              ? 'bg-[#dc2626] text-white'
                              : 'text-[#dc2626] hover:bg-red-500/10 dark:text-red-400'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>
                            {confirmDeleteTradeId === trade.id ? 'Confirm Delete' : 'Delete'}
                          </span>
                        </button>
                      ) : (
                        <div />
                      )}

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTradeId(null);
                            setConfirmDeleteTradeId(null);
                          }}
                          className="min-h-[34px] rounded-md border border-[#d1dad5] px-2.5 text-[12px] font-semibold text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!editTradeName.trim()}
                          onClick={() => saveTradeEdit(trade.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#80ad95] px-3 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* SUBCONTRACTORS FOR SELECTED TRADE                                 */}
      {/* ================================================================= */}
      {selectedTrade && (
        <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: selectedTrade.color }}
                />
                <h3 className="truncate text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  {mode === 'picker'
                    ? `2. Subcontractor — ${selectedTrade.name}`
                    : `Subcontractors — ${selectedTrade.name}`}
                </h3>
              </div>
              <p className="text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                {mode === 'picker'
                  ? 'Optional — pick a saved crew or add a new sub under this trade.'
                  : 'Saved companies and contacts linked to this trade.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAddSub((prev) => !prev);
                setEditingSubId(null);
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#80ad95] px-2.5 py-1.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
              <span>Add Sub</span>
            </button>
          </div>

          {showAddSub && (
            <form
              onSubmit={handleCreateSub}
              className="mb-2.5 space-y-2 rounded-lg border border-[#80ad95] bg-white p-2.5 dark:bg-[#1e293b]"
            >
              <input
                type="text"
                autoFocus
                required
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder={`Subcontractor / Company name for ${selectedTrade.name}...`}
                className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[14px] font-semibold text-[#111a16] placeholder:font-normal focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={newSubContact}
                  onChange={(e) => setNewSubContact(e.target.value)}
                  placeholder="Contact name (optional)"
                  className="min-h-[38px] rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                />
                <input
                  type="tel"
                  value={newSubPhone}
                  onChange={(e) => setNewSubPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="font-mono-tabular min-h-[38px] rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                />
              </div>
              <input
                type="text"
                value={newSubNote}
                onChange={(e) => setNewSubNote(e.target.value)}
                placeholder="Short note (optional, e.g., preferred crew, lead time)"
                className="min-h-[38px] w-full rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddSub(false);
                    setNewSubName('');
                    setNewSubContact('');
                    setNewSubPhone('');
                    setNewSubNote('');
                  }}
                  className="min-h-[36px] rounded-lg border border-[#d1dad5] px-3 text-[12px] font-semibold text-[#42524a] hover:bg-[#f2f5f3] dark:border-[#334155] dark:text-[#94a3b8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newSubName.trim()}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#80ad95] px-3 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                  <span>{mode === 'picker' ? 'Add & Select' : 'Add Subcontractor'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#d1dad5] overflow-hidden rounded-lg border border-[#d1dad5] bg-white dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
            {mode === 'picker' && (
              <button
                type="button"
                onClick={() => onSelectSubcontractor?.(null)}
                className={`flex min-h-[46px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                  selectedSubcontractorId === null
                    ? 'bg-[#80ad95]/15'
                    : 'hover:bg-[#f2f5f3]/70 dark:hover:bg-[#0f172a]/50'
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-[14px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                    None / Unassigned
                  </span>
                  <span className="block text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                    Track by trade only
                  </span>
                </div>
                {selectedSubcontractorId === null && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#80ad95] text-[#0c1d14]">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
            )}

            {tradeSubcontractors.length === 0 ? (
              <div className="px-3 py-4 text-center text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                No subcontractors saved under {selectedTrade.name} yet. Tap{' '}
                <strong className="text-[#111a16] dark:text-[#f8fafc]">+ Add Sub</strong> to add one.
              </div>
            ) : (
              tradeSubcontractors.map((sub) => {
                const isSelected = mode === 'picker' && selectedSubcontractorId === sub.id;
                const isEditing = editingSubId === sub.id;

                return (
                  <div
                    key={sub.id}
                    className={
                      isSelected
                        ? 'bg-[#80ad95]/15 dark:bg-[#80ad95]/15'
                        : 'bg-white dark:bg-[#1e293b]'
                    }
                  >
                    {!isEditing ? (
                      <div className="flex items-center gap-1 px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (mode === 'picker') {
                              onSelectSubcontractor?.(sub.id);
                            } else {
                              startEditingSub(sub);
                            }
                          }}
                          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 text-left"
                        >
                          <Building2 className="h-4 w-4 shrink-0 text-[#42524a] dark:text-[#94a3b8]" />
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                              {sub.name}
                            </span>
                            {(sub.contact_name || sub.phone) && (
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                                {sub.contact_name && (
                                  <span className="inline-flex items-center gap-1">
                                    <User className="h-3 w-3" />
                                    {sub.contact_name}
                                  </span>
                                )}
                                {sub.phone && (
                                  <span className="font-mono-tabular inline-flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {sub.phone}
                                  </span>
                                )}
                              </span>
                            )}
                            {sub.note && (
                              <span className="block truncate text-[12px] text-[#42524a]/80 dark:text-slate-400">
                                {sub.note}
                              </span>
                            )}
                          </div>
                          {isSelected && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#80ad95] text-[#0c1d14]">
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => startEditingSub(sub)}
                          aria-label={`Edit subcontractor ${sub.name}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 p-2.5">
                        <input
                          type="text"
                          autoFocus
                          value={editSubName}
                          onChange={(e) => setEditSubName(e.target.value)}
                          placeholder="Company / Subcontractor name"
                          className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editSubContact}
                            onChange={(e) => setEditSubContact(e.target.value)}
                            placeholder="Contact name"
                            className="min-h-[38px] rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                          />
                          <input
                            type="tel"
                            value={editSubPhone}
                            onChange={(e) => setEditSubPhone(e.target.value)}
                            placeholder="Phone"
                            className="font-mono-tabular min-h-[38px] rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            aria-label="Subcontractor trade"
                            value={editSubTradeId}
                            onChange={(e) => setEditSubTradeId(e.target.value)}
                            className="min-h-[38px] rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[13px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                          >
                            {trades.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editSubNote}
                            onChange={(e) => setEditSubNote(e.target.value)}
                            placeholder="Note"
                            className="min-h-[38px] rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteSub(sub.id)}
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-[12px] font-bold transition-colors ${
                              confirmDeleteSubId === sub.id
                                ? 'bg-[#dc2626] text-white'
                                : 'text-[#dc2626] hover:bg-red-500/10 dark:text-red-400'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>
                              {confirmDeleteSubId === sub.id ? 'Confirm Delete' : 'Delete'}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubId(null);
                                setConfirmDeleteSubId(null);
                              }}
                              className="min-h-[34px] rounded-md border border-[#d1dad5] px-2.5 text-[12px] font-semibold text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editSubName.trim()}
                              onClick={() => saveSubEdit(sub.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#80ad95] px-3 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
                            >
                              <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
};

interface TradeSubPickerOverlayProps {
  isOpen: boolean;
  selectedTradeId: string;
  selectedSubcontractorId: string | null;
  onChange: (tradeId: string, subcontractorId: string | null) => void;
  onClose: () => void;
}

export const TradeSubPickerOverlay: React.FC<TradeSubPickerOverlayProps> = ({
  isOpen,
  selectedTradeId,
  selectedSubcontractorId,
  onChange,
  onClose,
}) => {
  const { trades, subcontractors } = useStore();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentTrade = trades.find((t) => t.id === selectedTradeId);
  const currentSub = selectedSubcontractorId
    ? subcontractors.find((s) => s.id === selectedSubcontractorId)
    : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#f2f5f3] text-[#111a16] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-sub-picker-title"
    >
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#d1dad5] bg-white px-2 sm:px-4 dark:border-[#334155] dark:bg-[#1e293b]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to schedule item"
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg px-2 text-[14px] font-bold text-[#111a16] hover:bg-[#f2f5f3] dark:text-[#f8fafc] dark:hover:bg-[#0f172a]"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <h2
          id="trade-sub-picker-title"
          className="truncate text-[16px] font-bold text-[#111a16] dark:text-[#f8fafc]"
        >
          Select Trade &amp; Subcontractor
        </h2>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close trade picker"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Current Selection Summary Bar */}
      {currentTrade && (
        <div className="shrink-0 border-b border-[#d1dad5] bg-[#f2f5f3] px-3 py-2 text-[13px] dark:border-[#334155] dark:bg-[#0f172a]">
          <div className="mx-auto flex max-w-2xl items-center gap-2">
            <span className="text-[12px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
              Selected:
            </span>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: currentTrade.color }}
            />
            <span className="truncate font-bold text-[#111a16] dark:text-[#f8fafc]">
              {currentTrade.name}
              {currentTrade.is_self_performed ? ' (ME)' : ''}
              {currentSub ? ` · ${currentSub.name}` : ' · Unassigned'}
            </span>
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-4">
        <div className="mx-auto max-w-2xl">
          <TradeSubManagementPanel
            mode="picker"
            selectedTradeId={selectedTradeId}
            selectedSubcontractorId={selectedSubcontractorId}
            onSelectTrade={(nextTradeId) => {
              const keepsSub =
                selectedSubcontractorId &&
                subcontractors.some(
                  (s) => s.id === selectedSubcontractorId && s.trade_id === nextTradeId
                );
              onChange(nextTradeId, keepsSub ? selectedSubcontractorId : null);
            }}
            onSelectSubcontractor={(nextSubId) => {
              onChange(selectedTradeId, nextSubId);
            }}
          />
        </div>
      </div>

      {/* Sticky Bottom Bar */}
      <footer className="sticky bottom-0 z-10 shrink-0 border-t border-[#d1dad5] bg-white px-3 py-2.5 pb-safe sm:px-4 dark:border-[#334155] dark:bg-[#1e293b]">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#80ad95] px-4 text-[16px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] active:scale-[0.99]"
          >
            <Check className="h-5 w-5 stroke-[2.75]" />
            <span>Done</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
