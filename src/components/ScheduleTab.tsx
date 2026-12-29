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
  formatCompactMonthDay,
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
    <div className="space-y-2">
      {/* Sub-view Toggle: Sequence | 14-Day */}
      <div className="flex items-center justify-between gap-2 px-2.5 pt-1 sm:px-0">
        <div
          role="tablist"
          aria-label="Schedule view mode"
          className="inline-grid grid-cols-2 gap-0.5 rounded-lg border border-[#d1dad5] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1e293b]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'sequence'}
            onClick={() => onChangeSubView('sequence')}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-3 py-1 text-[13px] font-bold transition-colors ${
              subView === 'sequence'
                ? 'bg-[#80ad95] text-[#0c1d14]'
                : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span>Sequence</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subView === '14day'}
            onClick={() => onChangeSubView('14day')}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-3 py-1 text-[13px] font-bold transition-colors ${
              subView === '14day'
                ? 'bg-[#80ad95] text-[#0c1d14]'
                : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>14-Day</span>
          </button>
        </div>

        <span className="font-mono-tabular text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
          {orderedItems.length} open scope{orderedItems.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* ================================================================= */}
      {/* SEQUENCE VIEW                                                     */}
      {/* ================================================================= */}
      {subView === 'sequence' && (
        <div className="space-y-2">
          {/* Compact Quick-Add Schedule Item Bar */}
          <form
            onSubmit={handleQuickAdd}
            className="border-y border-[#d1dad5] bg-white px-2.5 py-2 sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Quick-add build scope..."
                aria-label="New schedule item title"
                className="min-h-[38px] min-w-0 flex-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[15px] text-[#111a16] placeholder:text-[#42524a]/70 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
              <button
                type="submit"
                disabled={!quickTitle.trim()}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-md bg-[#80ad95] px-3 py-1.5 text-[13px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] disabled:opacity-40"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Add</span>
              </button>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {projectFilter === 'ALL' && projects.length > 1 && (
                <select
                  aria-label="Quick-add project"
                  value={quickProjectId}
                  onChange={(e) => setQuickProjectId(e.target.value)}
                  className="font-mono-tabular min-h-[32px] rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 text-[12px] font-bold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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
                className="min-h-[32px] rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 text-[12px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                {trades.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <div className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 dark:border-[#334155] dark:bg-[#0f172a]">
                <input
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={quickDuration}
                  onChange={(e) => setQuickDuration(e.target.value)}
                  aria-label="Duration in days"
                  className="font-mono-tabular w-11 bg-transparent text-center text-[12px] font-bold text-[#111a16] focus:outline-none dark:text-[#f8fafc]"
                />
                <span className="text-[11px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  d
                </span>
              </div>

              <div
                role="group"
                aria-label="Owner type"
                className="inline-grid grid-cols-2 rounded-md border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]"
              >
                <button
                  type="button"
                  onClick={() => setQuickOwner('sub')}
                  className={`min-h-[26px] rounded px-2 text-[11px] font-bold transition-colors ${
                    quickOwner === 'sub'
                      ? 'bg-[#111a16] text-white dark:bg-slate-600'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  SUB
                </button>
                <button
                  type="button"
                  onClick={() => setQuickOwner('me')}
                  className={`min-h-[26px] rounded px-2 text-[11px] font-bold transition-colors ${
                    quickOwner === 'me'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  ME
                </button>
              </div>
            </div>
          </form>

          {orderedItems.length === 0 ? (
            <div className="border-y border-dashed border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
              <p className="text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                No open schedule items match filters
              </p>
              <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                Add a build scope above or clear a filter.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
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
                    className={`px-2.5 py-2 transition-colors ${
                      depEval.hasConflict
                        ? 'border-l-[3px] border-l-amber-500 bg-amber-50/40 dark:bg-amber-500/5'
                        : item.owner_type === 'me'
                        ? 'border-l-[3px] border-l-[#80ad95]'
                        : ''
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {/* Compact Reorder Controls */}
                      <div className="flex shrink-0 flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderScheduleItem(item.id, 'up', visibleIds)}
                          aria-label={`Move "${item.title}" up`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-[#d1dad5] text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedItems.length - 1}
                          onClick={() => reorderScheduleItem(item.id, 'down', visibleIds)}
                          aria-label={`Move "${item.title}" down`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-[#d1dad5] text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Main Content */}
                      <div className="min-w-0 flex-1">
                        {/* Title */}
                        <button
                          type="button"
                          onClick={() => onOpenScheduleDrawer(item)}
                          className="block w-full text-left text-[16px] font-semibold leading-tight text-[#111a16] hover:text-[#2e6c4a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                        >
                          {item.title}
                        </button>

                        {/* Compact Metadata Row */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                          <span className="font-mono-tabular rounded bg-[#e8eeea] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#111a16] dark:bg-[#0f172a] dark:text-slate-200">
                            {proj?.short_code ?? '—'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: trade?.color ?? '#475569' }}
                            />
                            <span className="truncate">{trade?.name ?? 'Trade'}</span>
                          </span>
                          {item.owner_type === 'me' ? (
                            <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[11px] font-bold leading-none tracking-wide text-[#0c1d14]">
                              ME
                            </span>
                          ) : (
                            <span className="rounded bg-[#e8eeea] px-1.5 py-0.5 text-[11px] font-bold leading-none tracking-wide text-[#42524a] dark:bg-slate-700 dark:text-slate-200">
                              SUB
                            </span>
                          )}
                          <span className="font-mono-tabular rounded bg-[#f2f5f3] px-1.5 py-0.5 text-[12px] font-bold leading-none text-[#111a16] dark:bg-[#0f172a] dark:text-slate-200">
                            {formatDurationLabel(item.duration_days)}
                          </span>
                          {docCount > 0 && (
                            <span className="font-mono-tabular inline-flex items-center gap-0.5 text-[12px]">
                              <Paperclip className="h-3 w-3" />
                              <span>{docCount}</span>
                            </span>
                          )}
                        </div>

                        {/* Active Child Task Line */}
                        {queue.activeTask ? (
                          <button
                            type="button"
                            onClick={() => onOpenScheduleDrawer(item)}
                            className={`mt-1 flex w-full items-center gap-1 rounded px-1.5 py-0.5 text-left text-[13px] ${
                              queue.activeTask.waiting_on
                                ? 'bg-amber-500/15 text-[#92400e] dark:text-amber-300'
                                : 'bg-[#f2f5f3] text-[#111a16] dark:bg-[#0f172a]/80 dark:text-slate-300'
                            }`}
                          >
                            <CornerDownRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
                            <span className="truncate">
                              <span className="font-bold">
                                {queue.activeTask.waiting_on ? 'Waiting: ' : 'Now: '}
                              </span>
                              <span>{queue.activeTask.title}</span>
                              {queue.remainingAfterActiveCount > 0 && (
                                <span className="ml-1 font-mono-tabular text-[12px] opacity-75">
                                  (+{queue.remainingAfterActiveCount})
                                </span>
                              )}
                            </span>
                          </button>
                        ) : queue.allPrepDone ? (
                          <div className="mt-1 inline-flex items-center gap-1 rounded bg-[#80ad95]/15 px-1.5 py-0.5 text-[12px] font-semibold text-[#2e6c4a] dark:text-[#80ad95]">
                            <CornerDownRight className="h-3 w-3 shrink-0" />
                            <span>All prep done</span>
                          </div>
                        ) : null}

                        {/* Date Picker + Dependencies Row */}
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="inline-flex items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-1.5 py-0.5 dark:border-[#334155] dark:bg-[#0f172a]">
                              <Calendar className="h-3.5 w-3.5 text-[#42524a] dark:text-[#94a3b8]" />
                              <input
                                type="date"
                                aria-label={`Start date for ${item.title}`}
                                value={item.start_date ?? ''}
                                onChange={(e) =>
                                  setScheduleItemStartDate(item.id, e.target.value || null)
                                }
                                className="font-mono-tabular bg-transparent text-[12px] font-semibold text-[#111a16] focus:outline-none dark:text-[#f8fafc]"
                              />
                              {item.start_date && (
                                <button
                                  type="button"
                                  onClick={() => setScheduleItemStartDate(item.id, null)}
                                  aria-label="Clear start date"
                                  className="rounded p-0.5 text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>

                            {endDate && (
                              <span className="font-mono-tabular text-[12px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                                → {formatCompactMonthDay(endDate)}
                              </span>
                            )}
                          </div>

                          <DependencyBadges
                            evaluation={depEval}
                            onOpenScheduleItem={onOpenScheduleDrawer}
                          />
                        </div>
                      </div>

                      {/* Flush Right Completion Checkbox (40x40 touch target) */}
                      <button
                        type="button"
                        onClick={() => markScheduleItemDone(item.id)}
                        aria-label={`Mark "${item.title}" complete`}
                        className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#80ad95]/15"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-[#94a3b8] bg-white text-transparent transition-colors hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-slate-500 dark:bg-[#0f172a]">
                          <Check className="h-4 w-4 stroke-[3]" />
                        </span>
                      </button>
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
        <div className="space-y-2">
          {/* Earlier / Overdue Open Items */}
          {overdueItems.length > 0 && (
            <div className="border-y border-red-300 bg-red-50/70 px-2.5 py-2 sm:rounded-lg sm:border dark:border-red-500/35 dark:bg-red-500/10">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[12px] font-bold uppercase tracking-wider text-[#b91c1c] dark:text-red-300">
                  Past Scheduled Date ({overdueItems.length})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {overdueItems.map((item) => {
                  const proj = projectMap.get(item.project_id);
                  const trade = tradeMap.get(item.trade_id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenScheduleDrawer(item)}
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-left text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      <span className="font-mono-tabular rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                        {proj?.short_code ?? '—'}
                      </span>
                      <span className="max-w-[200px] truncate">{item.title}</span>
                      <span className="font-mono-tabular text-[11px] opacity-90">
                        ({formatCompactMonthDay(item.start_date)})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rolling 14 Days */}
          <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
            {rollingDays.map((dayStr) => {
              const header = formatAgendaDayHeader(dayStr);
              const occurrences = dayBuckets.get(dayStr) ?? [];

              return (
                <div
                  key={dayStr}
                  className={`px-2.5 py-2 transition-colors ${
                    header.isToday
                      ? 'border-l-[3px] border-l-[#80ad95] bg-[#80ad95]/10 dark:bg-[#80ad95]/10'
                      : header.isWeekend
                      ? 'bg-[#f2f5f3]/75 dark:bg-[#0f172a]/40'
                      : ''
                  }`}
                >
                  {/* Day Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[13px] font-bold uppercase tracking-wide ${
                          header.isToday
                            ? 'text-[#2e6c4a] dark:text-[#80ad95]'
                            : 'text-[#111a16] dark:text-[#f8fafc]'
                        }`}
                      >
                        {header.weekday}
                      </span>
                      <span className="font-mono-tabular text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                        {header.monthDay}
                      </span>
                      {header.isToday && (
                        <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#0c1d14]">
                          Today
                        </span>
                      )}
                      {header.isTomorrow && (
                        <span className="rounded bg-[#e8eeea] px-1.5 py-0.5 text-[10px] font-bold text-[#42524a] dark:bg-slate-700 dark:text-slate-200">
                          Tomorrow
                        </span>
                      )}
                      {occurrences.length === 0 && (
                        <span className="text-[12px] text-[#42524a]/60 dark:text-slate-500">
                          · {header.isWeekend ? 'Weekend' : 'Open'}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddNewWithDate(dayStr)}
                      aria-label={`Schedule item on ${header.monthDay}`}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[#42524a] transition-colors hover:bg-[#e8eeea] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Trade-Colored Bubbles */}
                  {occurrences.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {occurrences.map(({ item, dayIndex, totalDays }) => {
                        const proj = projectMap.get(item.project_id);
                        const trade = tradeMap.get(item.trade_id);
                        const depEval = evaluateScheduleDependencies(item, allScheduleItems);
                        const bubbleKey = `${dayStr}_${item.id}`;
                        const isExpanded = expandedBubbleKey === bubbleKey;
                        const isMe = item.owner_type === 'me';

                        return (
                          <div key={bubbleKey} className="flex max-w-full flex-col gap-1">
                            <div
                              style={{ backgroundColor: trade?.color ?? '#475569' }}
                              className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold text-white ${
                                isMe
                                  ? 'ring-2 ring-[#80ad95] ring-offset-1 ring-offset-white dark:ring-[#80ad95] dark:ring-offset-[#1e293b]'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onOpenScheduleDrawer(item)}
                                className="flex min-w-0 items-center gap-1.5 text-left"
                              >
                                <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                                  {proj?.short_code ?? '—'}
                                </span>
                                {isMe && (
                                  <span className="shrink-0 rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0c1d14]">
                                    ME
                                  </span>
                                )}
                                <span className="truncate">{item.title}</span>
                                {totalDays > 1 ? (
                                  <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                                    D{dayIndex}/{totalDays}
                                  </span>
                                ) : item.duration_days < 1 ? (
                                  <span className="font-mono-tabular shrink-0 rounded bg-black/20 px-1 py-0.5 text-[11px]">
                                    {formatDurationLabel(item.duration_days)}
                                  </span>
                                ) : null}
                              </button>

                              {/* Tappable Blocked / Conflict Indicator */}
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
                                  className={`ml-0.5 inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold transition-colors ${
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

                            {/* Inline Blocker Quick-Complete Checklist */}
                            {isExpanded && depEval.openBlockers.length > 0 && (
                              <div className="w-72 max-w-full rounded-lg border border-[#d1dad5] bg-white p-2 text-[13px] shadow-md dark:border-[#334155] dark:bg-[#0f172a]">
                                <div className="mb-1 flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#111a16] dark:text-[#f8fafc]">
                                    {depEval.hasConflict
                                      ? 'Conflict — Open Blockers'
                                      : `Blocked by (${depEval.openBlockers.length})`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBubbleKey(null)}
                                    aria-label="Close blocker checklist"
                                    className="rounded p-0.5 text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                {depEval.conflictReasons.length > 0 && (
                                  <p className="mb-1.5 rounded bg-amber-500/15 px-2 py-1 text-[12px] text-[#92400e] dark:text-amber-300">
                                    {depEval.conflictReasons[0]}
                                  </p>
                                )}

                                <div className="space-y-1">
                                  {depEval.openBlockers.map((blocker) => (
                                    <div
                                      key={blocker.id}
                                      className="flex items-center gap-2 rounded bg-[#f2f5f3] px-2 py-1.5 dark:bg-[#1e293b]"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => markScheduleItemDone(blocker.id)}
                                        aria-label={`Mark blocker "${blocker.title}" complete`}
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 border-[#94a3b8] bg-white text-transparent transition-colors hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-slate-500 dark:bg-[#0f172a]"
                                      >
                                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenScheduleDrawer(blocker)}
                                        className="min-w-0 flex-1 text-left"
                                      >
                                        <span className="block truncate font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]">
                                          {blocker.title}
                                        </span>
                                        <span className="block font-mono-tabular text-[11px] text-[#42524a] dark:text-[#94a3b8]">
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
                  )}
                </div>
              );
            })}
          </div>

          {/* Beyond 14 Days */}
          {beyondItems.length > 0 && (
            <div className="border-y border-[#d1dad5] bg-white px-2.5 py-2 sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
              <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                <Clock className="h-3.5 w-3.5" />
                <span>Beyond 14 Days ({beyondItems.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {beyondItems.map((item) => {
                  const proj = projectMap.get(item.project_id);
                  const trade = tradeMap.get(item.trade_id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenScheduleDrawer(item)}
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold text-white"
                    >
                      <span className="font-mono-tabular rounded bg-black/25 px-1.5 py-0.5 text-[11px]">
                        {proj?.short_code ?? '—'}
                      </span>
                      <span className="max-w-[180px] truncate">{item.title}</span>
                      <span className="font-mono-tabular text-[11px] opacity-90">
                        {formatCompactMonthDay(item.start_date)}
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
