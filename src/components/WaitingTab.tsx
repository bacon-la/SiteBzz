import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Clock,
  Plus,
  UserCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  LocationFilter,
  Project,
  ScheduleItem,
  ScopeItem,
  ScopeQueueSummary,
  SortMode,
  TaskItem,
  Trade,
} from '../types';
import { getDaysWaiting } from '../utils/dates';
import {
  formatScopeTitleWithStatus,
  getScopeTaskQueue,
} from '../utils/dependencies';
import { sortByTaskMode } from '../utils/sorting';
import {
  DueDateLabel,
  LocationChip,
  PriorityBadge,
  nextLocationTag,
} from './TaskRowBadges';

interface WaitingEntry {
  task: TaskItem;
  parentScope: ScopeItem | null;
  parentGroup: ScheduleItem | null;
  queueSummary: ScopeQueueSummary | null;
}

interface WaitingTabProps {
  filteredScopeItems: ScopeItem[];
  allTasks: TaskItem[];
  projectFilter: string;
  tradeFilter: string;
  locationFilter: LocationFilter;
  sortMode: SortMode;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  scheduleGroupMap: Map<string, ScheduleItem>;
  onOpenScopeItem: (item: ScopeItem) => void;
  onOpenScheduleGroup: (group: ScheduleItem) => void;
  onEditTask: (task: TaskItem) => void;
  onAddNew: () => void;
}

