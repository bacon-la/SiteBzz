import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CalendarPlus, CheckCircle, Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ITEM_TYPES, ItemType, Project, Trade, WorkItem } from '../types';
import { evaluateItemDependencies } from '../utils/dependencies';
import { DependencyBadges } from './DependencyBadges';

interface RadarTabProps {
  items: WorkItem[];
  allItems: WorkItem[];
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  onEditItem: (item: WorkItem) => void;
  onAddNew: () => void;
  onGoToSchedule: () => void;
}

type GroupByMode = 'trade' | 'type';

export const RadarTab: React.FC<RadarTabProps> = ({
  items,
  allItems,
  projectMap,
  tradeMap,
  onEditItem,
  onAddNew,
  onGoToSchedule,
}) => {
  const { moveItemStatus, addToSchedulePlanned } = useStore();
  const [groupBy, setGroupBy] = useState<GroupByMode>('trade');
  const [typeFilter, setTypeFilter] = useState<ItemType | 'ALL'>('ALL');

  const filteredItems = useMemo(() => {
    if (typeFilter === 'ALL') return items;
    return items.filter((item) => item.type === typeFilter);
  }, [items, typeFilter]);

  const groupedSections = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; label: string; color?: string; items: WorkItem[] }
    >();

    for (const item of filteredItems) {
      if (groupBy === 'trade') {
        const trade = tradeMap.get(item.trade_id);
        const key = trade?.id ?? 'unknown';
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            label: trade?.name ?? 'Unassigned Trade',
            color: trade?.color ?? '#475569',
            items: [],
          });
        }
        groups.get(key)!.items.push(item);
      } else {
        const key = item.type;
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            label: item.type,
            items: [],
          });
        }
        groups.get(key)!.items.push(item);
      }
    }

    return Array.from(groups.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [filteredItems, groupBy, tradeMap]);

  return (
    <div className="space-y-4">
      {/* Radar Toolbar: Group By + Type Filter */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Group By segmented toggle */}
        <div className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-[#334155] dark:bg-[#1e293b]">
          <button
            type="button"
            onClick={() => setGroupBy('trade')}
            className={`min-h-[34px] whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              groupBy === 'trade'
                ? 'bg-[#36784a] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            Group by Trade
          </button>
          <button
            type="button"
            onClick={() => setGroupBy('type')}
            className={`min-h-[34px] whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
              groupBy === 'type'
                ? 'bg-[#36784a] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            Group by Type
          </button>
        </div>

        {/* Type Filter Buttons */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-[#36784a] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            All Types
          </button>
          {ITEM_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTypeFilter(type)}
              className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                typeFilter === type
                  ? 'bg-[#36784a] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {groupedSections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]">
          <p className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
            Nothing on Radar
          </p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500 dark:text-[#94a3b8]">
            Park warranty callbacks and orphan punch items here so you can grab them whenever that trade is back on site.
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Radar Item</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedSections.map((group) => (
            <section key={group.key}>
              <div className="mb-2 flex items-center justify-between px-0.5">
                <div className="flex items-center gap-2">
                  {group.color && (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: group.color }}
                      aria-hidden="true"
                    />
                  )}
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-[#f8fafc]">
                    {group.label}
                  </h2>
                  <span className="font-mono-tabular text-xs text-slate-400 dark:text-[#94a3b8]">
                    ({group.items.length})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {group.items.map((item) => {
                  const project = projectMap.get(item.project_id);
                  const trade = tradeMap.get(item.trade_id);
                  const evaluation = evaluateItemDependencies(item, allItems);
                  const inSchedule = item.stage === 'planned' || item.stage === 'scheduled';

                  return (
                    <article
                      key={item.id}
                      onClick={() => onEditItem(item)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 dark:border-[#334155] dark:bg-[#1e293b] dark:hover:border-slate-600"
                    >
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
                        <span className="font-medium">{item.type}</span>
                      </div>

                      <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-slate-900 dark:text-[#f8fafc]">
                        {item.title}
                      </h3>

                      {item.note && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-[#94a3b8]">
                          {item.note}
                        </p>
                      )}

                      <DependencyBadges evaluation={evaluation} onSelectBlocker={onEditItem} />

                      <div
                        className="mt-3.5 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-[#334155]/70"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => moveItemStatus(item.id, 'Action')}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#36784a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          <span>Promote to Action</span>
                        </button>

                        {inSchedule ? (
                          <button
                            type="button"
                            onClick={onGoToSchedule}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#36784a]/40 bg-[#36784a]/10 px-3 py-2 text-xs font-semibold text-[#36784a] transition-colors hover:bg-[#36784a]/20 dark:text-emerald-300"
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                            <span>In Schedule</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToSchedulePlanned(item.id)}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a]/70 dark:text-slate-100 dark:hover:bg-[#0f172a]"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Add to Schedule</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
