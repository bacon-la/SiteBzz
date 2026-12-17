import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarRange,
  CheckSquare,
  Clock,
  FileText,
  Filter,
  Plus,
  Radar,
  Settings,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { ActionTab } from './components/ActionTab';
import { DocModal } from './components/DocModal';
import { DocsTab } from './components/DocsTab';
import { ItemModal } from './components/ItemModal';
import { RadarTab } from './components/RadarTab';
import { ScheduleTab } from './components/ScheduleTab';
import { SettingsModal } from './components/SettingsModal';
import { WaitingTab } from './components/WaitingTab';
import { StoreProvider, useStore } from './context/StoreContext';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { ItemStatus, MainTab, ProjectDocument, ScheduleSubView, WorkItem } from './types';

const CircularSawLogo: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect width="512" height="512" rx="112" fill="#36784a" />
    <g fill="#ffffff">
      <circle cx="300" cy="272" r="102" />
      <polygon points="282,372 304,396 314,373" transform="rotate(-48 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(-24 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(0 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(24 300 272)" />
      <polygon points="282,372 304,396 314,373" transform="rotate(48 300 272)" />
    </g>
    <rect x="150" y="306" width="290" height="40" fill="#36784a" />
    <path
      d="M 250 166 L 216 140 Q 206 132 192 132 L 124 132 Q 92 132 86 168 L 80 232 Q 76 286 130 296 L 196 308 L 246 308 Z"
      fill="#ffffff"
    />
    <line
      x1="340"
      y1="172"
      x2="368"
      y2="142"
      stroke="#ffffff"
      strokeWidth="28"
      strokeLinecap="round"
    />
    <path d="M 183.4 308 A 122 122 0 1 1 416.6 308 Z" fill="#ffffff" />
    <path
      d="M 120 174 Q 120 164 132 164 L 182 164 Q 196 164 190 178 L 168 242 Q 162 256 146 256 L 124 256 Q 110 256 112 240 Z"
      fill="#36784a"
    />
    <rect x="150" y="160" width="14" height="28" rx="6" fill="#ffffff" />
    <path
      d="M 230 172 A 122 122 0 0 0 183.4 308"
      stroke="#36784a"
      strokeWidth="8"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d="M 330 190 A 88 88 0 0 1 384 249"
      stroke="#36784a"
      strokeWidth="10"
      strokeLinecap="round"
      fill="none"
    />
    <circle cx="300" cy="272" r="15" fill="#36784a" />
    <path
      d="M 90 328 L 398 328 Q 422 328 436 296"
      stroke="#ffffff"
      strokeWidth="20"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </svg>
);

