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
  Plus,
  RotateCcw,
  X,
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
import {
  addDaysToDateString,
  formatDurationLabel,
  formatShortDate,
  getTodayString,
} from '../utils/dates';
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

export interface NextQueueRowItem {
  task: TaskItem;
  parentScope: ScopeItem | null;
  parentGroup: ScheduleItem | null;
  queueSummary: ScopeQueueSummary | null;
}

interface NextTabProps {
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
  onAddTaskForScope: (scope: ScopeItem) => void;
}

export const NextTab: React.FC<NextTabProps> = ({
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
  onAddTaskForScope,
}) => {
  const {
    completeTask,
    toggleTaskWaiting,
    setTaskLocationTag,
    snoozeTask,
    markScopeItemDone,
    reorderTaskInTab,
  } = useStore();

  const [snoozedExpanded, setSnoozedExpanded] = useState(false);
  const [gcFooterExpanded, setGcFooterExpanded] = useState(false);
  const [snoozeTargetId, setSnoozeTargetId] = useState<string | null>(null);
  const [customSnoozeDate, setCustomSnoozeDate] = useState('');
  const [snoozeNote, setSnoozeNote] = useState('');

  const today = getTodayString();

  const { activeRows, snoozedRows, gcScopesWithoutTasks } = useMemo(() => {
    const active: NextQueueRowItem[] = [];
    const snoozed: NextQueueRowItem[] = [];
    const gcWithoutTasks: ScopeItem[] = [];

    const openFilteredScopes = filteredScopeItems
      .filter((s) => s.status !== 'done')
      .sort((a, b) => a.sort_order - b.sort_order);

    for (const scope of openFilteredScopes) {
      const queue = getScopeTaskQueue(scope.id, allTasks);
      const parentGroup = scope.schedule_item_id
        ? scheduleGroupMap.get(scope.schedule_item_id) ?? null
        : null;

      if (queue.activeTask) {
        const head = queue.activeTask;
        if (!head.waiting_on) {
          const matchesLoc =
            locationFilter === 'all' || head.location_tag === locationFilter;
          if (!matchesLoc) continue;

          const isSnoozed = Boolean(head.follow_up_date && head.follow_up_date > today);
          const entry: NextQueueRowItem = {
            task: head,
            parentScope: scope,
            parentGroup,
            queueSummary: queue,
          };
          if (isSnoozed) {
            snoozed.push(entry);
          } else {
            active.push(entry);
          }
        }
      } else {
        const trade = tradeMap.get(scope.trade_id);
        if (trade?.is_self_performed) {
          gcWithoutTasks.push(scope);
        }
      }
    }

    const standaloneOpen = allTasks.filter((t) => {
      if (t.scope_item_id !== null) return false;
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
        parentScope: null,
        parentGroup: null,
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
      snoozedRows: sortByTaskMode(snoozed, sortMode),
      gcScopesWithoutTasks: gcWithoutTasks,
    };
  }, [
    filteredScopeItems,
    allTasks,
    scheduleGroupMap,
    tradeMap,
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

  return (
    <div className="space-y-2.5">
      {activeRows.length === 0 && snoozedRows.length === 0 ? (
        <div className="border-y border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
          <p className="text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
            Next queue is clear
          </p>
          <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
            {locationFilter !== 'all'
              ? `No active ${locationFilter.toUpperCase()} mini-tasks match your current filters.`
              : 'No active mini-tasks need your hands right now.'}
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
          {/* High-Density Mini-Task Rows (ONLY Tasks) */}
          {activeRows.length > 0 && (
            <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
              {activeRows.map(({ task, parentScope, parentGroup, queueSummary }, idx) => {
                const proj = projectMap.get(task.project_id);
                const tradeId = parentScope?.trade_id ?? task.trade_id ?? null;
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
                    className="px-2 py-2 transition-colors hover:bg-[#f2f5f3]/60 dark:hover:bg-[#0f172a]/40"
                  >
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

                      {/* Center Content: Compact Parent Breadcrumb -> Task Title -> Metadata */}
                      <div className="min-w-0 flex-1">
                        {/* Compact Single-Line Parent Breadcrumb ABOVE Title */}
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
                          {trade && (
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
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
                                Next:{' '}
                                <strong className="text-[#111a16] dark:text-slate-200">
                                  {nextQueued.title}
                                </strong>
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

                      {/* Right Edge: Stacked Up/Down Reorder Controls */}
                      <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderTaskInTab('next', task.id, 'up', visibleTaskIds);
                          }}
                          aria-label={`Move "${task.title}" up`}
                          className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeRows.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderTaskInTab('next', task.id, 'down', visibleTaskIds);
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
                  {snoozedRows.map(({ task, parentScope, parentGroup }) => {
                    const proj = projectMap.get(task.project_id);
                    const tradeId = parentScope?.trade_id ?? task.trade_id ?? null;
                    const trade = tradeId ? tradeMap.get(tradeId) : undefined;

                    return (
                      <div key={task.id} className="px-2 py-2">
                        <div className="flex items-center gap-1.5">
                          {/* Left Edge: 40x40 Check-Circle */}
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

                          <div className="min-w-0 flex-1">
                            <div className="mb-0.5 flex flex-wrap items-center gap-1 text-[11px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                              <span className="font-mono-tabular font-bold">
                                [{proj?.short_code ?? '—'}]
                              </span>
                              {parentScope && (
                                <>
                                  <span>·</span>
                                  {parentGroup && (
                                    <>
                                      <span className="truncate">{parentGroup.title}</span>
                                      <span>›</span>
                                    </>
                                  )}
                                  <span className="truncate text-[#2e6c4a] dark:text-[#80ad95]">
                                    {parentScope.title}
                                  </span>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className="block w-full truncate text-left text-[15px] font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                            >
                              {task.title}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                              <LocationChip locationTag={task.location_tag} />
                              {trade && <span>{trade.name}</span>}
                              {task.follow_up_date && (
                                <span className="font-mono-tabular inline-flex items-center gap-0.5">
                                  · <AlarmClock className="h-3 w-3" />
                                  {formatShortDate(task.follow_up_date)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                snoozeTask(task.id, null);
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[12px] font-semibold text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Wake</span>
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

      {/* Collapsed-by-default single-line footer: GC scope without tasks (N) */}
      {gcScopesWithoutTasks.length > 0 && (
        <section className="pt-0.5">
          <button
            type="button"
            onClick={() => setGcFooterExpanded((prev) => !prev)}
            className="flex min-h-[38px] w-full items-center justify-between border-y border-[#d1dad5] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#42524a] hover:text-[#111a16] sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]"
          >
            <span className="inline-flex items-center gap-1.5">
              {gcFooterExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
              <HardHat className="h-3.5 w-3.5 text-[#2e6c4a] dark:text-[#80ad95]" />
              <span>GC scope without tasks ({gcScopesWithoutTasks.length})</span>
            </span>
            <span className="text-[12px] font-medium">
              {gcFooterExpanded ? 'Hide' : 'Show'}
            </span>
          </button>

          {gcFooterExpanded && (
            <div className="mt-1 divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
              {gcScopesWithoutTasks.map((scope) => {
                const proj = projectMap.get(scope.project_id);
                const trade = tradeMap.get(scope.trade_id);
                const parentGroup = scope.schedule_item_id
                  ? scheduleGroupMap.get(scope.schedule_item_id) ?? null
                  : null;
                const isInProgress = scope.status === 'in_progress';

                return (
                  <div
                    key={scope.id}
                    className="flex items-center gap-1.5 border-l-[3px] border-l-[#80ad95] px-2 py-2"
                  >
                    {/* Left Edge: 40x40 Check-Circle */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markScopeItemDone(scope.id);
                      }}
                      aria-label={`Mark GC scope "${scope.title}" complete`}
                      title="Mark scope complete"
                      className="group/chk flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#80ad95]/15 active:scale-95"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#80ad95] bg-white text-transparent transition-colors group-hover/chk:bg-[#80ad95] group-hover/chk:text-[#0c1d14] dark:bg-[#0f172a]">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenScopeItem(scope)}
                        className="block w-full truncate text-left text-[15px] font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                      >
                        {parentGroup && (
                          <span className="font-normal text-[#42524a] dark:text-[#94a3b8]">
                            {parentGroup.title} ›{' '}
                          </span>
                        )}
                        {scope.title}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                        <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#0c1d14]">
                          ME
                        </span>
                        {isInProgress && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#80ad95]/25 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#2e6c4a] dark:text-[#80ad95]">
                            IN PROG
                          </span>
                        )}
                        <span className="font-mono-tabular font-bold text-[#111a16] dark:text-slate-200">
                          {proj?.short_code ?? '—'}
                        </span>
                        {trade && <span>· {trade.name}</span>}
                        <span className="font-mono-tabular">
                          · {formatDurationLabel(scope.duration_days)}
                        </span>
                        {scope.start_date && (
                          <span className="font-mono-tabular inline-flex items-center gap-0.5">
                            · <Calendar className="h-3 w-3" />
                            {formatShortDate(scope.start_date)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddTaskForScope(scope);
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#80ad95] px-2.5 text-[12px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
                        title={`Add a mini-task for "${scope.title}"`}
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                        <span>Task</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
