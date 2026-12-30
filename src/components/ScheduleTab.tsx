import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Flag,
  FolderKanban,
  ListOrdered,
  Lock,
  Paperclip,
  Plus,
  X,
} from 'lucide-react';
import { TopLevelSequenceEntry, useStore } from '../context/StoreContext';
import {
  Project,
  ScheduleItem,
  ScheduleSubView,
  ScopeItem,
  Subcontractor,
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
  evaluateScopeDependencies,
  formatScopeTitleWithStatus,
  getBlockingScopeItems,
  getScopeTaskQueue,
} from '../utils/dependencies';
import { BlockingFlagBadge, DependencyBadges } from './DependencyBadges';

type OwnerFilter = 'all' | 'me' | 'subs';
type QuickAddKind = 'scope' | 'group';

interface ScheduleTabProps {
  scheduleGroups: ScheduleItem[];
  filteredScopeItems: ScopeItem[];
  allScopeItems: ScopeItem[];
  allTasks: TaskItem[];
  docCountByScopeItem: Map<string, number>;
  docCountByScheduleGroup: Map<string, number>;
  projects: Project[];
  trades: Trade[];
  projectFilter: string;
  tradeFilter: string;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  subcontractorMap: Map<string, Subcontractor>;
  scheduleGroupMap: Map<string, ScheduleItem>;
  subView: ScheduleSubView;
  onChangeSubView: (view: ScheduleSubView) => void;
  onOpenScopeItem: (item: ScopeItem) => void;
  onOpenScheduleGroup: (group: ScheduleItem) => void;
  onAddNewScopeWithDate: (presetDate: string) => void;
  onAddScopeInGroup: (group: ScheduleItem) => void;
}

interface DayBubbleOccurrence {
  item: ScopeItem;
  dayIndex: number; // 1-based
  totalDays: number;
}

