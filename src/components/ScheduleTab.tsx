import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarDays,
  Check,
  Clock,
  CornerDownRight,
  ListOrdered,
  Lock,
  Paperclip,
  Plus,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  OwnerType,
  Project,
  ScheduleItem,
  ScheduleSubView,
  TaskItem,
  Trade,
} from '../types';
import {
  formatAgendaDayHeader,
  formatDurationLabel,
  formatShortDate,
  getBusinessSpanDays,
  getEstimatedEndDate,
  getRolling14Days,
  getTodayString,
} from '../utils/dates';
import {
  evaluateScheduleDependencies,
  getScheduleTaskQueue,
} from '../utils/dependencies';
import { DependencyBadges } from './DependencyBadges';

interface ScheduleTabProps {
  items: ScheduleItem[];
  allScheduleItems: ScheduleItem[];
  allTasks: TaskItem[];
  docCountByScheduleItem: Map<string, number>;
  projects: Project[];
  trades: Trade[];
  projectFilter: string;
  tradeFilter: string;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  subView: ScheduleSubView;
  onChangeSubView: (view: ScheduleSubView) => void;
  onOpenScheduleDrawer: (item: ScheduleItem) => void;
  onAddNewWithDate: (presetDate: string) => void;
}

interface DayBubbleOccurrence {
  item: ScheduleItem;
  dayIndex: number; // 1-based
  totalDays: number;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  items,
  allScheduleItems,
  allTasks,
  docCountByScheduleItem,
  projects,
  trades,
  projectFilter,
  tradeFilter,
  projectMap,
  tradeMap,
  subView,
  onChangeSubView,
  onOpenScheduleDrawer,
  onAddNewWithDate,
}) => {
  const {
    addScheduleItem,
    markScheduleItemDone,
    setScheduleItemStartDate,
    reorderScheduleItem,
  } = useStore();

  // Fast Quick-Add Schedule Item bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState(
    projectFilter !== 'ALL' ? projectFilter : projects[0]?.id ?? ''
  );
  const [quickTradeId, setQuickTradeId] = useState(
    tradeFilter !== 'ALL' ? tradeFilter : trades[0]?.id ?? ''
  );
  const [quickDuration, setQuickDuration] = useState('1');
  const [quickOwner, setQuickOwner] = useState<OwnerType>('sub');

  // Expanded inline blocker checklist on 14-day view bubbles
  const [expandedBubbleKey, setExpandedBubbleKey] = useState<string | null>(null);

  // Sync quick-add defaults when global filters change
  React.useEffect(() => {
    if (projectFilter !== 'ALL') {
      setQuickProjectId(projectFilter);
    } else if (!projects.some((p) => p.id === quickProjectId) && projects[0]) {
      setQuickProjectId(projects[0].id);
    }
  }, [projectFilter, projects, quickProjectId]);

  React.useEffect(() => {
    if (tradeFilter !== 'ALL') {
      setQuickTradeId(tradeFilter);
    } else if (!trades.some((t) => t.id === quickTradeId) && trades[0]) {
      setQuickTradeId(trades[0].id);
    }
  }, [tradeFilter, trades, quickTradeId]);

  const orderedItems = useMemo(
    () => [...items].sort((a, b) => a.sort_order - b.sort_order),
    [items]
  );

  const visibleIds = useMemo(() => orderedItems.map((i) => i.id), [orderedItems]);
  const rollingDays = useMemo(() => getRolling14Days(), []);
  const today = getTodayString();

  // Map multi-day scheduled items onto business days Mon-Fri
  const { dayBuckets, overdueItems, beyondItems } = useMemo(() => {
    const buckets = new Map<string, DayBubbleOccurrence[]>();
    for (const day of rollingDays) {
      buckets.set(day, []);
    }

    const lastWindowDay = rollingDays[rollingDays.length - 1];
    const overdue: ScheduleItem[] = [];
    const beyond: ScheduleItem[] = [];

    const scheduledItems = orderedItems.filter(
      (i) => i.stage === 'scheduled' && Boolean(i.start_date)
    );

    for (const item of scheduledItems) {
      const span = getBusinessSpanDays(item.start_date, item.duration_days);
      if (span.length === 0) continue;

      const lastSpanDay = span[span.length - 1];
      const firstSpanDay = span[0];

      if (lastSpanDay < today) {
        overdue.push(item);
        continue;
      }
      if (firstSpanDay > lastWindowDay) {
        beyond.push(item);
        continue;
      }

      span.forEach((dayStr, idx) => {
        const list = buckets.get(dayStr);
        if (list) {
          list.push({
            item,
            dayIndex: idx + 1,
            totalDays: span.length,
          });
        }
      });
    }

    return {
      dayBuckets: buckets,
      overdueItems: overdue,
      beyondItems: beyond,
    };
  }, [orderedItems, rollingDays, today]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = quickTitle.trim();
    if (!cleanTitle) return;

    const targetProject =
      projectFilter !== 'ALL' ? projectFilter : quickProjectId || projects[0]?.id || '';
    const targetTrade = quickTradeId || trades[0]?.id || '';
    const parsedDuration = Number(quickDuration);
    const validDuration =
      Number.isFinite(parsedDuration) && parsedDuration > 0
        ? Math.max(0.5, Math.round(parsedDuration * 2) / 2)
        : 1;

    addScheduleItem({
      project_id: targetProject,
      trade_id: targetTrade,
      title: cleanTitle,
      owner_type: quickOwner,
      duration_days: validDuration,
      stage: 'planned',
      start_date: null,
      depends_on: [],
      status: 'open',
      note: '',
    });

    setQuickTitle('');
  };

  return (
    <div className="space-y-4">
      {/* Sub-view Toggle: Sequence | 14-Day */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Schedule view mode"
          className="inline-grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#334155] dark:bg-[#1e293b]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'sequence'}
            onClick={() => onChangeSubView('sequence')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              subView === 'sequence'
                ? 'bg-[#36784a] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            <ListOrdered className="h-4 w-4" />
            <span>Sequence</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subView === '14day'}
            onClick={() => onChangeSubView('14day')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              subView === '14day'
                ? 'bg-[#36784a] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span>14-Day</span>
          </button>
        </div>

        <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-[#94a3b8]">
          {orderedItems.length} open scope{orderedItems.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* ================================================================= */}
      {/* SEQUENCE VIEW                                                     */}
      {/* ================================================================= */}
      {subView === 'sequence' && (
        <div className="space-y-3">
          {/* Fast Quick-Add Schedule Item Bar */}
          <form
            onSubmit={handleQuickAdd}
            className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-[#334155] dark:bg-[#1e293b]"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Quick-add build scope (e.g., Rough-in master bath plumbing)..."
                aria-label="New schedule item title"
                className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
              <button
                type="submit"
                disabled={!quickTitle.trim()}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#36784a] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d] disabled:opacity-40"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Add Scope</span>
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {projectFilter === 'ALL' && projects.length > 1 && (
                <select
                  aria-label="Quick-add project"
                  value={quickProjectId}
                  onChange={(e) => setQuickProjectId(e.target.value)}
                  className="font-mono-tabular min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.short_code}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Quick-add trade"
                value={quickTradeId}
                onChange={(e) => setQuickTradeId(e.target.value)}
                className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                {trades.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 dark:border-[#334155] dark:bg-[#0f172a]">
                <input
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={quickDuration}
                  onChange={(e) => setQuickDuration(e.target.value)}
                  aria-label="Duration in days"
                  className="font-mono-tabular w-12 bg-transparent text-center text-xs font-semibold text-slate-900 focus:outline-none dark:text-[#f8fafc]"
                />
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94a3b8]">
                  days
                </span>
              </div>

              <div
                role="group"
                aria-label="Owner type"
                className="inline-grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-[#334155] dark:bg-[#0f172a]"
              >
                <button
                  type="button"
                  onClick={() => setQuickOwner('sub')}
                  className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-bold transition-colors ${
                    quickOwner === 'sub'
                      ? 'bg-slate-700 text-white dark:bg-slate-600'
                      : 'text-slate-500 dark:text-[#94a3b8]'
                  }`}
                >
                  SUB
                </button>
                <button
                  type="button"
                  onClick={() => setQuickOwner('me')}
                  className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-bold transition-colors ${
                    quickOwner === 'me'
                      ? 'bg-[#36784a] text-white'
                      : 'text-slate-500 dark:text-[#94a3b8]'
                  }`}
                >
                  ME
                </button>
              </div>
            </div>
          </form>

          {orderedItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]/50">
              <p className="text-sm font-semibold text-slate-800 dark:text-[#f8fafc]">
                No open schedule items match the current filters
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94a3b8]">
                Use the Quick-Add bar above to add a planned build scope.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {orderedItems.map((item, idx) => {
                const proj = projectMap.get(item.project_id);
                const trade = tradeMap.get(item.trade_id);
                const depEval = evaluateScheduleDependencies(item, allScheduleItems);
                const queue = getScheduleTaskQueue(item.id, allTasks);
                const docCount = docCountByScheduleItem.get(item.id) ?? 0;
                const endDate =
                  item.start_date && item.duration_days > 1
                    ? getEstimatedEndDate(item.start_date, item.duration_days)
                    : null;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border bg-white p-3.5 shadow-xs transition-colors dark:bg-[#1e293b] ${
                      depEval.hasConflict
                        ? 'border-amber-500/60'
                        : item.owner_type === 'me'
                        ? 'border-[#36784a]/40'
                        : 'border-slate-200 dark:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {/* Completion Checkbox */}
                      <button
                        type="button"
                        onClick={() => markScheduleItemDone(item.id)}
                        aria-label={`Mark "${item.title}" complete`}
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-slate-300 bg-white text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a] hover:text-white dark:border-slate-500 dark:bg-[#0f172a] dark:hover:border-[#36784a] dark:hover:bg-[#36784a]"
                      >
                        <Check className="h-4 w-4 stroke-[3]" />
                      </button>

                      {/* Reorder Controls */}
                      <div className="flex shrink-0 flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderScheduleItem(item.id, 'up', visibleIds)}
                          aria-label={`Move "${item.title}" up`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedItems.length - 1}
                          onClick={() => reorderScheduleItem(item.id, 'down', visibleIds)}
                          aria-label={`Move "${item.title}" down`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Main Content */}
                      <div className="min-w-0 flex-1">
                        {/* Top Metadata Row */}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                            {proj?.short_code ?? '—'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-[#94a3b8]">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: trade?.color ?? '#475569' }}
                            />
                            <span>{trade?.name ?? 'Trade'}</span>
                          </span>

                          {/* Prominent ME / SUB Tag */}
                          {item.owner_type === 'me' ? (
                            <span className="rounded bg-[#36784a] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                              ME
                            </span>
                          ) : (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                              SUB
                            </span>
                          )}

                          {/* Duration Chip */}
                          <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-[#0f172a] dark:text-slate-300">
                            {formatDurationLabel(item.duration_days)}
                          </span>

                          {docCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-[#94a3b8]">
                              <Paperclip className="h-3 w-3" />
                              <span className="font-mono-tabular">{docCount}</span>
                            </span>
                          )}
                        </div>

                        {/* Title Button -> Opens Drawer */}
                        <button
                          type="button"
                          onClick={() => onOpenScheduleDrawer(item)}
                          className="mt-1 block w-full text-left text-sm font-bold leading-snug text-slate-900 hover:text-[#36784a] sm:text-[15px] dark:text-[#f8fafc] dark:hover:text-emerald-400"
                        >
                          {item.title}
                        </button>

                        {/* Active Child Task Line */}
                        {queue.activeTask ? (
                          <button
                            type="button"
                            onClick={() => onOpenScheduleDrawer(item)}
                            className={`mt-1.5 flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs ${
                              queue.activeTask.waiting_on
                                ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                : 'bg-slate-50 text-slate-700 dark:bg-[#0f172a]/80 dark:text-slate-300'
                            }`}
                          >
                            <CornerDownRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
                            <span className="truncate">
                              <span className="font-semibold">
                                {queue.activeTask.waiting_on ? 'Waiting: ' : 'Now: '}
                              </span>
                              <span>{queue.activeTask.title}</span>
                              {queue.remainingAfterActiveCount > 0 && (
                                <span className="ml-1 font-mono-tabular text-[11px] opacity-70">
                                  (+{queue.remainingAfterActiveCount} queued)
                                </span>
                              )}
                            </span>
                          </button>
                        ) : queue.allPrepDone ? (
                          <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                            <CornerDownRight className="h-3.5 w-3.5 shrink-0" />
                            <span>All prep done</span>
                          </div>
                        ) : null}

                        {/* Date Picker + Dependencies Row */}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 dark:border-[#334155] dark:bg-[#0f172a]">
                              <Calendar className="h-3.5 w-3.5 text-slate-400" />
                              <input
                                type="date"
                                aria-label={`Start date for ${item.title}`}
                                value={item.start_date ?? ''}
                                onChange={(e) =>
                                  setScheduleItemStartDate(item.id, e.target.value || null)
                                }
                                className="font-mono-tabular bg-transparent text-xs font-semibold text-slate-800 focus:outline-none dark:text-[#f8fafc]"
                              />
                              {item.start_date && (
                                <button
                                  type="button"
                                  onClick={() => setScheduleItemStartDate(item.id, null)}
                                  aria-label="Clear start date"
                                  className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>

                            {endDate && (
                              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-[#94a3b8]">
                                → {formatShortDate(endDate)}
                              </span>
                            )}
                          </div>

                          <DependencyBadges
                            evaluation={depEval}
                            onOpenScheduleItem={onOpenScheduleDrawer}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 14-DAY VERTICAL AGENDA VIEW (Mon-Fri business-day spans)          */}
      {/* ================================================================= */}
      {subView === '14day' && (
        <div className="space-y-3">
          {/* Earlier / Overdue Open Items */}
          {overdueItems.length > 0 && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/5 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  Past Scheduled Date ({overdueItems.length})
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {overdueItems.map((item) => {
                  const proj = projectMap.get(item.project_id);
                  const trade = tradeMap.get(item.trade_id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenScheduleDrawer(item)}
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
                    >
                      <span className="font-mono-tabular rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
                        {proj?.short_code ?? '—'}
                      </span>
                      <span className="max-w-[200px] truncate">{item.title}</span>
                      <span className="font-mono-tabular text-[10px] opacity-85">
                        ({formatShortDate(item.start_date)})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rolling 14 Days */}
          <div className="space-y-2">
            {rollingDays.map((dayStr) => {
              const header = formatAgendaDayHeader(dayStr);
              const occurrences = dayBuckets.get(dayStr) ?? [];

              return (
                <div
                  key={dayStr}
                  className={`rounded-2xl border p-3 transition-colors ${
                    header.isToday
                      ? 'border-[#36784a] bg-[#36784a]/5 dark:bg-[#36784a]/10'
                      : header.isWeekend
                      ? 'border-slate-200/70 bg-slate-100/60 dark:border-[#334155]/60 dark:bg-[#1e293b]/40'
                      : 'border-slate-200 bg-white dark:border-[#334155] dark:bg-[#1e293b]'
                  }`}
                >
                  {/* Day Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wide ${
                          header.isToday
                            ? 'text-[#36784a] dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {header.weekday}
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-[#94a3b8]">
                        {header.monthDay}
                      </span>
                      {header.isToday && (
                        <span className="rounded bg-[#36784a] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          Today
                        </span>
                      )}
                      {header.isTomorrow && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          Tomorrow
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddNewWithDate(dayStr)}
                      aria-label={`Schedule item on ${header.monthDay}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-[#0f172a] dark:hover:text-white"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Trade-Colored Bubbles */}
                  {occurrences.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {occurrences.map(({ item, dayIndex, totalDays }) => {
                        const proj = projectMap.get(item.project_id);
                        const trade = tradeMap.get(item.trade_id);
                        const depEval = evaluateScheduleDependencies(item, allScheduleItems);
                        const bubbleKey = `${dayStr}_${item.id}`;
                        const isExpanded = expandedBubbleKey === bubbleKey;
                        const isMe = item.owner_type === 'me';

                        return (
                          <div key={bubbleKey} className="flex max-w-full flex-col gap-1.5">
                            <div
                              style={{ backgroundColor: trade?.color ?? '#475569' }}
                              className={`inline-flex max-w-full items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs ${
                                isMe
                                  ? 'ring-2 ring-[#36784a] ring-offset-2 ring-offset-white dark:ring-emerald-400 dark:ring-offset-[#1e293b]'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onOpenScheduleDrawer(item)}
                                className="flex min-w-0 items-center gap-1.5 text-left"
                              >
                                <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
                                  {proj?.short_code ?? '—'}
                                </span>
                                {isMe && (
                                  <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#36784a]">
                                    ME
                                  </span>
                                )}
                                <span className="truncate">{item.title}</span>
                                {totalDays > 1 ? (
                                  <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
                                    Day {dayIndex}/{totalDays}
                                  </span>
                                ) : item.duration_days < 1 ? (
                                  <span className="font-mono-tabular shrink-0 rounded bg-black/20 px-1 py-0.5 text-[10px]">
                                    {formatDurationLabel(item.duration_days)}
                                  </span>
                                ) : null}
                              </button>

                              {/* Tappable Blocked / Conflict Indicator on Bubble */}
                              {(depEval.isBlocked || depEval.hasConflict) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedBubbleKey((prev) =>
                                      prev === bubbleKey ? null : bubbleKey
                                    );
                                  }}
                                  aria-label={`Inspect blockers for ${item.title}`}
                                  className={`ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                                    depEval.hasConflict
                                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                      : 'bg-black/35 text-white hover:bg-black/50'
                                  }`}
                                >
                                  {depEval.hasConflict ? (
                                    <AlertTriangle className="h-3 w-3" />
                                  ) : (
                                    <Lock className="h-3 w-3" />
                                  )}
                                  <span>{depEval.openBlockers.length}</span>
                                </button>
                              )}
                            </div>

                            {/* Inline Blocker Quick-Complete Checklist for 14-Day Bubble */}
                            {isExpanded && depEval.openBlockers.length > 0 && (
                              <div className="w-72 max-w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs shadow-lg dark:border-[#334155] dark:bg-[#0f172a]">
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-800 dark:text-[#f8fafc]">
                                    {depEval.hasConflict
                                      ? 'Conflict — Open Blockers'
                                      : `Blocked by (${depEval.openBlockers.length})`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBubbleKey(null)}
                                    aria-label="Close blocker checklist"
                                    className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                {depEval.conflictReasons.length > 0 && (
                                  <p className="mb-2 rounded-md bg-amber-500/15 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-300">
                                    {depEval.conflictReasons[0]}
                                  </p>
                                )}

                                <div className="space-y-1.5">
                                  {depEval.openBlockers.map((blocker) => (
                                    <div
                                      key={blocker.id}
                                      className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-[#1e293b]"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => markScheduleItemDone(blocker.id)}
                                        aria-label={`Mark blocker "${blocker.title}" complete`}
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-slate-300 bg-white text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a] hover:text-white dark:border-slate-500 dark:bg-[#0f172a]"
                                      >
                                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenScheduleDrawer(blocker)}
                                        className="min-w-0 flex-1 text-left"
                                      >
                                        <span className="block truncate font-semibold text-slate-900 hover:text-[#36784a] dark:text-[#f8fafc] dark:hover:text-emerald-400">
                                          {blocker.title}
                                        </span>
                                        <span className="block font-mono-tabular text-[10px] text-slate-500 dark:text-[#94a3b8]">
                                          {blocker.start_date
                                            ? `${formatShortDate(blocker.start_date)} · ${formatDurationLabel(blocker.duration_days)}`
                                            : 'Planned'}
                                        </span>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-600">
                      {header.isWeekend ? 'Weekend' : 'Open day'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Beyond 14 Days */}
          {beyondItems.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
                <Clock className="h-3.5 w-3.5" />
                <span>Beyond 14 Days ({beyondItems.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {beyondItems.map((item) => {
                  const proj = projectMap.get(item.project_id);
                  const trade = tradeMap.get(item.trade_id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenScheduleDrawer(item)}
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <span className="font-mono-tabular rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                        {proj?.short_code ?? '—'}
                      </span>
                      <span className="max-w-[180px] truncate">{item.title}</span>
                      <span className="font-mono-tabular text-[10px] opacity-85">
                        {formatShortDate(item.start_date)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
