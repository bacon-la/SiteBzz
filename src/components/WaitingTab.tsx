import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Clock, Plus, UserCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Project, ScheduleItem, ScheduleQueueSummary, TaskItem, Trade } from '../types';
import { formatDurationLabel, getDaysWaiting } from '../utils/dates';
import { getScheduleTaskQueue } from '../utils/dependencies';

interface WaitingEntry {
  task: TaskItem;
  parentSchedule: ScheduleItem | null;
  queueSummary: ScheduleQueueSummary | null;
}

interface WaitingTabProps {
  filteredScheduleItems: ScheduleItem[];
  allTasks: TaskItem[];
  projectFilter: string;
  tradeFilter: string;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onOpenScheduleDrawer: (item: ScheduleItem) => void;
  onEditTask: (task: TaskItem) => void;
  onAddNew: () => void;
}

export const WaitingTab: React.FC<WaitingTabProps> = ({
  filteredScheduleItems,
  allTasks,
  projectFilter,
  tradeFilter,
  projectMap,
  tradeMap,
  onOpenScheduleDrawer,
  onEditTask,
  onAddNew,
}) => {
  const { toggleTaskWaiting, completeTask, updateTask } = useStore();
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const waitingEntries = useMemo<WaitingEntry[]>(() => {
    const entries: WaitingEntry[] = [];

    const openFilteredSchedules = filteredScheduleItems.filter((s) => s.status === 'open');
    for (const sched of openFilteredSchedules) {
      const queue = getScheduleTaskQueue(sched.id, allTasks);
      if (queue.activeTask && queue.activeTask.waiting_on) {
        entries.push({
          task: queue.activeTask,
          parentSchedule: sched,
          queueSummary: queue,
        });
      }
    }

    const standaloneWaiting = allTasks.filter((t) => {
      if (t.schedule_item_id !== null) return false;
      if (t.status !== 'open' || !t.waiting_on) return false;
      if (projectFilter !== 'ALL' && t.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && t.trade_id !== tradeFilter) return false;
      return true;
    });

    for (const task of standaloneWaiting) {
      entries.push({
        task,
        parentSchedule: null,
        queueSummary: null,
      });
    }

    return entries.sort((a, b) =>
      a.task.status_updated_at.localeCompare(b.task.status_updated_at)
    );
  }, [filteredScheduleItems, allTasks, projectFilter, tradeFilter]);

  const handleNoteBlur = (task: TaskItem) => {
    const draft = noteDrafts[task.id];
    if (draft !== undefined && draft.trim() !== task.note.trim()) {
      updateTask(task.id, { note: draft });
    }
  };

  if (waitingEntries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]/50">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#36784a]/15 text-[#36784a] dark:text-emerald-400">
          <Clock className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
          Nothing stuck in Waiting
        </h3>
        <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-[#94a3b8]">
          Active queue-head handoffs, quotes, and approvals you&apos;re waiting on show up here automatically.
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#36784a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d]"
        >
          <Plus className="h-4 w-4" />
          <span>Track Waiting Task</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {waitingEntries.map(({ task, parentSchedule, queueSummary }) => {
        const proj = projectMap.get(task.project_id);
        const tradeId = parentSchedule?.trade_id ?? task.trade_id ?? null;
        const trade = tradeId ? tradeMap.get(tradeId) : undefined;
        const daysWaiting = getDaysWaiting(task.status_updated_at);
        const draftValue = noteDrafts[task.id] ?? task.note;
        const nextQueued = queueSummary?.nextTask ?? null;
        const extraAfterNext = Math.max(
          0,
          (queueSummary?.remainingAfterActiveCount ?? 0) - 1
        );

        const ageClass =
          daysWaiting >= 5
            ? 'bg-rose-500/15 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
            : daysWaiting >= 3
            ? 'bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
            : 'bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-slate-300';

        return (
          <div
            key={task.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#334155] dark:bg-[#1e293b]"
          >
            {/* Header Row: Parent Breadcrumb + Days Waiting Badge */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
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
                      className="inline-flex min-w-0 items-center gap-1 font-semibold text-slate-700 hover:text-[#36784a] hover:underline dark:text-slate-200 dark:hover:text-emerald-400"
                    >
                      <span className="truncate">{parentSchedule.title}</span>
                      <span className="font-mono-tabular shrink-0 text-[11px] font-normal text-slate-400">
                        ({formatDurationLabel(parentSchedule.duration_days)})
                      </span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Standalone
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="mt-1.5 block w-full text-left text-base font-bold leading-snug text-slate-900 hover:text-[#36784a] dark:text-[#f8fafc] dark:hover:text-emerald-400"
                >
                  {task.title}
                </button>
              </div>

              <span
                className={`font-mono-tabular inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${ageClass}`}
                title={`Waiting ${daysWaiting} day${daysWaiting === 1 ? '' : 's'}`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{daysWaiting}d</span>
              </span>
            </div>

            {/* Inline-Editable Follow-Up Note */}
            <div className="mt-3">
              <textarea
                rows={2}
                value={draftValue}
                onChange={(e) =>
                  setNoteDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                }
                onBlur={() => handleNoteBlur(task)}
                placeholder="Add who you're waiting on, quote $, or last follow-up date..."
                aria-label={`Waiting note for ${task.title}`}
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-[#36784a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:focus:bg-[#0f172a]"
              />
            </div>

            {/* Next After This Preview */}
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
                  {extraAfterNext > 0 && (
                    <span className="ml-1 font-mono-tabular text-[11px] text-slate-400">
                      (+{extraAfterNext} more)
                    </span>
                  )}
                </span>
              </div>
            )}

            {/* One-Tap Action Buttons: My Turn + Mark Done */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const currentDraft = noteDrafts[task.id];
                  toggleTaskWaiting(
                    task.id,
                    false,
                    currentDraft !== undefined ? currentDraft : undefined
                  );
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#36784a] hover:bg-[#36784a]/10 hover:text-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:border-[#36784a] dark:hover:text-emerald-400"
              >
                <UserCheck className="h-4 w-4" />
                <span>My Turn</span>
              </button>

              <button
                type="button"
                onClick={() => completeTask(task.id)}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#36784a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d]"
              >
                <Check className="h-4 w-4 stroke-[2.5]" />
                <span>Mark Done</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
