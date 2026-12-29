import React, { useMemo } from 'react';
import { ArrowUpRight, CalendarPlus, Plus, Radar } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Project, ScheduleItem, TaskItem, Trade } from '../types';
import { getDaysWaiting } from '../utils/dates';

interface RadarTabProps {
  radarTasks: TaskItem[];
  scheduleMap: Map<string, ScheduleItem>;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onOpenScheduleDrawer: (item: ScheduleItem) => void;
  onEditTask: (task: TaskItem) => void;
  onAddNew: () => void;
  onConvertedToSchedule: (newItem: ScheduleItem) => void;
}

export const RadarTab: React.FC<RadarTabProps> = ({
  radarTasks,
  scheduleMap,
  projectMap,
  tradeMap,
  onOpenScheduleDrawer,
  onEditTask,
  onAddNew,
  onConvertedToSchedule,
}) => {
  const { promoteRadarTaskToNext, convertRadarTaskToScheduleItem } = useStore();

  const groupedByTrade = useMemo(() => {
    const groups = new Map<string, { trade: Trade | null; tasks: TaskItem[] }>();
    for (const task of radarTasks) {
      const parentSched = task.schedule_item_id
        ? scheduleMap.get(task.schedule_item_id) ?? null
        : null;
      const tradeId = parentSched?.trade_id ?? task.trade_id ?? '__unassigned__';
      const trade = tradeId !== '__unassigned__' ? tradeMap.get(tradeId) ?? null : null;
      const key = trade ? trade.id : '__unassigned__';

      if (!groups.has(key)) {
        groups.set(key, { trade, tasks: [] });
      }
      groups.get(key)!.tasks.push(task);
    }

    return Array.from(groups.values()).sort((a, b) => {
      const nameA = a.trade?.name ?? 'ZZZ';
      const nameB = b.trade?.name ?? 'ZZZ';
      return nameA.localeCompare(nameB);
    });
  }, [radarTasks, scheduleMap, tradeMap]);

  if (radarTasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]/50">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#36784a]/15 text-[#36784a] dark:text-emerald-400">
          <Radar className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
          Radar is clear
        </h3>
        <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-[#94a3b8]">
          Park warranty callbacks, orphan punch items, and future trade pickups here so they stay off your daily Next queue until you need them.
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#36784a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Radar Task</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {groupedByTrade.map(({ trade, tasks }) => (
        <section key={trade?.id ?? 'unassigned'} className="space-y-2.5">
          <div className="flex items-center gap-2 px-0.5">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: trade?.color ?? '#64748b' }}
            />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#94a3b8]">
              {trade?.name ?? 'General / Unassigned Trade'}
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-slate-400 dark:text-slate-500">
              ({tasks.length})
            </span>
          </div>

          <div className="space-y-2.5">
            {tasks.map((task) => {
              const proj = projectMap.get(task.project_id);
              const parentSched = task.schedule_item_id
                ? scheduleMap.get(task.schedule_item_id) ?? null
                : null;
              const ageDays = getDaysWaiting(task.created_at);

              return (
                <div
                  key={task.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#334155] dark:bg-[#1e293b]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                        <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                          {proj?.short_code ?? '—'}
                        </span>
                        {parentSched && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => onOpenScheduleDrawer(parentSched)}
                              className="truncate font-semibold text-slate-700 hover:text-[#36784a] hover:underline dark:text-slate-200 dark:hover:text-emerald-400"
                            >
                              {parentSched.title}
                            </button>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-[11px]">
                          {ageDays === 0 ? 'Logged today' : `${ageDays}d on radar`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="mt-1.5 block w-full text-left text-base font-bold leading-snug text-slate-900 hover:text-[#36784a] dark:text-[#f8fafc] dark:hover:text-emerald-400"
                      >
                        {task.title}
                      </button>

                      {task.note && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-[#94a3b8]">
                          {task.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => promoteRadarTaskToNext(task.id)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#36784a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d]"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                      <span>Promote to Next</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const created = convertRadarTaskToScheduleItem(task.id);
                        if (created) {
                          onConvertedToSchedule(created);
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#36784a] hover:text-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-emerald-400"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      <span>To Schedule Item</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
