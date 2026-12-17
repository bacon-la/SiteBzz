import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ListOrdered,
  Lock,
  Plus,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Project, ScheduleSubView, Trade, WorkItem } from '../types';
import {
  formatAgendaDayHeader,
  formatShortDate,
  getRolling14Days,
} from '../utils/dates';
import { evaluateItemDependencies } from '../utils/dependencies';
import { DependencyBadges } from './DependencyBadges';

interface ScheduleTabProps {
  items: WorkItem[];
  allItems: WorkItem[];
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  subView: ScheduleSubView;
  onChangeSubView: (view: ScheduleSubView) => void;
  onEditItem: (item: WorkItem) => void;
  onAddNew: (presetDate?: string) => void;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  items,
  allItems,
  projectMap,
  tradeMap,
  subView,
  onChangeSubView,
  onEditItem,
  onAddNew,
}) => {
  const { reorderScheduleItem, setItemScheduledDate, markItemDone } = useStore();
  const [expandedBubbleId, setExpandedBubbleId] = useState<string | null>(null);

  // Sequence list: all open items in planned or scheduled stage ordered by sort_order
  const sequenceItems = useMemo(() => {
    return [...items].sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.created_at.localeCompare(b.created_at);
    });
  }, [items]);

  const sequenceIds = useMemo(() => sequenceItems.map((i) => i.id), [sequenceItems]);

  // 14-Day Rolling Agenda buckets
  const rollingDays = useMemo(() => getRolling14Days(), []);
  const firstDay = rollingDays[0];
  const lastDay = rollingDays[rollingDays.length - 1];

  const { dayBuckets, pastDueItems, futureItems } = useMemo(() => {
    const buckets = new Map<string, WorkItem[]>();
    for (const day of rollingDays) {
      buckets.set(day, []);
    }
    const past: WorkItem[] = [];
    const future: WorkItem[] = [];

    const scheduledOnly = sequenceItems.filter(
      (i) => i.stage === 'scheduled' && Boolean(i.scheduled_date)
    );

    for (const item of scheduledOnly) {
      const dateStr = item.scheduled_date!;
      if (buckets.has(dateStr)) {
        buckets.get(dateStr)!.push(item);
      } else if (dateStr < firstDay) {
        past.push(item);
      } else if (dateStr > lastDay) {
        future.push(item);
      }
    }

    past.sort((a, b) => (a.scheduled_date ?? '').localeCompare(b.scheduled_date ?? ''));
    future.sort((a, b) => (a.scheduled_date ?? '').localeCompare(b.scheduled_date ?? ''));

    return { dayBuckets: buckets, pastDueItems: past, futureItems: future };
  }, [sequenceItems, rollingDays, firstDay, lastDay]);

  const scheduledCount = useMemo(
    () => sequenceItems.filter((i) => i.stage === 'scheduled' && i.scheduled_date).length,
    [sequenceItems]
  );
  const plannedCount = sequenceItems.length - scheduledCount;

  const toggleBubbleBlockers = (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedBubbleId((prev) => (prev === itemId ? null : itemId));
  };

  const renderTradeBubble = (item: WorkItem) => {
    const project = projectMap.get(item.project_id);
    const trade = tradeMap.get(item.trade_id);
    const evaluation = evaluateItemDependencies(item, allItems);
    const bgColor = trade?.color ?? '#475569';
    const isBlockerTrayOpen = expandedBubbleId === item.id && evaluation.isBlocked;

    return (
      <div key={item.id} className="space-y-1.5">
        <div
          role="button"
          tabIndex={0}
          onClick={() => onEditItem(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onEditItem(item);
            }
          }}
          style={{ backgroundColor: bgColor }}
          className="group flex w-full cursor-pointer flex-col gap-1 rounded-xl px-3.5 py-2.5 text-left text-white shadow-sm transition-transform hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0f172a]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
                {project?.short_code ?? '—'}
              </span>
              <span className="truncate text-xs font-semibold text-white/90">
                {trade?.name ?? 'Unassigned'}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {evaluation.hasDependencies && evaluation.isReady && (
                <span
                  className="inline-flex items-center gap-1 rounded bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-bold text-white"
                  title="All dependencies complete"
                >
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  <span>Ready</span>
                </span>
              )}

              {evaluation.isBlocked && (
                <button
                  type="button"
                  onClick={(e) => toggleBubbleBlockers(item.id, e)}
                  aria-expanded={isBlockerTrayOpen}
                  title={`Tap to view or complete ${evaluation.openBlockers.length} open blocker(s)`}
                  className="inline-flex items-center gap-1 rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-semibold text-white transition-colors hover:bg-black/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  <span className="tabular-nums">
                    Blocked ({evaluation.openBlockers.length})
                  </span>
                </button>
              )}

              {evaluation.hasConflict && (
                <button
                  type="button"
                  onClick={(e) => toggleBubbleBlockers(item.id, e)}
                  aria-label="Inspect schedule conflict blockers"
                  title={evaluation.conflictReasons.join(' ')}
                  className="inline-flex items-center gap-1 rounded bg-yellow-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 transition-colors hover:bg-yellow-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>Conflict</span>
                </button>
              )}
            </div>
          </div>

          <div className="text-sm font-semibold leading-snug text-white">{item.title}</div>
        </div>

        {/* Compact inline blocker checklist when Blocked(N) or Conflict badge is tapped on a 14-Day bubble */}
        {isBlockerTrayOpen && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs shadow-sm dark:border-[#334155] dark:bg-[#0f172a]">
            {evaluation.hasConflict && (
              <div className="mb-2 space-y-1 border-b border-slate-200 pb-2 text-yellow-800 dark:border-[#334155] dark:text-yellow-300">
                {evaluation.conflictReasons.map((reason, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 leading-snug">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#94a3b8]">
              <span>Open blockers ({evaluation.openBlockers.length})</span>
              <button
                type="button"
                onClick={() => setExpandedBubbleId(null)}
                aria-label="Close blockers list"
                className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <ul className="space-y-1">
              {evaluation.openBlockers.map((blocker) => (
                <li
                  key={blocker.id}
                  className="flex items-center gap-1 rounded-lg transition-colors hover:bg-slate-200/60 dark:hover:bg-[#1e293b]"
                >
                  <button
                    type="button"
                    onClick={() => markItemDone(blocker.id)}
                    aria-label={`Mark blocker "${blocker.title}" complete`}
                    title="Mark blocker complete"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded border-2 border-slate-300 bg-transparent text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a]/15 hover:text-[#36784a] dark:border-slate-500 dark:hover:border-[#36784a]">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditItem(blocker)}
                    className="flex min-h-[36px] min-w-0 flex-1 items-center justify-between gap-2 py-1 pr-2 text-left"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-[#f8fafc]">
                      {blocker.title}
                    </span>
                    <span className="font-mono-tabular shrink-0 text-[11px] text-slate-500 dark:text-[#94a3b8]">
                      {blocker.scheduled_date
                        ? formatShortDate(blocker.scheduled_date)
                        : blocker.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Sub-Toggle: Sequence | 14-Day */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#334155] dark:bg-[#1e293b]">
          <button
            type="button"
            onClick={() => onChangeSubView('sequence')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              subView === 'sequence'
                ? 'bg-[#36784a] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            <ListOrdered className="h-4 w-4" />
            <span>Sequence</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSubView('14day')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              subView === '14day'
                ? 'bg-[#36784a] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span>14-Day</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-[#94a3b8]">
          <span className="tabular-nums">
            <strong className="font-semibold text-slate-800 dark:text-[#f8fafc]">
              {scheduledCount}
            </strong>{' '}
            Scheduled
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            <strong className="font-semibold text-slate-800 dark:text-[#f8fafc]">
              {plannedCount}
            </strong>{' '}
            Planned
          </span>
        </div>
      </div>

      {/* SEQUENCE VIEW */}
      {subView === 'sequence' && (
        <>
          {sequenceItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]">
              <p className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
                No upcoming work in sequence
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500 dark:text-[#94a3b8]">
                Add items as Planned or Scheduled to build out your job sequence and assign dates.
              </p>
              <button
                type="button"
                onClick={() => onAddNew()}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Scheduled Item</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sequenceItems.map((item, idx) => {
                const project = projectMap.get(item.project_id);
                const trade = tradeMap.get(item.trade_id);
                const evaluation = evaluateItemDependencies(item, allItems);
                const isScheduled = item.stage === 'scheduled' && Boolean(item.scheduled_date);

                return (
                  <article
                    key={item.id}
                    onClick={() => onEditItem(item)}
                    className="flex cursor-pointer flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-slate-300 sm:flex-row sm:items-center dark:border-[#334155] dark:bg-[#1e293b] dark:hover:border-slate-600"
                  >
                    {/* Left: Completion Checkbox + Sequence Up/Down Controls + Order Number */}
                    <div
                      className="flex items-center gap-1.5 sm:shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* One-tap Completion Checkbox */}
                      <button
                        type="button"
                        onClick={() => markItemDone(item.id)}
                        aria-label={`Mark "${item.title}" complete`}
                        title="Mark complete"
                        className="-ml-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-slate-300 bg-transparent text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a]/15 hover:text-[#36784a] dark:border-slate-500 dark:hover:border-[#36784a]">
                          <Check className="h-4 w-4 stroke-[3]" />
                        </span>
                      </button>

                      <span className="font-mono-tabular w-6 text-center text-xs font-semibold text-slate-400 dark:text-[#94a3b8]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      <div className="flex items-center gap-1 sm:flex-col">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderScheduleItem(item.id, 'up', sequenceIds)}
                          aria-label={`Move "${item.title}" up`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sequenceItems.length - 1}
                          onClick={() => reorderScheduleItem(item.id, 'down', sequenceIds)}
                          aria-label={`Move "${item.title}" down`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Mobile Stage indicator next to arrows */}
                      <span
                        className={`ml-auto text-xs font-semibold sm:hidden ${
                          isScheduled
                            ? 'text-[#36784a] dark:text-emerald-400'
                            : 'text-slate-400 dark:text-[#94a3b8]'
                        }`}
                      >
                        {isScheduled ? 'Scheduled' : 'Planned'}
                      </span>
                    </div>

                    {/* Center: Item Details */}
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
                        <span>{item.status}</span>

                        {item.type !== 'Task' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.type}</span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1 text-[15px] font-semibold leading-snug text-slate-900 dark:text-[#f8fafc]">
                        {item.title}
                      </h3>

                      <DependencyBadges evaluation={evaluation} onSelectBlocker={onEditItem} />
                    </div>

                    {/* Right: One-Tap Date Picker */}
                    <div
                      className="flex items-center gap-1.5 sm:shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="relative flex flex-1 items-center sm:flex-none">
                        <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-[#94a3b8]" />
                        <input
                          type="date"
                          aria-label={`Schedule date for ${item.title}`}
                          value={item.scheduled_date ?? ''}
                          onChange={(e) =>
                            setItemScheduledDate(item.id, e.target.value || null)
                          }
                          className={`font-mono-tabular min-h-[40px] w-full rounded-lg border pl-8 pr-2.5 text-xs font-medium transition-colors focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] sm:w-[152px] ${
                            isScheduled
                              ? 'border-[#36784a]/50 bg-[#36784a]/10 text-slate-900 dark:border-[#36784a]/60 dark:bg-[#36784a]/15 dark:text-[#f8fafc]'
                              : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                          }`}
                        />
                      </div>

                      {isScheduled && (
                        <button
                          type="button"
                          onClick={() => setItemScheduledDate(item.id, null)}
                          title="Clear date (revert to Planned)"
                          aria-label={`Clear date for ${item.title}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* 14-DAY ROLLING AGENDA VIEW */}
      {subView === '14day' && (
        <div className="space-y-3">
          {/* Past-Due Open Scheduled Items (if any exist prior to today) */}
          {pastDueItems.length > 0 && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5 dark:border-rose-500/30 dark:bg-rose-950/20">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Past Due Open Items ({pastDueItems.length})
                </h3>
                <span className="text-[11px] text-rose-600/80 dark:text-rose-300/80">
                  Tap to edit or complete
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {pastDueItems.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="font-mono-tabular px-1 text-[11px] font-medium text-rose-600 dark:text-rose-300">
                      {formatShortDate(item.scheduled_date)}
                    </div>
                    {renderTradeBubble(item)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rolling 14-Day Vertical Agenda */}
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
            {rollingDays.map((dateStr) => {
              const info = formatAgendaDayHeader(dateStr);
              const dayItems = dayBuckets.get(dateStr) ?? [];

              return (
                <div
                  key={dateStr}
                  className={`flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-start sm:gap-4 ${
                    info.isToday
                      ? 'bg-[#36784a]/[0.07] dark:bg-[#36784a]/[0.12]'
                      : info.isWeekend
                      ? 'bg-slate-50/70 dark:bg-[#0f172a]/35'
                      : ''
                  }`}
                >
                  {/* Day Label Column */}
                  <div className="flex items-center justify-between sm:w-32 sm:shrink-0 sm:flex-col sm:items-start sm:pt-1">
                    <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-sm font-bold ${
                            info.isToday
                              ? 'text-[#36784a] dark:text-emerald-400'
                              : 'text-slate-900 dark:text-[#f8fafc]'
                          }`}
                        >
                          {info.weekday}
                        </span>
                        {info.isToday && (
                          <span className="rounded bg-[#36784a] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Today
                          </span>
                        )}
                        {info.isTomorrow && (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#94a3b8]">
                            Tomorrow
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-[#94a3b8]">
                        {info.monthDay}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddNew(dateStr)}
                      aria-label={`Schedule item on ${info.weekday} ${info.monthDay}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 sm:mt-2 dark:text-slate-500 dark:hover:bg-[#0f172a] dark:hover:text-slate-200"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Trade-Colored Bubbles Column */}
                  <div className="min-w-0 flex-1">
                    {dayItems.length === 0 ? (
                      <div className="flex min-h-[42px] items-center rounded-lg border border-dashed border-slate-200 px-3 text-xs text-slate-400 dark:border-[#334155]/70 dark:text-slate-500">
                        Open day
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {dayItems.map((item) => renderTradeBubble(item))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Beyond 14 Days Scheduled Items (if any) */}
          {futureItems.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-[#334155] dark:bg-[#1e293b]">
              <h3 className="mb-2.5 text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Scheduled Beyond 14 Days ({futureItems.length})
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {futureItems.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="font-mono-tabular px-1 text-[11px] font-medium text-slate-500 dark:text-[#94a3b8]">
                      {formatShortDate(item.scheduled_date)}
                    </div>
                    {renderTradeBubble(item)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
