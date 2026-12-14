import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, FileText, Pencil, Plus, Save, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Project, Trade, WorkItem } from '../types';
import { getDaysWaiting } from '../utils/dates';
import { evaluateItemDependencies } from '../utils/dependencies';
import { DependencyBadges } from './DependencyBadges';

interface WaitingTabProps {
  items: WorkItem[];
  allItems: WorkItem[];
  docCountByItem: Map<string, number>;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onEditItem: (item: WorkItem) => void;
  onAddNew: () => void;
}

export const WaitingTab: React.FC<WaitingTabProps> = ({
  items,
  allItems,
  docCountByItem,
  projectMap,
  tradeMap,
  onEditItem,
  onAddNew,
}) => {
  const { updateItem, moveItemStatus, markItemDone } = useStore();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Oldest waiting items first so bottlenecks surface immediately
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) =>
      a.status_updated_at.localeCompare(b.status_updated_at)
    );
  }, [items]);

  const startInlineEdit = (item: WorkItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingNoteId(item.id);
    setNoteDraft(item.note || '');
  };

  const saveInlineNote = (itemId: string, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    updateItem(itemId, { note: noteDraft.trim() });
    setEditingNoteId(null);
  };

  if (sortedItems.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]">
        <p className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
          No bottlenecks in Waiting
        </p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500 dark:text-[#94a3b8]">
          Track pending change orders, sub quotes, and owner approvals here with automatic day counters.
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
        >
          <Plus className="h-4 w-4" />
          <span>Log Waiting Item</span>
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {sortedItems.map((item) => {
        const project = projectMap.get(item.project_id);
        const trade = tradeMap.get(item.trade_id);
        const daysWaiting = getDaysWaiting(item.status_updated_at);
        const evaluation = evaluateItemDependencies(item, allItems);
        const isEditingNote = editingNoteId === item.id;

        const daysBadgeTone =
          daysWaiting >= 7
            ? 'bg-rose-500/15 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
            : daysWaiting >= 3
            ? 'bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
            : 'bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-slate-300';

        return (
          <article
            key={item.id}
            onClick={() => onEditItem(item)}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 dark:border-[#334155] dark:bg-[#1e293b] dark:hover:border-slate-600"
          >
            {/* Header row with Trade, Project code, Type, and prominent Xd Waiting Badge */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-[#94a3b8]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      aria-hidden="true"
                    />
                    <span>{trade?.name ?? 'Unassigned'}</span>
                  </span>
                  <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                    {project?.short_code ?? '—'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium">{item.type}</span>
                  {(docCountByItem.get(item.id) ?? 0) > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular inline-flex items-center gap-1 text-[#36784a] dark:text-emerald-400">
                        <FileText className="h-3 w-3" />
                        {docCountByItem.get(item.id)} doc
                        {(docCountByItem.get(item.id) ?? 0) === 1 ? '' : 's'}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-slate-900 dark:text-[#f8fafc]">
                  {item.title}
                </h3>
              </div>

              <div
                className={`font-mono-tabular shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold ${daysBadgeTone}`}
                title={`Waiting for ${daysWaiting} day${daysWaiting === 1 ? '' : 's'}`}
              >
                {daysWaiting}d
              </div>
            </div>

            {/* Prominent One-Line Status Note with Inline Edit */}
            <div className="mt-3" onClick={(e) => e.stopPropagation()}>
              {isEditingNote ? (
                <form onSubmit={(e) => saveInlineNote(item.id, e)} className="flex items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Enter waiting status note..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <button
                    type="submit"
                    aria-label="Save status note"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#36784a] text-white hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                  >
                    <Save className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNoteId(null)}
                    aria-label="Cancel edit"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={(e) => startInlineEdit(item, e)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-left text-sm transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a]/70 dark:hover:border-slate-500"
                >
                  <span
                    className={`truncate ${
                      item.note
                        ? 'font-medium text-slate-800 dark:text-slate-100'
                        : 'italic text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.note || 'Tap to add waiting status note...'}
                  </span>
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-[#94a3b8]" />
                </button>
              )}
            </div>

            <DependencyBadges evaluation={evaluation} onSelectBlocker={onEditItem} />

            {/* One-tap Action / Done buttons */}
            <div
              className="mt-3.5 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-[#334155]/70"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => moveItemStatus(item.id, 'Action')}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a]/70 dark:text-slate-100 dark:hover:bg-[#0f172a]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Move to Action</span>
              </button>
              <button
                type="button"
                onClick={() => markItemDone(item.id)}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#36784a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Mark Done</span>
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
};
