import React, { useMemo } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, CalendarPlus, Check, Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  LocationFilter,
  Project,
  ScheduleItem,
  ScopeItem,
  SortMode,
  TaskItem,
  Trade,
} from '../types';
import { getDaysWaiting } from '../utils/dates';
import { formatScopeTitleWithStatus } from '../utils/dependencies';
import { sortTasksList } from '../utils/sorting';
import {
  DueDateLabel,
  LocationChip,
  PriorityBadge,
  nextLocationTag,
} from './TaskRowBadges';

interface RadarTabProps {
  radarTasks: TaskItem[];
  locationFilter: LocationFilter;
  sortMode: SortMode;
  scopeMap: Map<string, ScopeItem>;
  scheduleGroupMap: Map<string, ScheduleItem>;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onOpenScopeItem: (item: ScopeItem) => void;
  onOpenScheduleGroup: (group: ScheduleItem) => void;
  onEditTask: (task: TaskItem) => void;
  onAddNew: () => void;
  onConvertedToScope: (newItem: ScopeItem) => void;
}

export const RadarTab: React.FC<RadarTabProps> = ({
  radarTasks,
  locationFilter,
  sortMode,
  scopeMap,
  scheduleGroupMap,
  projectMap,
  tradeMap,
  onOpenScopeItem,
  onOpenScheduleGroup,
  onEditTask,
  onAddNew,
  onConvertedToScope,
}) => {
  const {
    completeTask,
    promoteRadarTaskToNext,
    convertRadarTaskToScopeItem,
    setTaskLocationTag,
    reorderTaskInTab,
  } = useStore();

  const sortedRadarTasks = useMemo(() => {
    const locFiltered = radarTasks.filter((t) =>
      locationFilter === 'all' ? true : t.location_tag === locationFilter
    );
    return sortTasksList(locFiltered, sortMode);
  }, [radarTasks, locationFilter, sortMode]);

  const visibleIds = useMemo(
    () => sortedRadarTasks.map((t) => t.id),
    [sortedRadarTasks]
  );

  if (sortedRadarTasks.length === 0) {
    return (
      <div className="border-y border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
        <p className="text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
          Radar is clear
        </p>
        <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
          {locationFilter !== 'all'
            ? `No ${locationFilter.toUpperCase()} radar items match your filters.`
            : 'Park warranty callbacks and orphan punch tasks here until you need them.'}
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#80ad95] px-4 py-2 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Add Radar Task</span>
        </button>
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
      {sortedRadarTasks.map((task, idx) => {
        const proj = projectMap.get(task.project_id);
        const parentScope = task.scope_item_id
          ? scopeMap.get(task.scope_item_id) ?? null
          : null;
        const parentGroup = parentScope?.schedule_item_id
          ? scheduleGroupMap.get(parentScope.schedule_item_id) ?? null
          : null;
        const tradeId = parentScope?.trade_id ?? task.trade_id ?? null;
        const trade = tradeId ? tradeMap.get(tradeId) : undefined;
        const ageDays = getDaysWaiting(task.created_at);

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
                        className="max-w-[200px] truncate text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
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
                  <span className="font-mono-tabular text-[12px]">
                    · {ageDays === 0 ? 'Today' : `${ageDays}d`}
                  </span>
                </div>

                {task.note && (
                  <p className="mt-0.5 line-clamp-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                    {task.note}
                  </p>
                )}

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => promoteRadarTaskToNext(task.id)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#80ad95] px-2.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>Promote to Next</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const created = convertRadarTaskToScopeItem(task.id);
                      if (created) {
                        onConvertedToScope(created);
                      }
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[12px] font-semibold text-[#111a16] hover:border-[#80ad95] hover:text-[#2e6c4a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-[#80ad95]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>To Schedule</span>
                  </button>
                </div>
              </div>

              {/* Right Edge: Stacked Up/Down Reorder Controls */}
              <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5 pt-0.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderTaskInTab('radar', task.id, 'up', visibleIds);
                  }}
                  aria-label={`Move "${task.title}" up`}
                  className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === sortedRadarTasks.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderTaskInTab('radar', task.id, 'down', visibleIds);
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