function SiteBzzShell() {
  const { projects, trades, items, documents, toast, dismissToast } = useStore();
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<MainTab>('Action');
  const [scheduleSubView, setScheduleSubView] = useState<ScheduleSubView>('sequence');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [tradeFilter, setTradeFilter] = useState<string>('ALL');

  // Item Modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkItem | null>(null);
  const [modalPresetDate, setModalPresetDate] = useState<string | null>(null);

  // Doc Modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ProjectDocument | null>(null);

  // Settings Modal state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'general' | 'setup' | 'archive'>('general');

  // Guard filters if a project/trade was deleted in settings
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
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const docCountByItem = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of documents) {
      if (doc.item_id) {
        counts.set(doc.item_id, (counts.get(doc.item_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [documents]);

  // Globally filtered items based on top bar Project & Trade filters
  const globallyFilteredItems = useMemo(() => {
    return items.filter((item) => {
      if (projectFilter !== 'ALL' && item.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && item.trade_id !== tradeFilter) return false;
      return true;
    });
  }, [items, projectFilter, tradeFilter]);

  // Globally filtered documents based on top bar Project & Trade filters
  const globallyFilteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      if (projectFilter !== 'ALL' && doc.project_id !== projectFilter) return false;
      if (tradeFilter !== 'ALL' && doc.trade_id !== tradeFilter) return false;
      return true;
    });
  }, [documents, projectFilter, tradeFilter]);

  const actionItems = useMemo(
    () =>
      globallyFilteredItems
        .filter((i) => i.status === 'Action')
        .sort((a, b) => a.sort_order - b.sort_order),
    [globallyFilteredItems]
  );

  const waitingItems = useMemo(
    () => globallyFilteredItems.filter((i) => i.status === 'Waiting'),
    [globallyFilteredItems]
  );

  const radarItems = useMemo(
    () => globallyFilteredItems.filter((i) => i.status === 'Radar'),
    [globallyFilteredItems]
  );

  const scheduleItems = useMemo(
    () =>
      globallyFilteredItems.filter(
        (i) => i.status !== 'Done' && (i.stage === 'planned' || i.stage === 'scheduled')
      ),
    [globallyFilteredItems]
  );

  const doneCount = useMemo(
    () => items.filter((i) => i.status === 'Done').length,
    [items]
  );

  const openNewItemModal = (presetDate?: string) => {
    setEditingItem(null);
    setModalPresetDate(presetDate ?? null);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: WorkItem) => {
    setEditingItem(item);
    setModalPresetDate(null);
    setItemModalOpen(true);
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

  const defaultModalStatus: ItemStatus =
    activeTab === 'Waiting' ? 'Waiting' : activeTab === 'Radar' ? 'Radar' : 'Action';

  const navItems: {
    id: MainTab;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'Action', label: 'Action', count: actionItems.length, icon: CheckSquare },
    { id: 'Waiting', label: 'Waiting', count: waitingItems.length, icon: Clock },
    { id: 'Radar', label: 'Radar', count: radarItems.length, icon: Radar },
    { id: 'Schedule', label: 'Schedule', count: scheduleItems.length, icon: CalendarRange },
    { id: 'Docs', label: 'Docs', count: globallyFilteredDocs.length, icon: FileText },
  ];

  const activeHeadingMeta: Record<MainTab, { title: string; subtitle: string }> = {
    Action: {
      title: 'Action',
      subtitle: 'Active daily field tasks ready to clear or hand off.',
    },
    Waiting: {
      title: 'Waiting',
      subtitle: 'Pending COs, quotes, and approvals tracked by days elapsed.',
    },
    Radar: {
      title: 'Radar',
      subtitle: 'Warranty callbacks and orphan punch items grouped for site visits.',
    },
    Schedule: {
      title: 'Schedule',
      subtitle:
        scheduleSubView === 'sequence'
          ? 'Build-order sequence for planned and dated upcoming work.'
          : 'Rolling 14-day vertical agenda starting today.',
    },
    Docs: {
      title: 'Docs',
      subtitle: 'Tagged cloud links for contracts, sub proposals, cost sheets, and plans.',
    },
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-[#0f172a] dark:text-[#f8fafc] lg:flex">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white lg:dark:border-[#334155] lg:dark:bg-[#1e293b]/80">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <CircularSawLogo className="h-8 w-8" />
          <span className="whitespace-nowrap text-lg font-bold tracking-tight text-slate-900 dark:text-[#f8fafc]">
            SiteBzz
          </span>
        </div>

        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={() => openNewItemModal()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1e293b]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Item</span>
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#36784a] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a]/70 dark:hover:text-[#f8fafc]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </span>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    active ? 'text-white/90' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-slate-200 p-3 dark:border-[#334155]">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => {
                void install();
              }}
              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-[#36784a] transition-colors hover:bg-[#36784a]/10 dark:text-emerald-400"
            >
              <Smartphone className="h-4 w-4 shrink-0" />
              <span>Install App</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openSettings('archive')}
            className="flex min-h-[42px] w-full items-center justify-between rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a]/70 dark:hover:text-[#f8fafc]"
          >
            <span className="flex items-center gap-2.5">
              <Archive className="h-4 w-4 shrink-0" />
              <span>Done Archive</span>
            </span>
            <span className="font-mono-tabular text-xs text-slate-400 dark:text-slate-500">
              {doneCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSettings('general')}
            className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a]/70 dark:hover:text-[#f8fafc]"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Settings</span>
          </button>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TOP STICKY BAR: Global Controls (Project Filter + Trade Filter + Add Item on mobile) */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-slate-50/95 backdrop-blur-md dark:border-[#334155] dark:bg-[#0f172a]/95">
          <div className="mx-auto max-w-5xl px-3.5 py-2.5 sm:px-6">
            {/* Mobile Brand + Settings + Persistent + Add Item Row */}
            <div className="mb-2 flex items-center justify-between gap-2 lg:hidden">
              <div className="flex items-center gap-2">
                <CircularSawLogo className="h-8 w-8" />
                <span className="whitespace-nowrap text-base font-bold tracking-tight text-slate-900 dark:text-[#f8fafc]">
                  SiteBzz
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={() => {
                      void install();
                    }}
                    aria-label="Install SiteBzz app"
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#36784a] transition-colors hover:bg-slate-100 dark:border-[#334155] dark:bg-[#1e293b] dark:text-emerald-400"
                  >
                    <Smartphone className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openSettings('general')}
                  aria-label="Open settings"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openNewItemModal()}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#36784a] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>

            {/* Filter Row: Project Filter Pills + Trade Filter Dropdown */}
            <div className="flex items-center justify-between gap-2.5">
              {/* Project Filter */}
              <div
                className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto"
                role="group"
                aria-label="Filter by project"
              >
                <button
                  type="button"
                  onClick={() => setProjectFilter('ALL')}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    projectFilter === 'ALL'
                      ? 'bg-[#36784a] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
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
                      className={`font-mono-tabular min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-[#36784a] text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
                      }`}
                    >
                      {proj.short_code}
                    </button>
                  );
                })}
              </div>

              {/* Optional Trade Filter Dropdown */}
              <div className="relative shrink-0">
                <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#94a3b8]" />
                <select
                  aria-label="Filter by trade"
                  value={tradeFilter}
                  onChange={(e) => setTradeFilter(e.target.value)}
                  className={`min-h-[36px] max-w-[148px] cursor-pointer rounded-lg border py-1.5 pl-8 pr-2.5 text-xs font-semibold transition-colors focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] sm:max-w-[180px] ${
                    tradeFilter !== 'ALL'
                      ? 'border-[#36784a] bg-[#36784a]/15 text-slate-900 dark:text-[#f8fafc]'
                      : 'border-slate-200 bg-white text-slate-700 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]'
                  }`}
                >
                  <option value="ALL">All Trades</option>
                  {trades.map((trade) => (
                    <option key={trade.id} value={trade.id}>
                      {trade.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </header>

        {/* OFFLINE BANNER (Only shown when browser loses connectivity) */}
        {!isOnline && (
          <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-semibold text-amber-800 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5" />
              Offline jobsite mode — changes save locally on this device.
            </span>
          </div>
        )}

        {/* MAIN CONTENT AREA */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-3.5 pb-24 pt-4 sm:px-6 lg:pb-10 lg:pt-6">
          {/* Page Title & Count */}
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] sm:text-2xl">
                {activeHeadingMeta[activeTab].title}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8] sm:text-sm">
                {activeHeadingMeta[activeTab].subtitle}
              </p>
            </div>
            {(projectFilter !== 'ALL' || tradeFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setProjectFilter('ALL');
                  setTradeFilter('ALL');
                }}
                className="shrink-0 text-xs font-semibold text-[#36784a] hover:underline dark:text-emerald-400"
              >
                Reset filters
              </button>
            )}
          </div>

          {activeTab === 'Action' && (
            <ActionTab
              items={actionItems}
              allItems={items}
              docCountByItem={docCountByItem}
              projectMap={projectMap}
              tradeMap={tradeMap}
              onEditItem={openEditItemModal}
              onAddNew={() => openNewItemModal()}
            />
          )}

          {activeTab === 'Waiting' && (
            <WaitingTab
              items={waitingItems}
              allItems={items}
              docCountByItem={docCountByItem}
              projectMap={projectMap}
              tradeMap={tradeMap}
              onEditItem={openEditItemModal}
              onAddNew={() => openNewItemModal()}
            />
          )}

          {activeTab === 'Radar' && (
            <RadarTab
              items={radarItems}
              allItems={items}
              projectMap={projectMap}
              tradeMap={tradeMap}
              onEditItem={openEditItemModal}
              onAddNew={() => openNewItemModal()}
              onGoToSchedule={() => {
                setActiveTab('Schedule');
                setScheduleSubView('sequence');
              }}
            />
          )}

          {activeTab === 'Schedule' && (
            <ScheduleTab
              items={scheduleItems}
              allItems={items}
              projectMap={projectMap}
              tradeMap={tradeMap}
              subView={scheduleSubView}
              onChangeSubView={setScheduleSubView}
              onEditItem={openEditItemModal}
              onAddNew={(presetDate) => openNewItemModal(presetDate)}
            />
          )}

          {activeTab === 'Docs' && (
            <DocsTab
              documents={globallyFilteredDocs}
              trades={trades}
              tradeFilter={tradeFilter}
              onChangeTradeFilter={setTradeFilter}
              projectMap={projectMap}
              tradeMap={tradeMap}
              itemMap={itemMap}
              onAddDoc={openNewDocModal}
              onEditDoc={openEditDocModal}
              onOpenLinkedItem={openEditItemModal}
            />
          )}
        </main>
      </div>

      {/* MOBILE FIXED BOTTOM NAVIGATION BAR (5 Compact Tabs) */}
      <nav
        aria-label="Primary tabs"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe dark:border-[#334155] dark:bg-[#1e293b]/95 lg:hidden"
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
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 transition-colors ${
                  active
                    ? 'bg-[#36784a] text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="whitespace-nowrap text-[10px] font-semibold leading-none tracking-tight">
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
          className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-1.75rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white shadow-xl lg:bottom-6 dark:border-[#334155] dark:bg-[#1e293b]"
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
                className="rounded-md bg-[#36784a] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2c633d]"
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

      {/* ITEM ADD / EDIT MODAL */}
      <ItemModal
        isOpen={itemModalOpen}
        editingItem={editingItem}
        defaultProjectId={projectFilter !== 'ALL' ? projectFilter : projects[0]?.id ?? ''}
        defaultTradeId={tradeFilter !== 'ALL' ? tradeFilter : trades[0]?.id ?? ''}
        defaultStatus={defaultModalStatus}
        defaultDate={modalPresetDate}
        onClose={() => setItemModalOpen(false)}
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
