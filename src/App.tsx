import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  CalendarRange,
  CheckSquare,
  Clock,
  FileText,
  Filter,
  MapPin,
  Phone,
  Plus,
  Radar,
  Settings,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { DocModal } from './components/DocModal';
import { DocsTab } from './components/DocsTab';
import { NextTab } from './components/NextTab';
import { QuickAddModal, QuickAddMode, TaskBucketChoice } from './components/QuickAddModal';
import { RadarTab } from './components/RadarTab';
import { ScheduleGroupPage } from './components/ScheduleGroupPage';
import { ScheduleTab } from './components/ScheduleTab';
import { ScopeItemPage } from './components/ScopeItemPage';
import { SettingsModal } from './components/SettingsModal';
import { WaitingTab } from './components/WaitingTab';
import { StoreProvider, useStore } from './context/StoreContext';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  LocationFilter,
  MainTab,
  ProjectDocument,
  ScheduleItem,
  ScheduleSubView,
  ScopeItem,
  SortTabKey,
  TaskItem,
} from './types';
import { getTodayString } from './utils/dates';
import { getScopeTaskQueue } from './utils/dependencies';

const CircularSawLogo: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect width="512" height="512" rx="112" fill="#80ad95" />
    <g fill="#0c1d14">
      <circle cx="300" cy="272" r="102" />
      <polygon points="282,372 304,396 314,373" transform="rotate(-48 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(-24 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(0 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(24 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(48 300 272)" />
    </g>
    <rect x="150" y="306" width="290" height="40" fill="#80ad95" />
    <path
      d="M 250 166 L 216 140 Q 206 132 192 132 L 124 132 Q 92 132 86 168 L 80 232 Q 76 286 130 296 L 196 308 L 246 308 Z"
      fill="#0c1d14"
    />
    <line
      x1="340"
      y1="172"
      x2="368"
      y2="142"
      stroke="#0c1d14"
      strokeWidth="28"
      strokeLinecap="round"
    />
    <path d="M 183.4 308 A 122 122 0 1 1 416.6 308 Z" fill="#0c1d14" />
    <path
      d="M 120 174 Q 120 164 132 164 L 182 164 Q 196 164 190 178 L 168 242 Q 162 256 146 256 L 124 256 Q 110 256 112 240 Z"
      fill="#80ad95"
    />
    <rect x="150" y="160" width="14" height="28" rx="6" fill="#0c1d14" />
    <path
      d="M 230 172 A 122 122 0 0 0 183.4 308"
      stroke="#80ad95"
      strokeWidth="8"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d="M 330 190 A 88 88 0 0 1 384 249"
      stroke="#80ad95"
      strokeWidth="10"
      strokeLinecap="round"
      fill="none"
    />
    <circle cx="300" cy="272" r="15" fill="#80ad95" />
    <path
      d="M 90 328 L 398 328 Q 422 328 436 296"
      stroke="#0c1d14"
      strokeWidth="20"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </svg>
);

type FullPageEditorState =
  | {
      kind: 'scope';
      mode: 'new';
      presetDate?: string | null;
      presetGroupId?: string | null;
      presetProjectId?: string | null;
    }
  | { kind: 'scope'; mode: 'edit'; itemId: string }
  | { kind: 'group'; mode: 'new'; presetProjectId?: string | null }
  | { kind: 'group'; mode: 'edit'; groupId: string }
  | null;