type TopLevelDisplayNode =
  | {
      kind: 'group';
      group: ScheduleItem;
      sortOrder: number;
      visibleChildren: ScopeItem[];
      totalChildrenCount: number;
      doneChildrenCount: number;
    }
  | {
      kind: 'scope';
      scope: ScopeItem;
      sortOrder: number;
    };

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  scheduleGroups,
  filteredScopeItems,
  allScopeItems,
  allTasks,
  docCountByScopeItem,
  docCountByScheduleGroup,
  projects,
  trades,
  projectFilter,
  tradeFilter,
  projectMap,
  tradeMap,
  subcontractorMap,
  scheduleGroupMap,
  subView,
  onChangeSubView,
  onOpenScopeItem,
  onOpenScheduleGroup,
  onAddNewScopeWithDate,
  onAddScopeInGroup,
}) => {
  const {
    addScopeItem,
    addScheduleGroup,
    toggleScheduleGroupCollapsed,
    markScopeItemDone,
    setScopeItemStartDate,
    reorderScopeItem,
    reorderTopLevelSequence,
  } = useStore();

  // Filter state
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress'>('all');

  // Dual Quick-Add bar state (Scope default | Group)
  const [quickAddKind, setQuickAddKind] = useState<QuickAddKind>('scope');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState(
    projectFilter !== 'ALL' ? projectFilter : projects[0]?.id ?? ''
  );
  const [quickGroupId, setQuickGroupId] = useState<string>('');
  const [quickTradeId, setQuickTradeId] = useState(
    tradeFilter !== 'ALL' ? tradeFilter : trades[0]?.id ?? ''
  );
  const [quickDuration, setQuickDuration] = useState('1');

  // Expanded inline blocker or downstream popover on 14-day view bubbles
  const [expandedBubble, setExpandedBubble] = useState<{
    key: string;
    kind: 'blockers' | 'blocking';
  } | null>(null);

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

  // Groups available for the currently chosen quick-add project
  const activeQuickProjectId =
    projectFilter !== 'ALL' ? projectFilter : quickProjectId || projects[0]?.id || '';

  const quickAddGroupsForProject = useMemo(
    () =>
      scheduleGroups
        .filter((g) => g.project_id === activeQuickProjectId)
        .sort((a, b) => a.sort_order - b.sort_order),
    [scheduleGroups, activeQuickProjectId]
  );

  React.useEffect(() => {
    if (
      quickGroupId &&
      !quickAddGroupsForProject.some((g) => g.id === quickGroupId)
    ) {
      setQuickGroupId('');
    }
  }, [quickGroupId, quickAddGroupsForProject]);

  // Apply All | ME / GC | Subs filter based on trade.is_self_performed
  const ownerFilteredOpenScopes = useMemo(() => {
    return filteredScopeItems.filter((scope) => {
      if (scope.status === 'done') return false;
      if (ownerFilter === 'all') return true;
      const trade = tradeMap.get(scope.trade_id);
      const isSelf = Boolean(trade?.is_self_performed);
      return ownerFilter === 'me' ? isSelf : !isSelf;
    });
  }, [filteredScopeItems, ownerFilter, tradeMap]);

  const inProgressCount = useMemo(
    () => ownerFilteredOpenScopes.filter((s) => s.status === 'in_progress').length,
    [ownerFilteredOpenScopes]
  );

  React.useEffect(() => {
    if (statusFilter === 'in_progress' && inProgressCount === 0) {
      setStatusFilter('all');
    }
  }, [statusFilter, inProgressCount]);

  const sequenceScopes = useMemo(() => {
    const base =
      subView === 'sequence' && statusFilter === 'in_progress'
        ? ownerFilteredOpenScopes.filter((s) => s.status === 'in_progress')
        : ownerFilteredOpenScopes;
    return [...base].sort((a, b) => a.sort_order - b.sort_order);
  }, [ownerFilteredOpenScopes, subView, statusFilter]);

  // Build unified top-level sequence nodes (Schedule Groups + Standalone Scopes)
  const { topLevelNodes, topLevelOrderEntries } = useMemo(() => {
    const hasNarrowingScopeFilter =
      tradeFilter !== 'ALL' ||
      ownerFilter !== 'all' ||
      (subView === 'sequence' && statusFilter === 'in_progress');

    const childrenByGroup = new Map<string, ScopeItem[]>();
    const standaloneScopes: ScopeItem[] = [];

    for (const scope of sequenceScopes) {
      if (scope.schedule_item_id && scheduleGroupMap.has(scope.schedule_item_id)) {
        const list = childrenByGroup.get(scope.schedule_item_id) ?? [];
        list.push(scope);
        childrenByGroup.set(scope.schedule_item_id, list);
      } else {
        standaloneScopes.push(scope);
      }
    }

    // Total & done counts per group (across all scopes in that group for honest roll-up)
    const groupTotals = new Map<string, { total: number; done: number }>();
    for (const scope of allScopeItems) {
      if (!scope.schedule_item_id) continue;
      const stats = groupTotals.get(scope.schedule_item_id) ?? { total: 0, done: 0 };
      stats.total += 1;
      if (scope.status === 'done') stats.done += 1;
      groupTotals.set(scope.schedule_item_id, stats);
    }

    const nodes: TopLevelDisplayNode[] = [];

    for (const group of scheduleGroups) {
      if (projectFilter !== 'ALL' && group.project_id !== projectFilter) continue;
      const visibleChildren = (childrenByGroup.get(group.id) ?? []).sort(
        (a, b) => a.sort_order - b.sort_order
      );
      const stats = groupTotals.get(group.id) ?? { total: 0, done: 0 };

      // Hide groups with zero matching children when a narrowing filter is active,
      // or if all children in the group are already done (and there is at least 1 child)
      if (hasNarrowingScopeFilter && visibleChildren.length === 0) continue;
      if (stats.total > 0 && stats.done === stats.total && visibleChildren.length === 0) {
        continue;
      }

      nodes.push({
        kind: 'group',
        group,
        sortOrder: group.sort_order,
        visibleChildren,
        totalChildrenCount: stats.total,
        doneChildrenCount: stats.done,
      });
    }

    for (const scope of standaloneScopes) {
      nodes.push({
        kind: 'scope',
        scope,
        sortOrder: scope.sort_order,
      });
    }

    nodes.sort((a, b) => a.sortOrder - b.sortOrder);

    const orderEntries: TopLevelSequenceEntry[] = nodes.map((node) =>
      node.kind === 'group'
        ? { id: node.group.id, type: 'group' }
        : { id: node.scope.id, type: 'scope' }
    );

    return { topLevelNodes: nodes, topLevelOrderEntries: orderEntries };
  }, [
    scheduleGroups,
    sequenceScopes,
    allScopeItems,
    scheduleGroupMap,
    projectFilter,
    tradeFilter,
    ownerFilter,
    statusFilter,
    subView,
  ]);

  const rollingDays = useMemo(() => getRolling14Days(), []);
  const today = getTodayString();

  // Map multi-day scheduled scope_items onto business days Mon-Fri
  const { dayBuckets, overdueItems, beyondItems } = useMemo(() => {
    const buckets = new Map<string, DayBubbleOccurrence[]>();
    for (const day of rollingDays) {
      buckets.set(day, []);
    }

    const lastWindowDay = rollingDays[rollingDays.length - 1];
    const overdue: ScopeItem[] = [];
    const beyond: ScopeItem[] = [];

    const scheduledItems = [...ownerFilteredOpenScopes]
      .filter((s) => s.stage === 'scheduled' && Boolean(s.start_date))
      .sort((a, b) => a.sort_order - b.sort_order);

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
  }, [ownerFilteredOpenScopes, rollingDays, today]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = quickTitle.trim();
    if (!cleanTitle) return;

    const targetProject = activeQuickProjectId;

    if (quickAddKind === 'group') {
      const createdGroup = addScheduleGroup({
        project_id: targetProject,
        title: cleanTitle,
        silentToast: true,
      });
      setQuickTitle('');
      onOpenScheduleGroup(createdGroup);
      return;
    }

    const targetTrade = quickTradeId || trades[0]?.id || '';
    const parsedDuration = Number(quickDuration);
    const validDuration =
      Number.isFinite(parsedDuration) && parsedDuration > 0
        ? Math.max(0.5, Math.round(parsedDuration * 2) / 2)
        : 1;

    const createdScope = addScopeItem({
      project_id: targetProject,
      schedule_item_id: quickGroupId || null,
      trade_id: targetTrade,
      subcontractor_id: null,
      title: cleanTitle,
      duration_days: validDuration,
      stage: 'planned',
      start_date: null,
      depends_on: [],
      status: 'open',
      note: '',
      silentToast: true,
    });

    setQuickTitle('');
    onOpenScopeItem(createdScope);
  };

  // Reusable Scope Item Row Renderer (used for both standalone flat rows and nested child rows)
  const renderScopeRow = (
    item: ScopeItem,
    options: {
      isNested: boolean;
      canMoveUp: boolean;
      canMoveDown: boolean;
      onMoveUp: () => void;
      onMoveDown: () => void;
    }
  ) => {
    const proj = projectMap.get(item.project_id);
    const trade = tradeMap.get(item.trade_id);
    const isSelfPerformed = Boolean(trade?.is_self_performed);
    const sub = item.subcontractor_id
      ? subcontractorMap.get(item.subcontractor_id)
      : undefined;
    const depEval = evaluateScopeDependencies(item, allScopeItems);
    const blockingItems = getBlockingScopeItems(item.id, allScopeItems);
    const queue = getScopeTaskQueue(item.id, allTasks);
    const docCount = docCountByScopeItem.get(item.id) ?? 0;
    const isInProgress = item.status === 'in_progress';
    const endDate =
      item.start_date && item.duration_days > 1
        ? getEstimatedEndDate(item.start_date, item.duration_days)
        : null;

    return (
      <div
        key={item.id}
        className={`py-2 pr-2 transition-colors ${
          options.isNested ? 'pl-2 sm:pl-3' : 'pl-2'
        } ${
          depEval.hasConflict
            ? 'border-l-[3px] border-l-amber-500 bg-amber-50/40 dark:bg-amber-500/5'
            : isInProgress
            ? 'border-l-[3px] border-l-[#80ad95] bg-[#80ad95]/[0.06] dark:bg-[#80ad95]/[0.08]'
            : isSelfPerformed
            ? 'border-l-[3px] border-l-[#80ad95]'
            : ''
        }`}
      >
        <div className="flex items-start gap-1.5">
          {/* Left Edge: 40x40 Check-Circle Completion Target */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              markScopeItemDone(item.id);
            }}
            aria-label={`Mark "${item.title}" complete`}
            className="group/chk flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#80ad95]/15 active:scale-95"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#80ad95] bg-white text-transparent transition-colors group-hover/chk:bg-[#80ad95] group-hover/chk:text-[#0c1d14] dark:bg-[#0f172a]">
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          </button>

          {/* Main Content */}
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenScopeItem(item)}
              className="block w-full text-left text-[16px] font-semibold leading-tight text-[#111a16] hover:text-[#2e6c4a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
            >
              {item.title}
            </button>

            {/* Compact Metadata Row */}
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
              {isInProgress && (
                <span className="inline-flex items-center gap-1 rounded bg-[#80ad95] px-1.5 py-0.5 text-[11px] font-extrabold leading-none tracking-wide text-[#0c1d14]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0c1d14]" />
                  IN PROG
                </span>
              )}
              {!options.isNested && (
                <span className="font-mono-tabular rounded bg-[#e8eeea] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#111a16] dark:bg-[#0f172a] dark:text-slate-200">
                  {proj?.short_code ?? '—'}
                </span>
              )}
              <span className="inline-flex min-w-0 items-center gap-1">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: trade?.color ?? '#475569' }}
                />
                <span className="truncate">
                  {trade?.name ?? 'Trade'}
                  {sub ? ` · ${sub.name}` : ''}
                </span>
              </span>
              {isSelfPerformed && (
                <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[11px] font-bold leading-none tracking-wide text-[#0c1d14]">
                  ME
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
                onClick={() => onOpenScopeItem(item)}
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
                      setScopeItemStartDate(item.id, e.target.value || null)
                    }
                    className="font-mono-tabular bg-transparent text-[12px] font-semibold text-[#111a16] focus:outline-none dark:text-[#f8fafc]"
                  />
                  {item.start_date && (
                    <button
                      type="button"
                      onClick={() => setScopeItemStartDate(item.id, null)}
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

              <div className="flex flex-wrap items-center gap-1.5">
                <BlockingFlagBadge
                  blockingItems={blockingItems}
                  projectMap={projectMap}
                  onOpenScopeItem={onOpenScopeItem}
                />
                <DependencyBadges
                  evaluation={depEval}
                  onOpenScopeItem={onOpenScopeItem}
                />
              </div>
            </div>
          </div>

          {/* Right Edge: Stacked Up/Down Reorder Controls */}
          <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5 pt-0.5">
            <button
              type="button"
              disabled={!options.canMoveUp}
              onClick={(e) => {
                e.stopPropagation();
                options.onMoveUp();
              }}
              aria-label={`Move "${item.title}" up`}
              className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!options.canMoveDown}
              onClick={(e) => {
                e.stopPropagation();
                options.onMoveDown();
              }}
              aria-label={`Move "${item.title}" down`}
              className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {/* Sub-view Toggle: Sequence | 14-Day + Owner Filter (All | ME / GC | Subs) + Optional In Prog */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pt-1 sm:px-0">
        <div className="flex flex-wrap items-center gap-1.5">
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

          {/* Compact All | ME / GC | Subs Filter */}
          <div
            role="group"
            aria-label="Filter by self-performed or subs"
            className="inline-flex items-center overflow-hidden rounded-lg border border-[#d1dad5] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1e293b]"
          >
            <button
              type="button"
              onClick={() => setOwnerFilter('all')}
              className={`min-h-[32px] rounded-md px-2.5 text-[12px] font-bold transition-colors ${
                ownerFilter === 'all'
                  ? 'bg-[#111a16] text-white dark:bg-slate-600'
                  : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setOwnerFilter('me')}
              className={`min-h-[32px] rounded-md px-2.5 text-[12px] font-bold transition-colors ${
                ownerFilter === 'me'
                  ? 'bg-[#80ad95] text-[#0c1d14]'
                  : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8]'
              }`}
            >
              ME / GC
            </button>
            <button
              type="button"
              onClick={() => setOwnerFilter('subs')}
              className={`min-h-[32px] rounded-md px-2.5 text-[12px] font-bold transition-colors ${
                ownerFilter === 'subs'
                  ? 'bg-[#111a16] text-white dark:bg-slate-600'
                  : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8]'
              }`}
            >
              Subs
            </button>
          </div>

          {subView === 'sequence' && inProgressCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === 'in_progress' ? 'all' : 'in_progress'
                )
              }
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[12px] font-bold transition-colors ${
                statusFilter === 'in_progress'
                  ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                  : 'border-[#d1dad5] bg-white text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  statusFilter === 'in_progress' ? 'bg-[#0c1d14]' : 'bg-[#80ad95]'
                }`}
              />
              <span>In Prog ({inProgressCount})</span>
            </button>
          )}
        </div>

        <span className="font-mono-tabular text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
          {sequenceScopes.length} scope{sequenceScopes.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* ================================================================= */}
      {/* SEQUENCE VIEW                                                     */}
      {/* ================================================================= */}
      {subView === 'sequence' && (
        <div className="space-y-2">
          {/* Dual Quick-Add Bar: Scope (default) | Group */}
          <form
            onSubmit={handleQuickAdd}
            className="border-y border-[#d1dad5] bg-white px-2.5 py-2 sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]"
          >
            <div className="flex items-center gap-1.5">
              {/* Compact Scope | Group Mode Pill */}
              <div
                role="group"
                aria-label="Quick-add item type"
                className="inline-grid shrink-0 grid-cols-2 rounded-md border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]"
              >
                <button
                  type="button"
                  onClick={() => setQuickAddKind('scope')}
                  className={`min-h-[32px] rounded px-2 text-[12px] font-bold transition-colors ${
                    quickAddKind === 'scope'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Scope
                </button>
                <button
                  type="button"
                  onClick={() => setQuickAddKind('group')}
                  className={`min-h-[32px] rounded px-2 text-[12px] font-bold transition-colors ${
                    quickAddKind === 'group'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Group
                </button>
              </div>

              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={
                  quickAddKind === 'scope'
                    ? 'Quick-add scope item...'
                    : 'New schedule group (e.g., Fireplace)...'
                }
                aria-label={
                  quickAddKind === 'scope'
                    ? 'New scope item title'
                    : 'New schedule group title'
                }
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

              {quickAddKind === 'scope' && (
                <>
                  <select
                    aria-label="Optional schedule group"
                    value={quickGroupId}
                    onChange={(e) => setQuickGroupId(e.target.value)}
                    className="min-h-[32px] max-w-[165px] rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 text-[12px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  >
                    <option value="">Standalone (No Group)</option>
                    {quickAddGroupsForProject.map((g) => (
                      <option key={g.id} value={g.id}>
                        Group: {g.title}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Quick-add trade"
                    value={quickTradeId}
                    onChange={(e) => setQuickTradeId(e.target.value)}
                    className="min-h-[32px] rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 text-[12px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  >
                    {trades.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.is_self_performed ? ' (ME)' : ''}
                      </option>
                    ))}
                  </select>

                  <div className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2 dark:border-[#334155] dark:bg-[#0f172a]">
                    <input
                      type="number"
                      min={0.5}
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
                </>
              )}
            </div>
          </form>

          {/* Unified Top-Level Sequence List (Groups + Standalone Scopes) */}
          {topLevelNodes.length === 0 ? (
            <div className="border-y border-dashed border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
              <p className="text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
                No open scopes match filters
              </p>
              <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                Add a scope or group above, or adjust your filters.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
              {topLevelNodes.map((node, topIdx) => {
                if (node.kind === 'scope') {
                  return renderScopeRow(node.scope, {
                    isNested: false,
                    canMoveUp: topIdx > 0,
                    canMoveDown: topIdx < topLevelNodes.length - 1,
                    onMoveUp: () =>
                      reorderTopLevelSequence(
                        node.scope.id,
                        'scope',
                        'up',
                        topLevelOrderEntries
                      ),
                    onMoveDown: () =>
                      reorderTopLevelSequence(
                        node.scope.id,
                        'scope',
                        'down',
                        topLevelOrderEntries
                      ),
                  });
                }

                // Tier 1 Schedule Group Header + Indented Child Scopes
                const { group, visibleChildren, totalChildrenCount, doneChildrenCount } = node;
                const proj = projectMap.get(group.project_id);
                const groupDocCount = docCountByScheduleGroup.get(group.id) ?? 0;
                const childIds = visibleChildren.map((c) => c.id);

                return (
                  <div key={group.id}>
                    {/* Collapsible Group Header Row (Chevron Left, Up/Down Arrows Right, No Check-Circle) */}
                    <div className="flex items-center gap-1.5 bg-[#f2f5f3]/80 px-2 py-2 dark:bg-[#0f172a]/70">
                      {/* Left Edge: Expand / Collapse Chevron */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleScheduleGroupCollapsed(group.id);
                        }}
                        aria-label={
                          group.is_collapsed
                            ? `Expand group "${group.title}"`
                            : `Collapse group "${group.title}"`
                        }
                        className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-md text-[#42524a] transition-colors hover:bg-white hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#1e293b] dark:hover:text-white"
                      >
                        {group.is_collapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      {/* Group Title + Badges (tapping opens ScheduleGroupPage) */}
                      <button
                        type="button"
                        onClick={() => onOpenScheduleGroup(group)}
                        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left"
                      >
                        <span className="font-mono-tabular rounded bg-white px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#111a16] ring-1 ring-[#d1dad5] dark:bg-[#1e293b] dark:text-slate-200 dark:ring-[#334155]">
                          {proj?.short_code ?? '—'}
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[16px] font-bold leading-tight text-[#111a16] hover:text-[#2e6c4a] sm:text-[17px] dark:text-[#f8fafc] dark:hover:text-[#80ad95]">
                          <FolderKanban className="h-4 w-4 shrink-0 text-[#2e6c4a] dark:text-[#80ad95]" />
                          <span className="truncate">{group.title}</span>
                        </span>
                        <span className="font-mono-tabular rounded bg-[#80ad95]/20 px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#2e6c4a] dark:bg-[#80ad95]/25 dark:text-[#80ad95]">
                          {doneChildrenCount}/{totalChildrenCount} done
                        </span>
                        {groupDocCount > 0 && (
                          <span className="font-mono-tabular inline-flex items-center gap-0.5 text-[12px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                            <Paperclip className="h-3 w-3" />
                            <span>{groupDocCount}</span>
                          </span>
                        )}
                      </button>

                      {/* Quick + Scope Icon Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddScopeInGroup(group);
                        }}
                        title={`Add scope item inside "${group.title}"`}
                        aria-label={`Add scope item inside "${group.title}"`}
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-[#80ad95] bg-white px-2 text-[12px] font-bold text-[#2e6c4a] transition-colors hover:bg-[#80ad95] hover:text-[#0c1d14] dark:bg-[#1e293b] dark:text-[#80ad95] dark:hover:bg-[#80ad95] dark:hover:text-[#0c1d14]"
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                        <span className="hidden xs:inline sm:inline">Scope</span>
                      </button>

                      {/* Right Edge: Top-level Up/Down Reorder Arrows */}
                      <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5">
                        <button
                          type="button"
                          disabled={topIdx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderTopLevelSequence(
                              group.id,
                              'group',
                              'up',
                              topLevelOrderEntries
                            );
                          }}
                          aria-label={`Move group "${group.title}" up`}
                          className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={topIdx === topLevelNodes.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderTopLevelSequence(
                              group.id,
                              'group',
                              'down',
                              topLevelOrderEntries
                            );
                          }}
                          aria-label={`Move group "${group.title}" down`}
                          className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Nested Indented Child Scope Rows */}
                    {!group.is_collapsed && (
                      <div className="ml-4 border-l-2 border-[#d1dad5] divide-y divide-[#d1dad5] sm:ml-6 dark:border-[#334155] dark:divide-[#334155]">
                        {visibleChildren.length === 0 ? (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                            <span>No open scopes in this group yet.</span>
                            <button
                              type="button"
                              onClick={() => onAddScopeInGroup(group)}
                              className="font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                            >
                              + Add Scope
                            </button>
                          </div>
                        ) : (
                          visibleChildren.map((child, childIdx) =>
                            renderScopeRow(child, {
                              isNested: true,
                              canMoveUp: childIdx > 0,
                              canMoveDown: childIdx < visibleChildren.length - 1,
                              onMoveUp: () =>
                                reorderScopeItem(child.id, 'up', childIds),
                              onMoveDown: () =>
                                reorderScopeItem(child.id, 'down', childIds),
                            })
                          )
                        )}
                      </div>
                    )}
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
          {/* Earlier / Overdue Open Scopes */}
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
                  const parentGroup = item.schedule_item_id
                    ? scheduleGroupMap.get(item.schedule_item_id)
                    : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenScopeItem(item)}
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-left text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      <span className="font-mono-tabular rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                        {proj?.short_code ?? '—'}
                      </span>
                      <span className="max-w-[210px] truncate">
                        {parentGroup ? (
                          <span className="opacity-80">{parentGroup.title} › </span>
                        ) : null}
                        {item.title}
                      </span>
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
                      onClick={() => onAddNewScopeWithDate(dayStr)}
                      aria-label={`Schedule scope on ${header.monthDay}`}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[#42524a] transition-colors hover:bg-[#e8eeea] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Trade-Colored Scope Bubbles */}
                  {occurrences.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {occurrences.map(({ item, dayIndex, totalDays }) => {
                        const proj = projectMap.get(item.project_id);
                        const trade = tradeMap.get(item.trade_id);
                        const isSelfPerformed = Boolean(trade?.is_self_performed);
                        const sub = item.subcontractor_id
                          ? subcontractorMap.get(item.subcontractor_id)
                          : undefined;
                        const parentGroup = item.schedule_item_id
                          ? scheduleGroupMap.get(item.schedule_item_id)
                          : null;
                        const depEval = evaluateScopeDependencies(item, allScopeItems);
                        const blockingItems = getBlockingScopeItems(
                          item.id,
                          allScopeItems
                        );
                        const bubbleKey = `${dayStr}_${item.id}`;
                        const isBlockersOpen =
                          expandedBubble?.key === bubbleKey &&
                          expandedBubble.kind === 'blockers';
                        const isBlockingOpen =
                          expandedBubble?.key === bubbleKey &&
                          expandedBubble.kind === 'blocking';
                        const isInProgress = item.status === 'in_progress';

                        return (
                          <div key={bubbleKey} className="flex max-w-full flex-col gap-1">
                            <div
                              style={{ backgroundColor: trade?.color ?? '#475569' }}
                              className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold text-white ${
                                isSelfPerformed || isInProgress
                                  ? 'ring-2 ring-[#80ad95] ring-offset-1 ring-offset-white dark:ring-[#80ad95] dark:ring-offset-[#1e293b]'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onOpenScopeItem(item)}
                                className="flex min-w-0 items-center gap-1.5 text-left"
                              >
                                <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                                  {proj?.short_code ?? '—'}
                                </span>
                                {isInProgress && (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0c1d14]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#0c1d14]" />
                                    IN PROG
                                  </span>
                                )}
                                {isSelfPerformed && (
                                  <span className="shrink-0 rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0c1d14]">
                                    ME
                                  </span>
                                )}
                                <span className="truncate">
                                  {parentGroup ? (
                                    <span className="opacity-80">{parentGroup.title} › </span>
                                  ) : null}
                                  {item.title}
                                  {sub ? (
                                    <span className="opacity-85"> · {sub.name}</span>
                                  ) : null}
                                </span>
                                {totalDays > 1 ? (
                                  <span className="font-mono-tabular shrink-0 rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                                    Day {dayIndex}/{totalDays}
                                  </span>
                                ) : item.duration_days < 1 ? (
                                  <span className="font-mono-tabular shrink-0 rounded bg-black/20 px-1 py-0.5 text-[11px]">
                                    {formatDurationLabel(item.duration_days)}
                                  </span>
                                ) : null}
                              </button>

                              {/* Tappable Blocking Downstream Flag Indicator */}
                              {blockingItems.length > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedBubble((prev) =>
                                      prev?.key === bubbleKey && prev.kind === 'blocking'
                                        ? null
                                        : { key: bubbleKey, kind: 'blocking' }
                                    );
                                  }}
                                  aria-label={`Blocks ${blockingItems.length} downstream scopes`}
                                  title={`Blocks ${blockingItems.length} downstream scope(s)`}
                                  className="ml-0.5 inline-flex shrink-0 items-center gap-0.5 rounded bg-[#ffedd5] px-1.5 py-0.5 text-[11px] font-extrabold text-[#9a3412] transition-colors hover:bg-[#fed7aa]"
                                >
                                  <Flag className="h-3 w-3" />
                                  <span className="font-mono-tabular">
                                    {blockingItems.length}
                                  </span>
                                </button>
                              )}

                              {/* Tappable Blocked / Conflict Indicator */}
                              {(depEval.isBlocked || depEval.hasConflict) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedBubble((prev) =>
                                      prev?.key === bubbleKey && prev.kind === 'blockers'
                                        ? null
                                        : { key: bubbleKey, kind: 'blockers' }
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
                            {isBlockersOpen && depEval.openBlockers.length > 0 && (
                              <div className="w-72 max-w-full rounded-lg border border-[#d1dad5] bg-white p-2 text-[13px] shadow-md dark:border-[#334155] dark:bg-[#0f172a]">
                                <div className="mb-1 flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#111a16] dark:text-[#f8fafc]">
                                    {depEval.hasConflict
                                      ? 'Conflict — Open Blockers'
                                      : `Blocked by (${depEval.openBlockers.length})`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBubble(null)}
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
                                        onClick={() => markScopeItemDone(blocker.id)}
                                        aria-label={`Mark blocker "${blocker.title}" complete`}
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 border-[#94a3b8] bg-white text-transparent transition-colors hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-slate-500 dark:bg-[#0f172a]"
                                      >
                                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenScopeItem(blocker)}
                                        className="min-w-0 flex-1 text-left"
                                      >
                                        <span className="block truncate font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]">
                                          {formatScopeTitleWithStatus(blocker)}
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

                            {/* Inline Downstream Blocked-By-This List */}
                            {isBlockingOpen && blockingItems.length > 0 && (
                              <div className="w-72 max-w-full rounded-lg border border-[#fb923c] bg-white p-2 text-[13px] shadow-md dark:border-orange-500/40 dark:bg-[#0f172a]">
                                <div className="mb-1 flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 font-bold text-[#9a3412] dark:text-orange-300">
                                    <Flag className="h-3.5 w-3.5" />
                                    Blocks Downstream ({blockingItems.length})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBubble(null)}
                                    aria-label="Close downstream list"
                                    className="rounded p-0.5 text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="space-y-1">
                                  {blockingItems.map((downstream) => {
                                    const downProj = projectMap.get(downstream.project_id);
                                    return (
                                      <button
                                        key={downstream.id}
                                        type="button"
                                        onClick={() => {
                                          setExpandedBubble(null);
                                          onOpenScopeItem(downstream);
                                        }}
                                        className="flex w-full items-center justify-between gap-2 rounded bg-[#f2f5f3] px-2 py-1.5 text-left transition-colors hover:bg-[#e8eeea] dark:bg-[#1e293b] dark:hover:bg-slate-800"
                                      >
                                        <div className="min-w-0 flex-1">
                                          <span className="block truncate font-semibold text-[#111a16] dark:text-[#f8fafc]">
                                            {downstream.title}
                                          </span>
                                          <span className="block font-mono-tabular text-[11px] text-[#42524a] dark:text-[#94a3b8]">
                                            {downProj?.short_code ?? '—'} ·{' '}
                                            {downstream.start_date
                                              ? `Starts ${formatShortDate(downstream.start_date)}`
                                              : 'Planned'}
                                          </span>
                                        </div>
                                        <span className="shrink-0 text-[11px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                                          Open →
                                        </span>
                                      </button>
                                    );
                                  })}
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

          {/* Scheduled Beyond 14-Day Window */}
          {beyondItems.length > 0 && (
            <div className="border-y border-[#d1dad5] bg-white px-2.5 py-2 sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
              <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                Scheduled Beyond 14 Days ({beyondItems.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {beyondItems.map((item) => {
                  const proj = projectMap.get(item.project_id);
                  const trade = tradeMap.get(item.trade_id);
                  const parentGroup = item.schedule_item_id
                    ? scheduleGroupMap.get(item.schedule_item_id)
                    : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenScopeItem(item)}
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-left text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      <span className="font-mono-tabular rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-bold">
                        {proj?.short_code ?? '—'}
                      </span>
                      <span className="max-w-[200px] truncate">
                        {parentGroup ? (
                          <span className="opacity-80">{parentGroup.title} › </span>
                        ) : null}
                        {item.title}
                      </span>
                      <span className="font-mono-tabular text-[11px] opacity-90">
                        {formatCompactMonthDay(item.start_date)} ·{' '}
                        {formatDurationLabel(item.duration_days)}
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
