import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  HardHat,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Project, ScheduleItem, ScheduleQueueSummary, TaskItem, Trade } from '../types';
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

export interface NextQueueCardItem {
  kind: 'task';
  task: TaskItem;
  parentSchedule: ScheduleItem | null;
  queueSummary: ScheduleQueueSummary | null;
}

export interface NextReadyMeCardItem {
  kind: 'me_schedule';
  scheduleItem: ScheduleItem;
}

interface NextTabProps {
  filteredScheduleItems: ScheduleItem[];
  allScheduleItems: ScheduleItem[];
  allTasks: TaskItem[];
  projectFilter: string;
  tradeFilter: string;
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
  projectMap,
  tradeMap,
  onOpenScheduleDrawer,
  onEditTask,
  onAddNew,
}) => {
  const { completeTask, toggleTaskWaiting, snoozeTask, markScheduleItemDone } = useStore();
  const [snoozedExpanded, setSnoozedExpanded] = useState(false);
  const [snoozeTargetId, setSnoozeTargetId] = useState<string | null>(null);
  const [customSnoozeDate, setCustomSnoozeDate] = useState('');
  const [snoozeNote, setSnoozeNote] = useState('');

  const today = getTodayString();

  const { activeTaskCards, readyMeCards, snoozedCards } = useMemo(() => {
    const active: NextQueueCardItem[] = [];
    const readyMe: NextReadyMeCardItem[] = [];
    const snoozed: NextQueueCardItem[] = [];

    const openFilteredSchedules = filteredScheduleItems
      .filter((s) => s.status === 'open')
      .sort((a, b) => a.sort_order - b.sort_order);

    for (const sched of openFilteredSchedules) {
      const queue = getScheduleTaskQueue(sched.id, allTasks);

      if (queue.activeTask) {
        const head = queue.activeTask;
        if (!head.waiting_on) {
          const isSnoozed = Boolean(head.follow_up_date && head.follow_up_date > today);
          const entry: NextQueueCardItem = {
            kind: 'task',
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
        if (depEval.isReady) {
          readyMe.push({ kind: 'me_schedule', scheduleItem: sched });
        }
      }
    }

    // Standalone open tasks (schedule_item_id === null, waiting_on === false)
    const standaloneOpen = allTasks
      .filter((t) => {
        if (t.schedule_item_id !== null) return false;
        if (t.status !== 'open' || t.waiting_on) return false;
        if (projectFilter !== 'ALL' && t.project_id !== projectFilter) return false;
        if (tradeFilter !== 'ALL' && t.trade_id !== tradeFilter) return false;
        return true;
      })
      .sort((a, b) => a.sort_order - b.sort_order);

    for (const task of standaloneOpen) {
      const isSnoozed = Boolean(task.follow_up_date && task.follow_up_date > today);
      const entry: NextQueueCardItem = {
        kind: 'task',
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
      activeTaskCards: active,
      readyMeCards: readyMe,
      snoozedCards: snoozed,
    };
  }, [filteredScheduleItems, allScheduleItems, allTasks, projectFilter, tradeFilter, today]);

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

  const totalActionable = activeTaskCards.length + readyMeCards.length;

  return (
    <div className="space-y-4">
      {totalActionable === 0 && snoozedCards.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]/50">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#36784a]/15 text-[#36784a] dark:text-emerald-400">
            <Check className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
            Next queue is clear
          </h3>
          <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-[#94a3b8]">
            No active prep steps or ME field items need your hands right now.
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#36784a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Task or Scope</span>
          </button>
        </div>
      ) : (
        <>
          {/* Active Task Queue Big Cards */}
          {activeTaskCards.length > 0 && (
            <div className="space-y-3">
              {activeTaskCards.map(({ task, parentSchedule, queueSummary }) => {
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
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 dark:border-[#334155] dark:bg-[#1e293b] dark:hover:border-slate-500"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {/* Compact Parent Breadcrumb */}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                          <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                            {proj?.short_code ?? '—'}
                          </span>
                          {trade && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: trade.color }}
                                />
                                <span>{trade.name}</span>
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          {parentSchedule ? (
                            <button
                              type="button"
                              onClick={() => onOpenScheduleDrawer(parentSchedule)}
                              className="inline-flex min-w-0 items-center gap-1 font-semibold text-slate-700 underline-offset-2 hover:text-[#36784a] hover:underline dark:text-slate-200 dark:hover:text-emerald-400"
                            >
                              <span className="truncate">{parentSchedule.title}</span>
                              <span className="font-mono-tabular shrink-0 text-[11px] font-medium text-slate-500 dark:text-[#94a3b8]">
                                ({formatDurationLabel(parentSchedule.duration_days)})
                              </span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                              Standalone task
                            </span>
                          )}
                          {isDueFollowUp && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              <AlarmClock className="h-3 w-3" />
                              Follow-up due
                            </span>
                          )}
                        </div>

                        {/* Large Bold Task Title */}
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="mt-1.5 block w-full text-left text-base font-bold leading-snug text-slate-900 transition-colors hover:text-[#36784a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-emerald-400"
                        >
                          {task.title}
                        </button>

                        {/* Subtle Inline Note */}
                        {task.note && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-[#94a3b8]">
                            {task.note}
                          </p>
                        )}

                        {/* Preview of Next Queued Step */}
                        {nextQueued && (
                          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-[#0f172a]/70 dark:text-[#94a3b8]">
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#36784a] dark:text-emerald-400" />
                            <span className="truncate">
                              <span className="font-medium text-slate-500 dark:text-slate-400">
                                Next after this:{' '}
                              </span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {nextQueued.title}
                              </span>
                              {nextQueued.waiting_on && (
                                <span className="ml-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                  (Waiting)
                                </span>
                              )}
                              {extraAfterNext > 0 && (
                                <span className="ml-1 font-mono-tabular text-[11px] text-slate-400">
                                  (+{extraAfterNext} more)
                                </span>
                              )}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Large Touch-Friendly Done Button on Right */}
                      <button
                        type="button"
                        onClick={() => completeTask(task.id)}
                        aria-label={`Complete "${task.title}"`}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#36784a]/50 bg-[#36784a]/10 text-[#36784a] transition-colors hover:border-[#36784a] hover:bg-[#36784a] hover:text-white active:scale-95 dark:border-[#36784a]/70 dark:bg-[#36784a]/20 dark:text-emerald-300 dark:hover:bg-[#36784a] dark:hover:text-white"
                      >
                        <Check className="h-6 w-6 stroke-[2.75]" />
                      </button>
                    </div>

                    {/* Compact Utility Actions Row */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-[#334155]/70">
                      <button
                        type="button"
                        onClick={() => openSnoozePopover(task)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                          isSnoozeOpen
                            ? 'bg-[#36784a] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white'
                        }`}
                      >
                        <AlarmClock className="h-3.5 w-3.5" />
                        <span>Nudge / Snooze</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleTaskWaiting(task.id, true)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-amber-500/15 hover:text-amber-700 dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:bg-amber-500/20 dark:hover:text-amber-300"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>Waiting On</span>
                      </button>
                    </div>

                    {/* Inline Nudge / Snooze Panel */}
                    {isSnoozeOpen && (
                      <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800 dark:text-[#f8fafc]">
                            Snooze until follow-up date
                          </span>
                          <button
                            type="button"
                            onClick={() => setSnoozeTargetId(null)}
                            aria-label="Close snooze options"
                            className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={snoozeNote}
                          onChange={(e) => setSnoozeNote(e.target.value)}
                          placeholder="Optional dated note (e.g., Left VM with Spark Electric)..."
                          className="mb-2.5 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                        />

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => applySnooze(task.id, addDaysToDateString(today, 2))}
                            className="min-h-[36px] rounded-lg bg-[#36784a] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2c633d]"
                          >
                            +2d
                          </button>
                          <button
                            type="button"
                            onClick={() => applySnooze(task.id, addDaysToDateString(today, 3))}
                            className="min-h-[36px] rounded-lg bg-[#36784a] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2c633d]"
                          >
                            +3d
                          </button>
                          <button
                            type="button"
                            onClick={() => applySnooze(task.id, addDaysToDateString(today, 7))}
                            className="min-h-[36px] rounded-lg bg-[#36784a] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2c633d]"
                          >
                            +1w
                          </button>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="date"
                              value={customSnoozeDate}
                              onChange={(e) => setCustomSnoozeDate(e.target.value)}
                              className="font-mono-tabular min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                            />
                            <button
                              type="button"
                              disabled={!customSnoozeDate}
                              onClick={() => applySnooze(task.id, customSnoozeDate)}
                              className="min-h-[36px] rounded-lg border border-[#36784a] px-2.5 py-1 text-xs font-semibold text-[#36784a] hover:bg-[#36784a] hover:text-white disabled:opacity-40 dark:text-emerald-400"
                            >
                              Set
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ME-owned Schedule Items Ready to Do */}
          {readyMeCards.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 pt-1">
                <HardHat className="h-4 w-4 text-[#36784a] dark:text-emerald-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#94a3b8]">
                  My Field Work — Ready to Do ({readyMeCards.length})
                </h2>
              </div>

              <div className="space-y-2.5">
                {readyMeCards.map(({ scheduleItem }) => {
                  const proj = projectMap.get(scheduleItem.project_id);
                  const trade = tradeMap.get(scheduleItem.trade_id);

                  return (
                    <div
                      key={scheduleItem.id}
                      className="rounded-2xl border border-[#36784a]/40 border-l-4 border-l-[#36784a] bg-white p-4 shadow-xs transition-colors hover:border-[#36784a] dark:bg-[#1e293b]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="rounded bg-[#36784a] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                              ME
                            </span>
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Ready to Do
                            </span>
                            <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                              {proj?.short_code ?? '—'}
                            </span>
                            {trade && (
                              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-[#94a3b8]">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: trade.color }}
                                />
                                <span>{trade.name}</span>
                              </span>
                            )}
                            <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-[#0f172a] dark:text-slate-300">
                              {formatDurationLabel(scheduleItem.duration_days)}
                            </span>
                            {scheduleItem.start_date && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-500 dark:text-[#94a3b8]">
                                <Calendar className="h-3 w-3" />
                                {formatShortDate(scheduleItem.start_date)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenScheduleDrawer(scheduleItem)}
                            className="mt-1.5 block w-full text-left text-base font-bold leading-snug text-slate-900 hover:text-[#36784a] dark:text-[#f8fafc] dark:hover:text-emerald-400"
                          >
                            {scheduleItem.title}
                          </button>

                          {scheduleItem.note && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-[#94a3b8]">
                              {scheduleItem.note}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => markScheduleItemDone(scheduleItem.id)}
                          aria-label={`Mark field item "${scheduleItem.title}" complete`}
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#36784a] text-white transition-colors hover:bg-[#2c633d] active:scale-95"
                        >
                          <Check className="h-6 w-6 stroke-[2.75]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Collapsible Snoozed Section */}
          {snoozedCards.length > 0 && (
            <section className="pt-2">
              <button
                type="button"
                onClick={() => setSnoozedExpanded((prev) => !prev)}
                className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200/70 dark:border-[#334155] dark:bg-[#1e293b]/70 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]"
              >
                <span className="inline-flex items-center gap-2">
                  {snoozedExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                  <AlarmClock className="h-4 w-4 text-slate-500 dark:text-[#94a3b8]" />
                  <span>Snoozed ({snoozedCards.length})</span>
                </span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  {snoozedExpanded ? 'Hide' : 'Show'}
                </span>
              </button>

              {snoozedExpanded && (
                <div className="mt-2 space-y-2">
                  {snoozedCards.map(({ task, parentSchedule }) => {
                    const proj = projectMap.get(task.project_id);
                    const tradeId = parentSchedule?.trade_id ?? task.trade_id ?? null;
                    const trade = tradeId ? tradeMap.get(tradeId) : undefined;

                    return (
                      <div
                        key={task.id}
                        className="rounded-xl border border-slate-200 bg-white/80 p-3.5 dark:border-[#334155] dark:bg-[#1e293b]/80"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94a3b8]">
                              <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                                {proj?.short_code ?? '—'}
                              </span>
                              {trade && (
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: trade.color }}
                                  />
                                  <span>{trade.name}</span>
                                </span>
                              )}
                              {parentSchedule && (
                                <button
                                  type="button"
                                  onClick={() => onOpenScheduleDrawer(parentSchedule)}
                                  className="truncate font-medium hover:text-[#36784a] hover:underline dark:hover:text-emerald-400"
                                >
                                  · {parentSchedule.title}
                                </button>
                              )}
                              {task.follow_up_date && (
                                <span className="font-mono-tabular inline-flex items-center gap-1 rounded bg-slate-200/80 px-1.5 py-0.5 font-semibold text-slate-700 dark:bg-[#0f172a] dark:text-slate-300">
                                  <AlarmClock className="h-3 w-3" />
                                  {formatShortDate(task.follow_up_date)}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className="mt-1 block w-full text-left text-sm font-semibold text-slate-800 hover:text-[#36784a] dark:text-slate-100 dark:hover:text-emerald-400"
                            >
                              {task.title}
                            </button>

                            {task.note && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                                {task.note}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => snoozeTask(task.id, null)}
                              title="Unsnooze now"
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#36784a] hover:text-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Wake</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => completeTask(task.id)}
                              aria-label={`Complete "${task.title}"`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-[#36784a] hover:bg-[#36784a] hover:text-white dark:border-[#334155] dark:bg-[#0f172a]"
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
