import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  HardHat,
  MapPin,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  LocationFilter,
  Project,
  ScheduleItem,
  ScheduleQueueSummary,
  SortMode,
  TaskItem,
  Trade,
} from '../types';
import {
  addDaysToDateString,
  formatDurationLabel,
  formatShortDate,
  getTodayString,
} from '../utils/dates';
import {
  evaluateScheduleDependencies,
  getScheduleTaskQueue,
} from '../utils/dependencies';
import { sortByTaskMode } from '../utils/sorting';
import {
  DueDateLabel,
  LocationChip,
  PriorityBadge,
  nextLocationTag,
} from './TaskRowBadges';

export interface NextQueueRowItem {
  task: TaskItem;
  parentSchedule: ScheduleItem | null;
  queueSummary: ScheduleQueueSummary | null;
}

interface NextTabProps {
  filteredScheduleItems: ScheduleItem[];
  allScheduleItems: ScheduleItem[];
  allTasks: TaskItem[];
  projectFilter: string;
  tradeFilter: string;
  locationFilter: LocationFilter;
  sortMode: SortMode;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onOpenScheduleDrawer: (item: ScheduleItem) => void;
  onEditTask: (task: TaskItem) => void;
  onAddNew: () => void;
}

export const NextTab: React.FC<NextTabProps> = ({
  filteredScheduleItems,
  allScheduleItems,
  allTasks,
  projectFilter,
  tradeFilter,
  locationFilter,
  sortMode,
  projectMap,
  tradeMap,
  onOpenScheduleDrawer,
  onEditTask,
  onAddNew,
}) => {
  const {
    completeTask,
    toggleTaskWaiting,
    setTaskLocationTag,
    snoozeTask,
    markScheduleItemDone,
    reorderTaskInTab,
  } = useStore();

  const [snoozedExpanded, setSnoozedExpanded] = useState(false);
  const [snoozeTargetId, setSnoozeTargetId] = useState<string | null>(null);
  const [customSnoozeDate, setCustomSnoozeDate] = useState('');
  const [snoozeNote, setSnoozeNote] = useState('');

  const today = getTodayString();

  const { activeRows, readyMeSchedules, snoozedRows } = useMemo(() => {
    const active: NextQueueRowItem[] = [];
    const readyMe: ScheduleItem[] = [];
    const snoozed: NextQueueRowItem[] = [];

    const openFilteredSchedules = filteredScheduleItems
      .filter((s) => s.status === 'open')
      .sort((a, b) => a.sort_order - b.sort_order);

    for (const sched of openFilteredSchedules) {
      const queue = getScheduleTaskQueue(sched.id, allTasks);

      if (queue.activeTask) {
        const head = queue.activeTask;
        if (!head.waiting_on) {
          const matchesLoc =
            locationFilter === 'all' || head.location_tag === locationFilter;
          if (!matchesLoc) continue;

          const isSnoozed = Boolean(head.follow_up_date && head.follow_up_date > today);
          const entry: NextQueueRowItem = {
            task: head,
            parentSchedule: sched,
            queueSummary: queue,
          };
          if (isSnoozed) {
            snoozed.push(entry);
          } else {
            active.push(entry);
          }
        }
      } else if (sched.owner_type === 'me') {
        const depEval = evaluateScheduleDependencies(sched, allScheduleItems);
        // ME-owned Ready-to-Do schedule items are treated as SITE when filtering by Site
        const matchesLoc = locationFilter === 'all' || locationFilter === 'site';
        if (depEval.isReady && matchesLoc) {
          readyMe.push(sched);
        }
      }
    }

    const standaloneOpen = allTasks.filter((t) => {
      if (t.schedule_item_id !== null) return false;
      if (t.status !== 'open' || t.waiting_on) return false;
      if (projectFilter !== 'ALL' && t.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && t.trade_id !== tradeFilter) return false;
      if (locationFilter !== 'all' && t.location_tag !== locationFilter) return false;
      return true;
    });

    for (const task of standaloneOpen) {
      const isSnoozed = Boolean(task.follow_up_date && task.follow_up_date > today);
      const entry: NextQueueRowItem = {
        task,
        parentSchedule: null,
        queueSummary: null,
      };
      if (isSnoozed) {
        snoozed.push(entry);
      } else {
        active.push(entry);
      }
    }

    return {
      activeRows: sortByTaskMode(active, sortMode),
      readyMeSchedules: readyMe,
      snoozedRows: sortByTaskMode(snoozed, sortMode),
    };
  }, [
    filteredScheduleItems,
    allScheduleItems,
    allTasks,
    projectFilter,
    tradeFilter,
    locationFilter,
    sortMode,
    today,
  ]);

  const visibleTaskIds = useMemo(() => activeRows.map((r) => r.task.id), [activeRows]);

  const openSnoozePopover = (task: TaskItem) => {
    if (snoozeTargetId === task.id) {
      setSnoozeTargetId(null);
      return;
    }
    setSnoozeTargetId(task.id);
    setCustomSnoozeDate(task.follow_up_date ?? addDaysToDateString(today, 2));
    setSnoozeNote('');
  };

  const applySnooze = (taskId: string, targetDate: string) => {
    snoozeTask(taskId, targetDate, snoozeNote);
    setSnoozeTargetId(null);
    setSnoozeNote('');
  };

  const totalActionable = activeRows.length + readyMeSchedules.length;

  return (
    <div className="space-y-3">
      {totalActionable === 0 && snoozedRows.length === 0 ? (
        <div className="border-y border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
          <p className="text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
            Next queue is clear
          </p>
          <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
            {locationFilter !== 'all'
              ? `No active ${locationFilter.toUpperCase()} tasks match your current filters.`
              : 'No active prep steps or ME field scopes need your hands right now.'}
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#80ad95] px-4 py-2 text-[13px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Task</span>
          </button>
        </div>
      ) : (
        <>
          {/* High-Density Stacked Task Rows */}
          {activeRows.length > 0 && (
            <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
              {activeRows.map(({ task, parentSchedule, queueSummary }, idx) => {
                const proj = projectMap.get(task.project_id);
                const tradeId = parentSchedule?.trade_id ?? task.trade_id ?? null;
                const trade = tradeId ? tradeMap.get(tradeId) : undefined;
                const nextQueued = queueSummary?.nextTask ?? null;
                const extraAfterNext = Math.max(
                  0,
                  (queueSummary?.remainingAfterActiveCount ?? 0) - 1
                );
                const isSnoozeOpen = snoozeTargetId === task.id;
                const isDueFollowUp = Boolean(
                  task.follow_up_date && task.follow_up_date <= today
                );

                return (
                  <div
                    key={task.id}
                    className="px-2.5 py-2 transition-colors hover:bg-[#f2f5f3]/60 dark:hover:bg-[#0f172a]/40"
                  >
                    <div className="flex items-start gap-1.5">
                      {/* Left Edge: Compact Stacked Up/Down Reorder Controls */}
                      <div className="flex shrink-0 flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            reorderTaskInTab('next', task.id, 'up', visibleTaskIds)
                          }
                          aria-label={`Move "${task.title}" up`}
                          className="flex h-5 w-6 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeRows.length - 1}
                          onClick={() =>
                            reorderTaskInTab('next', task.id, 'down', visibleTaskIds)
                          }
                          aria-label={`Move "${task.title}" down`}
                          className="flex h-5 w-6 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>

                      {/* Center Content: Title + Compact 1-Line Metadata + Note/Preview */}
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="block w-full text-left text-[16px] font-semibold leading-tight text-[#111a16] hover:text-[#2e6c4a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                        >
                          {task.title}
                        </button>

                        {/* Compact Single Metadata Line */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                          <PriorityBadge priority={task.priority} />
                          <LocationChip
                            locationTag={task.location_tag}
                            onCycle={() =>
                              setTaskLocationTag(task.id, nextLocationTag(task.location_tag))
                            }
                            showEmptyTrigger
                          />
                          <span className="font-mono-tabular font-bold text-[#111a16] dark:text-slate-200">
                            {proj?.short_code ?? '—'}
                          </span>
                          {trade && (
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: trade.color }}
                              />
                              <span>{trade.name}</span>
                            </span>
                          )}
                          {parentSchedule && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onOpenScheduleDrawer(parentSchedule)}
                                className="max-w-[200px] truncate font-semibold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                              >
                                {parentSchedule.title} (
                                {formatDurationLabel(parentSchedule.duration_days)})
                              </button>
                            </>
                          )}
                          {task.due_date && (
                            <>
                              <span aria-hidden="true">·</span>
                              <DueDateLabel dueDate={task.due_date} />
                            </>
                          )}
                          {isDueFollowUp && (
                            <span className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[#b45309] dark:text-amber-300">
                              <AlarmClock className="h-3 w-3" />
                              Due
                            </span>
                          )}
                        </div>

                        {/* Concise Note Line */}
                        {task.note && (
                          <p className="mt-0.5 line-clamp-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                            {task.note}
                          </p>
                        )}

                        {/* Compact Next-Step Preview + Quick Row Controls */}
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          {nextQueued ? (
                            <span className="inline-flex min-w-0 items-center gap-1 text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                              <ArrowRight className="h-3 w-3 shrink-0 text-[#2e6c4a] dark:text-[#80ad95]" />
                              <span className="truncate">
                                Next: <strong className="text-[#111a16] dark:text-slate-200">{nextQueued.title}</strong>
                                {nextQueued.waiting_on && ' (Wait)'}
                                {extraAfterNext > 0 && ` (+${extraAfterNext})`}
                              </span>
                            </span>
                          ) : (
                            <span />
                          )}

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openSnoozePopover(task)}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] font-semibold transition-colors ${
                                isSnoozeOpen
                                  ? 'bg-[#80ad95] text-[#0c1d14]'
                                  : 'text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white'
                              }`}
                            >
                              <AlarmClock className="h-3 w-3" />
                              <span>Snooze</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleTaskWaiting(task.id, true)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] font-semibold text-[#42524a] hover:bg-amber-100 hover:text-amber-900 dark:text-[#94a3b8] dark:hover:bg-amber-500/20 dark:hover:text-amber-300"
                            >
                              <Clock className="h-3 w-3" />
                              <span>Wait</span>
                            </button>
                          </div>
                        </div>

                        {/* Inline Compact Snooze Strip */}
                        {isSnoozeOpen && (
                          <div className="mt-1.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-2 dark:border-[#334155] dark:bg-[#0f172a]">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={snoozeNote}
                                onChange={(e) => setSnoozeNote(e.target.value)}
                                placeholder="Optional dated note..."
                                className="min-h-[34px] min-w-0 flex-1 rounded border border-[#d1dad5] bg-white px-2 text-[13px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-1 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                              />
                              <button
                                type="button"
                                onClick={() => setSnoozeTargetId(null)}
                                aria-label="Close snooze options"
                                className="flex h-8 w-8 items-center justify-center rounded text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8]"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => applySnooze(task.id, addDaysToDateString(today, 2))}
                                className="min-h-[32px] rounded bg-[#80ad95] px-2.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                              >
                                +2d
                              </button>
                              <button
                                type="button"
                                onClick={() => applySnooze(task.id, addDaysToDateString(today, 3))}
                                className="min-h-[32px] rounded bg-[#80ad95] px-2.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                              >
                                +3d
                              </button>
                              <button
                                type="button"
                                onClick={() => applySnooze(task.id, addDaysToDateString(today, 7))}
                                className="min-h-[32px] rounded bg-[#80ad95] px-2.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                              >
                                +1w
                              </button>
                              <input
                                type="date"
                                value={customSnoozeDate}
                                onChange={(e) => setCustomSnoozeDate(e.target.value)}
                                className="font-mono-tabular min-h-[32px] rounded border border-[#d1dad5] bg-white px-2 text-[12px] text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                              />
                              <button
                                type="button"
                                disabled={!customSnoozeDate}
                                onClick={() => applySnooze(task.id, customSnoozeDate)}
                                className="min-h-[32px] rounded border border-[#80ad95] px-2.5 text-[12px] font-bold text-[#2e6c4a] hover:bg-[#80ad95] hover:text-[#0c1d14] disabled:opacity-40 dark:text-[#80ad95]"
                              >
                                Set
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Right Edge: Flush 40x40 Reliable Completion Target */}
                      <button
                        type="button"
                        onClick={() => completeTask(task.id)}
                        aria-label={`Complete "${task.title}"`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#80ad95] bg-[#80ad95]/15 text-[#2e6c4a] transition-colors hover:bg-[#80ad95] hover:text-[#0c1d14] active:scale-95 dark:bg-[#80ad95]/20 dark:text-[#80ad95] dark:hover:bg-[#80ad95] dark:hover:text-[#0c1d14]"
                      >
                        <Check className="h-5 w-5 stroke-[2.75]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ME-owned Ready-to-Do Field Work Section (treated as SITE) */}
          {readyMeSchedules.length > 0 && (
            <section>
              <div className="mb-1 flex items-center gap-1.5 px-2.5 sm:px-0">
                <HardHat className="h-3.5 w-3.5 text-[#2e6c4a] dark:text-[#80ad95]" />
                <h2 className="text-[12px] font-bold tracking-wide text-[#42524a] dark:text-[#94a3b8]">
                  My Field Work — Ready to Do ({readyMeSchedules.length})
                </h2>
              </div>

              <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
                {readyMeSchedules.map((sched) => {
                  const proj = projectMap.get(sched.project_id);
                  const trade = tradeMap.get(sched.trade_id);

                  return (
                    <div key={sched.id} className="px-2.5 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenScheduleDrawer(sched)}
                            className="block w-full text-left text-[16px] font-semibold leading-tight text-[#111a16] hover:text-[#2e6c4a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                          >
                            {sched.title}
                          </button>

                          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                            <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#0c1d14]">
                              ME
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded border border-[#f59e0b] bg-[#fef3c7] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#92400e] dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300">
                              <MapPin className="h-3 w-3 shrink-0" />
                              SITE
                            </span>
                            <span className="font-mono-tabular font-bold text-[#111a16] dark:text-slate-200">
                              {proj?.short_code ?? '—'}
                            </span>
                            {trade && (
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: trade.color }}
                                />
                                <span>{trade.name}</span>
                              </span>
                            )}
                            <span className="font-mono-tabular">
                              · {formatDurationLabel(sched.duration_days)}
                            </span>
                            {sched.start_date && (
                              <span className="font-mono-tabular inline-flex items-center gap-0.5">
                                · <Calendar className="h-3 w-3" />
                                {formatShortDate(sched.start_date)}
                              </span>
                            )}
                          </div>

                          {sched.note && (
                            <p className="mt-0.5 line-clamp-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                              {sched.note}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => markScheduleItemDone(sched.id)}
                          aria-label={`Mark field item "${sched.title}" complete`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#80ad95] text-[#0c1d14] transition-colors hover:bg-[#6d9b83] active:scale-95"
                        >
                          <Check className="h-5 w-5 stroke-[2.75]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Collapsible Snoozed Section */}
          {snoozedRows.length > 0 && (
            <section>
              <button
                type="button"
                onClick={() => setSnoozedExpanded((prev) => !prev)}
                className="flex min-h-[38px] w-full items-center justify-between border-y border-[#d1dad5] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#42524a] hover:text-[#111a16] sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]"
              >
                <span className="inline-flex items-center gap-1.5">
                  {snoozedExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                  <AlarmClock className="h-3.5 w-3.5" />
                  <span>Snoozed ({snoozedRows.length})</span>
                </span>
                <span className="text-[12px] font-medium">
                  {snoozedExpanded ? 'Hide' : 'Show'}
                </span>
              </button>

              {snoozedExpanded && (
                <div className="mt-1 divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
                  {snoozedRows.map(({ task, parentSchedule }) => {
                    const proj = projectMap.get(task.project_id);
                    const tradeId = parentSchedule?.trade_id ?? task.trade_id ?? null;
                    const trade = tradeId ? tradeMap.get(tradeId) : undefined;

                    return (
                      <div key={task.id} className="px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className="block w-full truncate text-left text-[15px] font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                            >
                              {task.title}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                              <LocationChip locationTag={task.location_tag} />
                              <span className="font-mono-tabular font-bold">
                                {proj?.short_code ?? '—'}
                              </span>
                              {trade && <span>· {trade.name}</span>}
                              {task.follow_up_date && (
                                <span className="font-mono-tabular inline-flex items-center gap-0.5">
                                  · <AlarmClock className="h-3 w-3" />
                                  {formatShortDate(task.follow_up_date)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => snoozeTask(task.id, null)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 text-[12px] font-semibold text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Wake</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => completeTask(task.id)}
                              aria-label={`Complete "${task.title}"`}
                              className="flex h-9 w-9 items-center justify-center rounded-md border border-[#d1dad5] bg-white text-[#42524a] hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-[#334155] dark:bg-[#0f172a]"
                            >
                              <Check className="h-4 w-4 stroke-[2.5]" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};