function SiteBzzShell() {
  const {
    projects,
    trades,
    subcontractors,
    scheduleItems,
    scopeItems,
    tasks,
    documents,
    sortPrefs,
    setSortPref,
    toast,
    dismissToast,
  } = useStore();
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<MainTab>('Next');
  const [scheduleSubView, setScheduleSubView] = useState<ScheduleSubView>('sequence');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [tradeFilter, setTradeFilter] = useState<string>('ALL');
  const [locationFilter, setLocationFilter] = useState<LocationFilter>('all');

  // Full-Page Scope Item or Schedule Group Editor state
  const [editorState, setEditorState] = useState<FullPageEditorState>(null);

  // Quick Add / Task Edit Modal state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [quickAddScopeId, setQuickAddScopeId] = useState<string | null>(null);
  const [quickAddBucketOverride, setQuickAddBucketOverride] =
    useState<TaskBucketChoice | null>(null);

  // Doc Modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ProjectDocument | null>(null);

  // Settings Modal state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'general' | 'setup' | 'archive'>(
    'general'
  );

  // Guard filters if a project/trade was deleted
  useEffect(() => {
    if (projectFilter !== 'ALL' && !projects.some((p) => p.id === projectFilter)) {
      setProjectFilter('ALL');
    }
  }, [projects, projectFilter]);

  useEffect(() => {
    if (tradeFilter !== 'ALL' && !trades.some((t) => t.id === tradeFilter)) {
      setTradeFilter('ALL');
    }
  }, [trades, tradeFilter]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t])), [trades]);
  const subcontractorMap = useMemo(
    () => new Map(subcontractors.map((s) => [s.id, s])),
    [subcontractors]
  );
  const scheduleGroupMap = useMemo(
    () => new Map(scheduleItems.map((g) => [g.id, g])),
    [scheduleItems]
  );
  const scopeMap = useMemo(
    () => new Map(scopeItems.map((s) => [s.id, s])),
    [scopeItems]
  );

  const { docCountByScopeItem, docCountByScheduleGroup } = useMemo(() => {
    const scopeCounts = new Map<string, number>();
    const groupCounts = new Map<string, number>();
    for (const doc of documents) {
      if (doc.scope_item_id) {
        scopeCounts.set(doc.scope_item_id, (scopeCounts.get(doc.scope_item_id) ?? 0) + 1);
      }
      if (doc.schedule_item_id) {
        groupCounts.set(
          doc.schedule_item_id,
          (groupCounts.get(doc.schedule_item_id) ?? 0) + 1
        );
      }
    }
    return {
      docCountByScopeItem: scopeCounts,
      docCountByScheduleGroup: groupCounts,
    };
  }, [documents]);

  // Globally filtered scope items
  const filteredScopeItems = useMemo(() => {
    return scopeItems.filter((item) => {
      if (projectFilter !== 'ALL' && item.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && item.trade_id !== tradeFilter) return false;
      return true;
    });
  }, [scopeItems, projectFilter, tradeFilter]);

  const openFilteredScopeItems = useMemo(
    () => filteredScopeItems.filter((s) => s.status !== 'done'),
    [filteredScopeItems]
  );

  // Globally filtered radar tasks
  const filteredRadarTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status !== 'radar') return false;
      if (projectFilter !== 'ALL' && t.project_id !== projectFilter) return false;
      const parentScope = t.scope_item_id ? scopeMap.get(t.scope_item_id) : null;
      const resolvedTradeId = parentScope?.trade_id ?? t.trade_id ?? null;
      if (tradeFilter !== 'ALL' && resolvedTradeId !== tradeFilter) return false;
      return true;
    });
  }, [tasks, projectFilter, tradeFilter, scopeMap]);

  // Globally filtered documents
  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      if (projectFilter !== 'ALL' && doc.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && doc.trade_id !== tradeFilter) return false;
      return true;
    });
  }, [documents, projectFilter, tradeFilter]);

  // Live Next (strictly mini-tasks ONLY), Waiting, and per-tab Location counts
  const { nextCount, waitingCount, tabLocationCounts } = useMemo(() => {
    const today = getTodayString();
    const nextCounts = { all: 0, site: 0, office: 0 };
    const waitingCounts = { all: 0, site: 0, office: 0 };

    const addTaskLoc = (
      bucket: { all: number; site: number; office: number },
      task: TaskItem
    ) => {
      bucket.all++;
      if (task.location_tag === 'site') bucket.site++;
      else if (task.location_tag === 'office') bucket.office++;
    };

    for (const scope of openFilteredScopeItems) {
      const queue = getScopeTaskQueue(scope.id, tasks);
      if (queue.activeTask) {
        if (queue.activeTask.waiting_on) {
          addTaskLoc(waitingCounts, queue.activeTask);
        } else if (
          !queue.activeTask.follow_up_date ||
          queue.activeTask.follow_up_date <= today
        ) {
          addTaskLoc(nextCounts, queue.activeTask);
        }
      }
    }

    for (const task of tasks) {
      if (task.scope_item_id !== null || task.status !== 'open') continue;
      if (projectFilter !== 'ALL' && task.project_id !== projectFilter) continue;
      if (tradeFilter !== 'ALL' && task.trade_id !== tradeFilter) continue;

      if (task.waiting_on) {
        addTaskLoc(waitingCounts, task);
      } else if (!task.follow_up_date || task.follow_up_date <= today) {
        addTaskLoc(nextCounts, task);
      }
    }

    const radarCounts = { all: 0, site: 0, office: 0 };
    for (const t of filteredRadarTasks) {
      addTaskLoc(radarCounts, t);
    }

    return {
      nextCount: nextCounts.all,
      waitingCount: waitingCounts.all,
      tabLocationCounts: {
        next: nextCounts,
        waiting: waitingCounts,
        radar: radarCounts,
      },
    };
  }, [
    openFilteredScopeItems,
    tasks,
    filteredRadarTasks,
    projectFilter,
    tradeFilter,
  ]);

  const doneCount = useMemo(
    () =>
      scopeItems.filter((s) => s.status === 'done').length +
      tasks.filter((t) => t.status === 'done').length,
    [scopeItems, tasks]
  );

  const activeSortTab: SortTabKey | null =
    activeTab === 'Next'
      ? 'next'
      : activeTab === 'Waiting'
      ? 'waiting'
      : activeTab === 'Radar'
      ? 'radar'
      : null;

  const activeLocCounts = activeSortTab ? tabLocationCounts[activeSortTab] : null;
  const activeSortMode = activeSortTab ? sortPrefs[activeSortTab] : 'auto';

  const openQuickAdd = (mode?: QuickAddMode, presetDate?: string) => {
    if (mode === 'group') {
      setQuickAddOpen(false);
      setEditorState({ kind: 'group', mode: 'new' });
      return;
    }
    const wantsScope =
      mode === 'scope' || Boolean(presetDate) || (!mode && activeTab === 'Schedule');
    if (wantsScope) {
      setQuickAddOpen(false);
      setEditorState({
        kind: 'scope',
        mode: 'new',
        presetDate: presetDate ?? null,
      });
      return;
    }
    setEditingTask(null);
    setQuickAddScopeId(null);
    setQuickAddBucketOverride(null);
    setQuickAddOpen(true);
  };

  const openAddTaskForScope = (scope: ScopeItem) => {
    setEditingTask(null);
    setQuickAddScopeId(scope.id);
    setQuickAddBucketOverride('next');
    setQuickAddOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setQuickAddScopeId(null);
    setQuickAddBucketOverride(null);
    setQuickAddOpen(true);
  };

  const openScopeEditor = (item: ScopeItem) => {
    setEditorState({ kind: 'scope', mode: 'edit', itemId: item.id });
  };

  const openGroupEditor = (group: ScheduleItem) => {
    setEditorState({ kind: 'group', mode: 'edit', groupId: group.id });
  };

  const openNewScopeInGroup = (group: ScheduleItem) => {
    setEditorState({
      kind: 'scope',
      mode: 'new',
      presetGroupId: group.id,
      presetProjectId: group.project_id,
    });
  };

  const openNewDocModal = () => {
    setEditingDoc(null);
    setDocModalOpen(true);
  };

  const openEditDocModal = (doc: ProjectDocument) => {
    setEditingDoc(doc);
    setDocModalOpen(true);
  };

  const openSettings = (section: 'general' | 'setup' | 'archive' = 'general') => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

  const defaultTaskBucket: TaskBucketChoice =
    quickAddBucketOverride ??
    (activeTab === 'Waiting' ? 'waiting' : activeTab === 'Radar' ? 'radar' : 'next');

  const navItems: {
    id: MainTab;
    label: string;
    count: number;
    showMobileBadge: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'Next', label: 'Next', count: nextCount, showMobileBadge: true, icon: CheckSquare },
    { id: 'Waiting', label: 'Waiting', count: waitingCount, showMobileBadge: true, icon: Clock },
    {
      id: 'Radar',
      label: 'Radar',
      count: filteredRadarTasks.length,
      showMobileBadge: false,
      icon: Radar,
    },
    {
      id: 'Schedule',
      label: 'Schedule',
      count: openFilteredScopeItems.length,
      showMobileBadge: false,
      icon: CalendarRange,
    },
    {
      id: 'Docs',
      label: 'Docs',
      count: filteredDocs.length,
      showMobileBadge: false,
      icon: FileText,
    },
  ];

  const hasActiveFilters =
    projectFilter !== 'ALL' ||
    tradeFilter !== 'ALL' ||
    (activeSortTab !== null && locationFilter !== 'all');

  return (
    <div className="min-h-dvh bg-[#f2f5f3] text-[#111a16] dark:bg-[#0f172a] dark:text-[#f8fafc] lg:flex">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#d1dad5] lg:bg-white lg:dark:border-[#334155] lg:dark:bg-[#1e293b]/90">
        <div className="flex h-14 items-center gap-2 px-4">
          <CircularSawLogo className="h-7 w-7" />
          <span className="whitespace-nowrap text-[17px] font-extrabold tracking-tight text-[#111a16] dark:text-[#f8fafc]">
            SiteBzz
          </span>
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => openQuickAdd()}
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#80ad95] px-3 py-2 text-[14px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#80ad95] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1e293b]"
          >
            <Plus className="h-4 w-4 stroke-[2.75]" />
            <span>Add</span>
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 px-2.5" aria-label="Main navigation">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const isPriorityBadge = tab.id === 'Next' || tab.id === 'Waiting';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[40px] w-full items-center justify-between rounded-lg px-3 py-2 text-[14px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#80ad95] font-bold text-[#0c1d14]'
                    : 'text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a]/70 dark:hover:text-[#f8fafc]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </span>
                <span
                  className={`font-mono-tabular rounded px-1.5 py-0.5 text-[12px] font-bold ${
                    active
                      ? 'bg-[#0c1d14]/15 text-[#0c1d14]'
                      : isPriorityBadge && tab.count > 0
                      ? 'bg-[#80ad95]/20 text-[#2e6c4a] dark:bg-[#80ad95]/25 dark:text-[#80ad95]'
                      : 'text-[#42524a]/70 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-0.5 border-t border-[#d1dad5] p-2.5 dark:border-[#334155]">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => {
                void install();
              }}
              className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] font-bold text-[#2e6c4a] transition-colors hover:bg-[#80ad95]/15 dark:text-[#80ad95]"
            >
              <Smartphone className="h-4 w-4 shrink-0" />
              <span>Install App</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openSettings('archive')}
            className="flex min-h-[38px] w-full items-center justify-between rounded-lg px-3 py-1.5 text-[13px] font-semibold text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a]/70 dark:hover:text-[#f8fafc]"
          >
            <span className="flex items-center gap-2.5">
              <Archive className="h-4 w-4 shrink-0" />
              <span>Done Archive</span>
            </span>
            <span className="font-mono-tabular text-[12px] text-[#42524a]/75 dark:text-slate-500">
              {doneCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSettings('general')}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a]/70 dark:hover:text-[#f8fafc]"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Settings</span>
          </button>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* COMPACT STICKY TOP CHROME */}
        <header className="sticky top-0 z-30 border-b border-[#d1dad5] bg-white/95 backdrop-blur-md dark:border-[#334155] dark:bg-[#1e293b]/95">
          {/* Primary Single Top Bar (~46px) */}
          <div className="mx-auto flex h-12 max-w-5xl items-center gap-1.5 px-2 sm:px-4">
            {/* Compact Brand (Mobile/Tablet) */}
            <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
              <CircularSawLogo className="h-7 w-7" />
              <span className="hidden whitespace-nowrap text-[15px] font-extrabold tracking-tight text-[#111a16] xs:inline sm:inline dark:text-[#f8fafc]">
                SiteBzz
              </span>
            </div>

            {/* Inline Scrollable Project Filter Pills (All | P1 | P2) */}
            <div
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
              role="group"
              aria-label="Filter by project"
            >
              <button
                type="button"
                onClick={() => setProjectFilter('ALL')}
                className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-bold transition-colors ${
                  projectFilter === 'ALL'
                    ? 'bg-[#80ad95] text-[#0c1d14]'
                    : 'border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
                }`}
              >
                All
              </button>
              {projects.map((proj) => {
                const selected = projectFilter === proj.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => setProjectFilter(proj.id)}
                    title={proj.name}
                    className={`font-mono-tabular min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-bold transition-colors ${
                      selected
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
                    }`}
                  >
                    {proj.short_code}
                  </button>
                );
              })}
            </div>

            {/* Right Controls: Compact Trade Dropdown + Settings + Primary + Add */}
            <div className="flex shrink-0 items-center gap-1">
              <div className="relative">
                <Filter className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#42524a] dark:text-[#94a3b8]" />
                <select
                  aria-label="Filter by trade"
                  value={tradeFilter}
                  onChange={(e) => setTradeFilter(e.target.value)}
                  className={`h-8 max-w-[96px] cursor-pointer rounded-md border py-1 pl-6 pr-1.5 text-[12px] font-bold transition-colors focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] sm:max-w-[160px] sm:pl-7 sm:pr-2 ${
                    tradeFilter !== 'ALL'
                      ? 'border-[#80ad95] bg-[#80ad95]/20 text-[#111a16] dark:text-[#f8fafc]'
                      : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]'
                  }`}
                >
                  <option value="ALL">Trades</option>
                  {trades.map((trade) => (
                    <option key={trade.id} value={trade.id}>
                      {trade.name}
                    </option>
                  ))}
                </select>
              </div>

              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={() => {
                    void install();
                  }}
                  aria-label="Install SiteBzz app"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d1dad5] bg-[#f2f5f3] text-[#2e6c4a] transition-colors hover:bg-[#e8eeea] lg:hidden dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#80ad95]"
                >
                  <Smartphone className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => openSettings('general')}
                aria-label="Open settings"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] transition-colors hover:bg-[#e8eeea] hover:text-[#111a16] lg:hidden dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
              >
                <Settings className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => openQuickAdd()}
                className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md bg-[#80ad95] px-2.5 text-[12px] font-extrabold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#80ad95] lg:hidden"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Slim Filter / Sort Strip (Next, Waiting, Radar) */}
          {activeSortTab && activeLocCounts && (
            <div className="border-t border-[#d1dad5] bg-[#f2f5f3]/80 dark:border-[#334155] dark:bg-[#0f172a]/85">
              <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-2 py-1.5 sm:px-4">
                {/* Segmented Location Filter: All | Site N | Office M */}
                <div
                  role="group"
                  aria-label="Filter by location tag"
                  className="inline-flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={() => setLocationFilter('all')}
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-bold transition-colors ${
                      locationFilter === 'all'
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'border border-[#d1dad5] bg-white text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                    }`}
                  >
                    <span>All</span>
                    <span className="font-mono-tabular text-[11px] opacity-80">
                      {activeLocCounts.all}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLocationFilter('site')}
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-0.5 text-[12px] font-bold transition-colors ${
                      locationFilter === 'site'
                        ? 'border-[#f59e0b] bg-[#fef3c7] text-[#92400e] dark:border-amber-400 dark:bg-amber-500/25 dark:text-amber-200'
                        : 'border-[#d1dad5] bg-white text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                    }`}
                  >
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>Site</span>
                    <span className="font-mono-tabular text-[11px] opacity-85">
                      {activeLocCounts.site}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLocationFilter('office')}
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-0.5 text-[12px] font-bold transition-colors ${
                      locationFilter === 'office'
                        ? 'border-[#38bdf8] bg-[#e0f2fe] text-[#075985] dark:border-sky-400 dark:bg-sky-500/25 dark:text-sky-200'
                        : 'border-[#d1dad5] bg-white text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Phone className="h-3 w-3 shrink-0" />
                    <span>Office</span>
                    <span className="font-mono-tabular text-[11px] opacity-85">
                      {activeLocCounts.office}
                    </span>
                  </button>
                </div>

                {/* Compact Auto | Manual Sort Pill */}
                <div
                  role="group"
                  aria-label="Sort order mode"
                  className="inline-flex shrink-0 items-center overflow-hidden rounded-md border border-[#d1dad5] bg-white dark:border-[#334155] dark:bg-[#1e293b]"
                >
                  <button
                    type="button"
                    onClick={() => setSortPref(activeSortTab, 'auto')}
                    title="Auto-sort by Priority, Due Date, then Created"
                    className={`inline-flex min-h-[28px] items-center gap-1 px-2 py-0.5 text-[11px] font-bold transition-colors ${
                      activeSortMode === 'auto'
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
                    }`}
                  >
                    <ArrowUpDown className="h-3 w-3" />
                    <span>Auto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortPref(activeSortTab, 'manual')}
                    title="Manual order (use arrows on rows)"
                    className={`min-h-[28px] border-l border-[#d1dad5] px-2 py-0.5 text-[11px] font-bold transition-colors dark:border-[#334155] ${
                      activeSortMode === 'manual'
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* OFFLINE BANNER */}
        {!isOnline && (
          <div className="border-b border-amber-400/50 bg-[#fef3c7] px-3 py-1.5 text-center text-[12px] font-bold text-[#92400e] dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5" />
              Offline jobsite mode — changes save locally on this device.
            </span>
          </div>
        )}

        {/* MAIN CONTENT AREA (Edge-to-Edge on Mobile for Max Density) */}
        <main className="mx-auto w-full max-w-5xl flex-1 pb-20 pt-1.5 sm:px-4 sm:pt-3 lg:pb-8">
          {hasActiveFilters && (
            <div className="mb-1.5 flex items-center justify-between px-2.5 sm:px-0">
              <span className="text-[12px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Filtered view active
              </span>
              <button
                type="button"
                onClick={() => {
                  setProjectFilter('ALL');
                  setTradeFilter('ALL');
                  setLocationFilter('all');
                }}
                className="text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
              >
                Reset filters
              </button>
            </div>
          )}

          {activeTab === 'Next' && (
            <NextTab
              filteredScopeItems={filteredScopeItems}
              allTasks={tasks}
              projectFilter={projectFilter}
              tradeFilter={tradeFilter}
              locationFilter={locationFilter}
              sortMode={sortPrefs.next}
              projectMap={projectMap}
              tradeMap={tradeMap}
              scheduleGroupMap={scheduleGroupMap}
              onOpenScopeItem={openScopeEditor}
              onOpenScheduleGroup={openGroupEditor}
              onEditTask={openEditTask}
              onAddNew={() => openQuickAdd('task')}
              onAddTaskForScope={openAddTaskForScope}
            />
          )}

          {activeTab === 'Waiting' && (
            <WaitingTab
              filteredScopeItems={filteredScopeItems}
              allTasks={tasks}
              projectFilter={projectFilter}
              tradeFilter={tradeFilter}
              locationFilter={locationFilter}
              sortMode={sortPrefs.waiting}
              projectMap={projectMap}
              tradeMap={tradeMap}
              scheduleGroupMap={scheduleGroupMap}
              onOpenScopeItem={openScopeEditor}
              onOpenScheduleGroup={openGroupEditor}
              onEditTask={openEditTask}
              onAddNew={() => openQuickAdd('task')}
            />
          )}

          {activeTab === 'Radar' && (
            <RadarTab
              radarTasks={filteredRadarTasks}
              locationFilter={locationFilter}
              sortMode={sortPrefs.radar}
              scopeMap={scopeMap}
              scheduleGroupMap={scheduleGroupMap}
              projectMap={projectMap}
              tradeMap={tradeMap}
              onOpenScopeItem={openScopeEditor}
              onOpenScheduleGroup={openGroupEditor}
              onEditTask={openEditTask}
              onAddNew={() => openQuickAdd('task')}
              onConvertedToScope={(newScope) => {
                setActiveTab('Schedule');
                setScheduleSubView('sequence');
                setEditorState({ kind: 'scope', mode: 'edit', itemId: newScope.id });
              }}
            />
          )}

          {activeTab === 'Schedule' && (
            <ScheduleTab
              scheduleGroups={scheduleItems}
              filteredScopeItems={openFilteredScopeItems}
              allScopeItems={scopeItems}
              allTasks={tasks}
              docCountByScopeItem={docCountByScopeItem}
              docCountByScheduleGroup={docCountByScheduleGroup}
              projects={projects}
              trades={trades}
              projectFilter={projectFilter}
              tradeFilter={tradeFilter}
              projectMap={projectMap}
              tradeMap={tradeMap}
              subcontractorMap={subcontractorMap}
              scheduleGroupMap={scheduleGroupMap}
              subView={scheduleSubView}
              onChangeSubView={setScheduleSubView}
              onOpenScopeItem={openScopeEditor}
              onOpenScheduleGroup={openGroupEditor}
              onAddNewScopeWithDate={(presetDate) => openQuickAdd('scope', presetDate)}
              onAddScopeInGroup={openNewScopeInGroup}
            />
          )}

          {activeTab === 'Docs' && (
            <DocsTab
              documents={filteredDocs}
              trades={trades}
              tradeFilter={tradeFilter}
              onChangeTradeFilter={setTradeFilter}
              projectMap={projectMap}
              tradeMap={tradeMap}
              scheduleGroupMap={scheduleGroupMap}
              scopeMap={scopeMap}
              onAddDoc={openNewDocModal}
              onEditDoc={openEditDocModal}
              onOpenLinkedScheduleGroup={openGroupEditor}
              onOpenLinkedScopeItem={openScopeEditor}
            />
          )}
        </main>
      </div>

      {/* SLIM MOBILE FIXED BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Primary tabs"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#d1dad5] bg-white/95 pb-safe backdrop-blur-md dark:border-[#334155] dark:bg-[#1e293b]/95 lg:hidden"
      >
        <div className="grid grid-cols-5 gap-1 px-1.5 py-1.5">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 transition-colors ${
                  active
                    ? 'bg-[#80ad95] text-[#0c1d14]'
                    : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
                }`}
              >
                <div className="relative">
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {tab.showMobileBadge && tab.count > 0 && (
                    <span
                      className={`font-mono-tabular absolute -right-3 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold leading-none ${
                        active
                          ? 'bg-[#0c1d14] text-white'
                          : tab.id === 'Waiting'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#80ad95] text-[#0c1d14]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </div>
                <span className="whitespace-nowrap text-[11px] font-bold leading-none tracking-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* TOAST / UNDO NOTIFICATION */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-[70] flex w-[calc(100%-1.25rem)] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-lg border border-[#334155] bg-[#111a16] px-3.5 py-2.5 text-[14px] text-white shadow-xl lg:bottom-5 dark:bg-[#1e293b]"
        >
          <span className="truncate font-medium">{toast.message}</span>
          <div className="flex shrink-0 items-center gap-2">
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  dismissToast();
                }}
                className="rounded-md bg-[#80ad95] px-2.5 py-1 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
              >
                {toast.undoLabel ?? 'Undo'}
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* FULL-PAGE SCOPE ITEM EDITOR (New & Edit) */}
      {editorState?.kind === 'scope' && (
        <ScopeItemPage
          mode={editorState.mode}
          scopeItemId={editorState.mode === 'edit' ? editorState.itemId : null}
          defaultProjectId={
            editorState.mode === 'new' && editorState.presetProjectId
              ? editorState.presetProjectId
              : projectFilter !== 'ALL'
              ? projectFilter
              : projects[0]?.id ?? ''
          }
          defaultTradeId={tradeFilter !== 'ALL' ? tradeFilter : trades[0]?.id ?? ''}
          defaultScheduleItemId={
            editorState.mode === 'new' ? editorState.presetGroupId ?? null : null
          }
          defaultStartDate={
            editorState.mode === 'new' ? editorState.presetDate ?? null : null
          }
          onClose={() => setEditorState(null)}
          onOpenScopeItem={(itemId) =>
            setEditorState({ kind: 'scope', mode: 'edit', itemId })
          }
          onOpenScheduleGroup={(groupId) =>
            setEditorState({ kind: 'group', mode: 'edit', groupId })
          }
          onEditTask={openEditTask}
        />
      )}

      {/* FULL-PAGE SCHEDULE GROUP EDITOR (New & Edit) */}
      {editorState?.kind === 'group' && (
        <ScheduleGroupPage
          mode={editorState.mode}
          scheduleGroupId={editorState.mode === 'edit' ? editorState.groupId : null}
          defaultProjectId={
            editorState.mode === 'new' && editorState.presetProjectId
              ? editorState.presetProjectId
              : projectFilter !== 'ALL'
              ? projectFilter
              : projects[0]?.id ?? ''
          }
          onClose={() => setEditorState(null)}
          onOpenScopeItem={(scopeId) =>
            setEditorState({ kind: 'scope', mode: 'edit', itemId: scopeId })
          }
          onCreateNewScopeInGroup={(groupId, projectId) =>
            setEditorState({
              kind: 'scope',
              mode: 'new',
              presetGroupId: groupId,
              presetProjectId: projectId,
            })
          }
        />
      )}

      {/* QUICK ADD (Task -> or handoff to Full-Page Scope/Group) + TASK EDIT MODAL */}
      <QuickAddModal
        isOpen={quickAddOpen}
        editingTask={editingTask}
        defaultTaskBucket={defaultTaskBucket}
        defaultLocationTag={locationFilter === 'all' ? null : locationFilter}
        defaultProjectId={projectFilter !== 'ALL' ? projectFilter : projects[0]?.id ?? ''}
        defaultTradeId={tradeFilter !== 'ALL' ? tradeFilter : trades[0]?.id ?? ''}
        defaultScopeItemId={quickAddScopeId}
        onSwitchToNewScopePage={() => {
          setQuickAddOpen(false);
          setEditorState({ kind: 'scope', mode: 'new', presetDate: null });
        }}
        onSwitchToNewGroupPage={() => {
          setQuickAddOpen(false);
          setEditorState({ kind: 'group', mode: 'new' });
        }}
        onClose={() => {
          setQuickAddOpen(false);
          setQuickAddScopeId(null);
          setQuickAddBucketOverride(null);
        }}
      />

      {/* DOC ADD / EDIT MODAL */}
      <DocModal
        isOpen={docModalOpen}
        editingDoc={editingDoc}
        defaultProjectId={projectFilter !== 'ALL' ? projectFilter : projects[0]?.id ?? ''}
        defaultTradeId={tradeFilter !== 'ALL' ? tradeFilter : trades[0]?.id ?? ''}
        onClose={() => setDocModalOpen(false)}
      />

      {/* SETTINGS & ARCHIVE DRAWER */}
      <SettingsModal
        isOpen={settingsOpen}
        initialSection={settingsSection}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <SiteBzzShell />
    </StoreProvider>
  );
}