export const WaitingTab: React.FC<WaitingTabProps> = ({
  filteredScopeItems,
  allTasks,
  projectFilter,
  tradeFilter,
  locationFilter,
  sortMode,
  projectMap,
  tradeMap,
  scheduleGroupMap,
  onOpenScopeItem,
  onOpenScheduleGroup,
  onEditTask,
  onAddNew,
}) => {
  const {
    toggleTaskWaiting,
    completeTask,
    updateTask,
    setTaskLocationTag,
    reorderTaskInTab,
  } = useStore();
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const waitingEntries = useMemo<WaitingEntry[]>(() => {
    const entries: WaitingEntry[] = [];

    const openFilteredScopes = filteredScopeItems.filter((s) => s.status !== 'done');
    for (const scope of openFilteredScopes) {
      const queue = getScopeTaskQueue(scope.id, allTasks);
      if (queue.activeTask && queue.activeTask.waiting_on) {
        if (locationFilter !== 'all' && queue.activeTask.location_tag !== locationFilter) {
          continue;
        }
        const parentGroup = scope.schedule_item_id
          ? scheduleGroupMap.get(scope.schedule_item_id) ?? null
          : null;
        entries.push({
          task: queue.activeTask,
          parentScope: scope,
          parentGroup,
          queueSummary: queue,
        });
      }
    }

    const standaloneWaiting = allTasks.filter((t) => {
      if (t.scope_item_id !== null) return false;
      if (t.status !== 'open' || !t.waiting_on) return false;
      if (projectFilter !== 'ALL' && t.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && t.trade_id !== tradeFilter) return false;
      if (locationFilter !== 'all' && t.location_tag !== locationFilter) return false;
      return true;
    });

    for (const task of standaloneWaiting) {
      entries.push({
        task,
        parentScope: null,
        parentGroup: null,
        queueSummary: null,
      });
    }

    return sortByTaskMode(entries, sortMode);
  }, [
    filteredScopeItems,
    allTasks,
    scheduleGroupMap,
    projectFilter,
    tradeFilter,
    locationFilter,
    sortMode,
  ]);

  const visibleTaskIds = useMemo(
    () => waitingEntries.map((e) => e.task.id),
    [waitingEntries]
  );

  const handleNoteBlur = (task: TaskItem) => {
    const draft = noteDrafts[task.id];
    if (draft !== undefined && draft.trim() !== task.note.trim()) {
      updateTask(task.id, { note: draft });
    }
  };

  if (waitingEntries.length === 0) {
    return (
      <div className="border-y border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
        <p className="text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
          Nothing stuck in Waiting
        </p>
        <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
          {locationFilter !== 'all'
            ? `No waiting ${locationFilter.toUpperCase()} tasks match your filters.`
            : 'Pending proposals, COs, and handoffs you are waiting on appear here.'}
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#80ad95] px-4 py-2 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Track Waiting Task</span>
        </button>
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
      {waitingEntries.map(({ task, parentScope, parentGroup, queueSummary }, idx) => {
        const proj = projectMap.get(task.project_id);
        const tradeId = parentScope?.trade_id ?? task.trade_id ?? null;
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
            ? 'bg-[#fee2e2] text-[#b91c1c] dark:bg-red-500/20 dark:text-red-300'
            : daysWaiting >= 3
            ? 'bg-[#fef3c7] text-[#b45309] dark:bg-amber-500/20 dark:text-amber-300'
            : 'bg-[#f2f5f3] text-[#42524a] dark:bg-[#0f172a] dark:text-[#94a3b8]';

        return (
          <div key={task.id} className="px-2 py-2">
            <div className="flex items-start gap-1.5">
              {/* Left Edge: 40x40 Check-Circle Completion Target */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  completeTask(task.id);
                }}
                aria-label={`Complete "${task.title}"`}
                className="group/chk flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#80ad95]/15 active:scale-95"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#80ad95] bg-white text-transparent transition-colors group-hover/chk:bg-[#80ad95] group-hover/chk:text-[#0c1d14] dark:bg-[#0f172a]">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>

              {/* Center Content */}
              <div className="min-w-0 flex-1">
                {/* Parent Breadcrumb ABOVE Title */}
                <div className="mb-0.5 flex flex-wrap items-center gap-1 text-[12px] font-semibold leading-tight text-[#42524a] dark:text-[#94a3b8]">
                  <span className="font-mono-tabular font-bold text-[#111a16] dark:text-slate-200">
                    [{proj?.short_code ?? '—'}]
                  </span>
                  {parentScope && (
                    <>
                      <span aria-hidden="true">·</span>
                      {parentGroup && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenScheduleGroup(parentGroup)}
                            className="max-w-[140px] truncate text-[#42524a] hover:text-[#2e6c4a] hover:underline dark:text-[#94a3b8] dark:hover:text-[#80ad95]"
                          >
                            {parentGroup.title}
                          </button>
                          <span aria-hidden="true" className="opacity-65">
                            ›
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenScopeItem(parentScope)}
                        className="max-w-[230px] truncate text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                      >
                        {formatScopeTitleWithStatus(parentScope)}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    className="block min-w-0 flex-1 text-left text-[16px] font-semibold leading-tight text-[#111a16] hover:text-[#2e6c4a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                  >
                    {task.title}
                  </button>

                  <span
                    className={`font-mono-tabular inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[12px] font-bold ${ageClass}`}
                    title={`Waiting ${daysWaiting} day${daysWaiting === 1 ? '' : 's'}`}
                  >
                    <Clock className="h-3 w-3" />
                    <span>{daysWaiting}d</span>
                  </span>
                </div>

                {/* Compact Single Metadata Row */}
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                  <PriorityBadge priority={task.priority} />
                  <LocationChip
                    locationTag={task.location_tag}
                    onCycle={() =>
                      setTaskLocationTag(task.id, nextLocationTag(task.location_tag))
                    }
                    showEmptyTrigger
                  />
                  {trade && (
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: trade.color }}
                      />
                      <span>{trade.name}</span>
                    </span>
                  )}
                  {task.due_date && (
                    <>
                      <span aria-hidden="true">·</span>
                      <DueDateLabel dueDate={task.due_date} />
                    </>
                  )}
                </div>

                {/* Compact Inline-Editable Follow-Up Note */}
                <input
                  type="text"
                  value={draftValue}
                  onChange={(e) =>
                    setNoteDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                  }
                  onBlur={() => handleNoteBlur(task)}
                  placeholder="Follow-up note (who, quote $, last ping)..."
                  aria-label={`Waiting note for ${task.title}`}
                  className="mt-1.5 min-h-[34px] w-full rounded border border-[#d1dad5] bg-[#f2f5f3] px-2 text-[13px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                />

                {/* Preview + Compact One-Tap Actions */}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  {nextQueued ? (
                    <span className="inline-flex min-w-0 items-center gap-1 text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                      <ArrowRight className="h-3 w-3 shrink-0 text-[#2e6c4a] dark:text-[#80ad95]" />
                      <span className="truncate">
                        Next:{' '}
                        <strong className="text-[#111a16] dark:text-slate-200">
                          {nextQueued.title}
                        </strong>
                        {extraAfterNext > 0 && ` (+${extraAfterNext})`}
                      </span>
                    </span>
                  ) : (
                    <span />
                  )}

                  <div className="flex shrink-0 items-center gap-1.5">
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
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[12px] font-bold text-[#111a16] transition-colors hover:border-[#80ad95] hover:text-[#2e6c4a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>My Turn</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Edge: Stacked Up/Down Reorder Controls */}
              <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5 pt-0.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderTaskInTab('waiting', task.id, 'up', visibleTaskIds);
                  }}
                  aria-label={`Move "${task.title}" up`}
                  className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === waitingEntries.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderTaskInTab('waiting', task.id, 'down', visibleTaskIds);
                  }}
                  aria-label={`Move "${task.title}" down`}
                  className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
