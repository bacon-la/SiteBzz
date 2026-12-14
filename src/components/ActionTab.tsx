import React, { useState } from 'react';
import { Calendar, Check, Clock, FileText, Plus, Radar, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Project, Trade, WorkItem } from '../types';
import { formatShortDate } from '../utils/dates';
import { evaluateItemDependencies } from '../utils/dependencies';
import { DependencyBadges } from './DependencyBadges';

interface ActionTabProps {
  items: WorkItem[];
  allItems: WorkItem[];
  docCountByItem: Map<string, number>;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onEditItem: (item: WorkItem) => void;
  onAddNew: () => void;
}

export const ActionTab: React.FC<ActionTabProps> = ({
  items,
  allItems,
  docCountByItem,
  projectMap,
  tradeMap,
  onEditItem,
  onAddNew,
}) => {
  const { markItemDone, moveItemStatus } = useStore();
  const [waitingPromptId, setWaitingPromptId] = useState<string | null>(null);
  const [waitingNoteDraft, setWaitingNoteDraft] = useState('');

  const openWaitingPrompt = (item: WorkItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setWaitingPromptId(item.id);
    setWaitingNoteDraft(item.note || '');
  };

  const confirmMoveToWaiting = (itemId: string, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    moveItemStatus(itemId, 'Waiting', waitingNoteDraft);
    setWaitingPromptId(null);
    setWaitingNoteDraft('');
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]">
        <p className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
          All clear on Action
        </p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500 dark:text-[#94a3b8]">
          No active field tasks match your current filters. Add a task or pull an item from Waiting or Radar.
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1e293b]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Action Item</span>
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {items.map((item) => {
        const project = projectMap.get(item.project_id);
        const trade = tradeMap.get(item.trade_id);
        const evaluation = evaluateItemDependencies(item, allItems);
        const isPromptingWaiting = waitingPromptId === item.id;

        return (
          <article
            key={item.id}
            onClick={() => onEditItem(item)}
            className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-slate-300 dark:border-[#334155] dark:bg-[#1e293b] dark:hover:border-slate-600"
          >
            <div className="flex items-start gap-2.5">
              {/* Completion Checkbox with 44px touch hitbox */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  markItemDone(item.id);
                }}
                aria-label={`Mark "${item.title}" done`}
                className="-ml-2 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-slate-300 bg-transparent text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a]/15 hover:text-[#36784a] dark:border-slate-500 dark:hover:border-[#36784a]">
                  <Check className="h-4 w-4 stroke-[3]" />
                </span>
              </button>

              {/* Main Item Content */}
              <div className="min-w-0 flex-1">
                {/* Quiet Metadata Row: Trade color dot + Trade + Project short-code badge + Type */}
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

                  {item.type !== 'Task' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium">{item.type}</span>
                    </>
                  )}

                  {item.scheduled_date && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 opacity-75" />
                        {formatShortDate(item.scheduled_date)}
                      </span>
                    </>
                  )}

                  {(docCountByItem.get(item.id) ?? 0) > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular inline-flex items-center gap-1 text-[#36784a] dark:text-emerald-400">
                        <FileText className="h-3 w-3" />
                        {docCountByItem.get(item.id)}
                      </span>
                    </>
                  )}
                </div>

                {/* Title */}
                <h3 className="mt-1 text-[15px] font-semibold leading-snug text-slate-900 dark:text-[#f8fafc]">
                  {item.title}
                </h3>

                {/* Optional Note Preview */}
                {item.note && !isPromptingWaiting && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-[#94a3b8]">
                    {item.note}
                  </p>
                )}

                {/* Dependencies & Conflict Flags */}
                <DependencyBadges evaluation={evaluation} onSelectBlocker={onEditItem} />

                {/* Quick Waiting Note Prompt */}
                {isPromptingWaiting ? (
                  <form
                    onSubmit={(e) => confirmMoveToWaiting(item.id, e)}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-[#334155] dark:bg-[#0f172a]"
                  >
                    <label
                      htmlFor={`wait-note-${item.id}`}
                      className="block text-xs font-medium text-slate-600 dark:text-[#94a3b8]"
                    >
                      Quick Waiting status note
                    </label>
                    <input
                      id={`wait-note-${item.id}`}
                      type="text"
                      autoFocus
                      value={waitingNoteDraft}
                      onChange={(e) => setWaitingNoteDraft(e.target.value)}
                      placeholder="e.g., Sent quote to owner, waiting on approval..."
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
                    />
                    <div className="mt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setWaitingPromptId(null)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-[#94a3b8] dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="submit"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#36784a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>Move to Waiting</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  /* Quick Action Row */
                  <div
                    className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-[#334155]/70"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={(e) => openWaitingPrompt(item, e)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a]/60 dark:text-slate-200 dark:hover:bg-[#0f172a]"
                    >
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      <span>Waiting</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItemStatus(item.id, 'Radar')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a]/60 dark:text-slate-200 dark:hover:bg-[#0f172a]"
                    >
                      <Radar className="h-3.5 w-3.5 text-sky-500" />
                      <span>Radar</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};
