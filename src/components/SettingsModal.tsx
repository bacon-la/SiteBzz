import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Download,
  History,
  Moon,
  Plus,
  RotateCcw,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { formatDurationLabel, formatShortDate, getTodayString } from '../utils/dates';

interface SettingsModalProps {
  isOpen: boolean;
  initialSection?: 'general' | 'setup' | 'archive';
  onClose: () => void;
}

const SWATCH_COLORS = [
  '#475569',
  '#ef4444',
  '#78716c',
  '#d97706',
  '#0284c7',
  '#9333ea',
  '#ca8a04',
  '#0891b2',
  '#0d9488',
  '#db2777',
  '#4f46e5',
  '#b91c1c',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialSection = 'general',
  onClose,
}) => {
  const {
    projects,
    trades,
    scheduleItems,
    tasks,
    documents,
    theme,
    hasLegacyBackup,
    getLegacyBackupRaw,
    setTheme,
    addProject,
    updateProject,
    deleteProject,
    addTrade,
    updateTrade,
    deleteTrade,
    reopenScheduleItem,
    deleteScheduleItem,
    reopenTask,
    deleteTask,
    exportJson,
    importJson,
    clearSampleData,
    reloadSampleData,
  } = useStore();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const [section, setSection] = useState<'general' | 'setup' | 'archive'>(initialSection);

  const [newProjName, setNewProjName] = useState('');
  const [newProjCode, setNewProjCode] = useState('');

  const [newTradeName, setNewTradeName] = useState('');
  const [newTradeColor, setNewTradeColor] = useState('#0284c7');

  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
      setConfirmClear(false);
      setImportFeedback(null);
      setSetupError(null);
    }
  }, [isOpen, initialSection]);

  const doneScheduleItems = useMemo(
    () =>
      scheduleItems
        .filter((s) => s.status === 'done')
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [scheduleItems]
  );

  const doneTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 'done')
        .sort((a, b) => b.status_updated_at.localeCompare(a.status_updated_at)),
    [tasks]
  );

  const totalDoneCount = doneScheduleItems.length + doneTasks.length;

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t])), [trades]);
  const scheduleMap = useMemo(
    () => new Map(scheduleItems.map((s) => [s.id, s])),
    [scheduleItems]
  );

  if (!isOpen) return null;

  const triggerDownload = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    const payload = exportJson();
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `sitebzz-backup-${getTodayString()}.json`
    );
  };

  const handleDownloadLegacyBackup = () => {
    const raw = getLegacyBackupRaw();
    if (!raw) return;
    triggerDownload(raw, `sitebzz-legacy-items-backup-${getTodayString()}.json`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = importJson(parsed);
        if (res.ok) {
          setImportFeedback({ ok: true, msg: 'Backup restored successfully.' });
        } else {
          setImportFeedback({ ok: false, msg: res.error ?? 'Import failed.' });
        }
      } catch {
        setImportFeedback({ ok: false, msg: 'Could not parse JSON file.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim() || !newProjCode.trim()) return;
    addProject(newProjName, newProjCode);
    setNewProjName('');
    setNewProjCode('');
    setSetupError(null);
  };

  const handleAddTrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTradeName.trim()) return;
    addTrade(newTradeName, newTradeColor);
    setNewTradeName('');
    setSetupError(null);
  };

  const isEmptyWorkspace =
    scheduleItems.length === 0 && tasks.length === 0 && documents.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/70 backdrop-blur-xs sm:items-stretch"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="flex h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl sm:h-full sm:max-w-lg sm:rounded-none sm:border-l sm:border-t-0 dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#334155]">
          <h2 id="settings-title" className="text-base font-bold text-slate-900 dark:text-[#f8fafc]">
            Settings & Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 px-5 py-2.5 dark:border-[#334155]">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0f172a]">
            <button
              type="button"
              onClick={() => setSection('general')}
              className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                section === 'general'
                  ? 'bg-[#36784a] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-white'
              }`}
            >
              General
            </button>
            <button
              type="button"
              onClick={() => setSection('setup')}
              className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                section === 'setup'
                  ? 'bg-[#36784a] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-white'
              }`}
            >
              Projects & Trades
            </button>
            <button
              type="button"
              onClick={() => setSection('archive')}
              className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors ${
                section === 'archive'
                  ? 'bg-[#36784a] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-white'
              }`}
            >
              Archive ({totalDoneCount})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {section === 'general' && (
            <div className="space-y-6">
              {/* Theme Switcher */}
              <section>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Appearance
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                  Dark mode is optimized for early mornings; switch to Light mode in bright outdoor sun.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      theme === 'dark'
                        ? 'border-[#36784a] bg-[#36784a] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Moon className="h-4 w-4" />
                    <span>Dark Mode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      theme === 'light'
                        ? 'border-[#36784a] bg-[#36784a] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                    <span>Light Mode</span>
                  </button>
                </div>
              </section>

              {/* Install App (PWA) */}
              {!isInstalled && (isInstallable || isIOS) && (
                <section className="border-t border-slate-200 pt-5 dark:border-[#334155]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                        Install for Offline Jobsite Use
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                        Add SiteBzz to your home screen for full-screen standalone access offline.
                      </p>
                    </div>
                    {isInstallable ? (
                      <button
                        type="button"
                        onClick={() => {
                          void install();
                        }}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#36784a] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d]"
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>Install App</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowIOSGuide((prev) => !prev)}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#36784a] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c633d]"
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>Install on iOS</span>
                      </button>
                    )}
                  </div>
                  {showIOSGuide && isIOS && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]">
                      1. Tap the <strong className="text-slate-900 dark:text-white">Share</strong>{' '}
                      icon in Safari&apos;s toolbar.
                      <br />
                      2. Scroll down and tap{' '}
                      <strong className="text-slate-900 dark:text-white">
                        Add to Home Screen
                      </strong>
                      .
                    </div>
                  )}
                </section>
              )}

              {/* JSON Backup & Restore */}
              <section className="border-t border-slate-200 pt-5 dark:border-[#334155]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Offline Backup (JSON)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                  Export projects, trades, schedule items, tasks, and document links. Imports accept both current and legacy SiteBzz backup files.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:bg-slate-800"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Import JSON</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>

                {hasLegacyBackup && (
                  <button
                    type="button"
                    onClick={handleDownloadLegacyBackup}
                    className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <History className="h-4 w-4" />
                    <span>Download Legacy Backup (Pre-Migration)</span>
                  </button>
                )}

                {importFeedback && (
                  <p
                    className={`mt-2.5 rounded-lg px-3 py-2 text-xs font-medium ${
                      importFeedback.ok
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {importFeedback.msg}
                  </p>
                )}
              </section>

              {/* Done Archive Quick Jump */}
              <section className="border-t border-slate-200 pt-5 dark:border-[#334155]">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                      Done Archive
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                      Inspect or reopen completed schedule items and tasks.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('archive')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-100"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span className="tabular-nums">View ({totalDoneCount})</span>
                  </button>
                </div>
              </section>

              {/* Sample Data Reset */}
              <section className="border-t border-slate-200 pt-5 dark:border-[#334155]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Sample Data
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                  Start fresh with an empty slate while keeping your projects and trades.
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {confirmClear ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          clearSampleData();
                          setConfirmClear(false);
                        }}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Yes, Clear All Data</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-[#334155] dark:text-[#94a3b8]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear Sample Data</span>
                    </button>
                  )}

                  {isEmptyWorkspace && (
                    <button
                      type="button"
                      onClick={reloadSampleData}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Load Sample Data</span>
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}

          {section === 'setup' && (
            <div className="space-y-6">
              {setupError && (
                <div className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {setupError}
                </div>
              )}

              <section>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Active Projects
                </h3>
                <div className="mt-2.5 space-y-2">
                  {projects.map((proj) => (
                    <ProjectEditorRow
                      key={proj.id}
                      id={proj.id}
                      name={proj.name}
                      shortCode={proj.short_code}
                      canDelete={projects.length > 1}
                      onSave={(name, code) => updateProject(proj.id, name, code)}
                      onDelete={() => {
                        const res = deleteProject(proj.id);
                        if (!res.ok && res.error) setSetupError(res.error);
                      }}
                    />
                  ))}
                </div>

                <form onSubmit={handleAddProject} className="mt-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={newProjCode}
                    onChange={(e) => setNewProjCode(e.target.value)}
                    placeholder="Code (P3)"
                    maxLength={6}
                    className="font-mono-tabular min-h-[40px] w-24 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold uppercase text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <input
                    type="text"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="New project name..."
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#36784a] px-3 text-xs font-semibold text-white hover:bg-[#2c633d]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add</span>
                  </button>
                </form>
              </section>

              <section className="border-t border-slate-200 pt-5 dark:border-[#334155]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Trades & Bubble Colors
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94a3b8]">
                  Tap any color swatch to adjust trade bubble contrast on the 14-Day schedule.
                </p>

                <div className="mt-2.5 space-y-2">
                  {trades.map((trade) => (
                    <TradeEditorRow
                      key={trade.id}
                      id={trade.id}
                      name={trade.name}
                      color={trade.color}
                      canDelete={trades.length > 1}
                      onSave={(name, color) => updateTrade(trade.id, name, color)}
                      onDelete={() => {
                        const res = deleteTrade(trade.id);
                        if (!res.ok && res.error) setSetupError(res.error);
                      }}
                    />
                  ))}
                </div>

                <form
                  onSubmit={handleAddTrade}
                  className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="New trade color"
                      value={newTradeColor}
                      onChange={(e) => setNewTradeColor(e.target.value)}
                      className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-transparent p-0.5 dark:border-[#334155]"
                    />
                    <input
                      type="text"
                      value={newTradeName}
                      onChange={(e) => setNewTradeName(e.target.value)}
                      placeholder="New trade or subcontractor..."
                      className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                    />
                    <button
                      type="submit"
                      className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#36784a] px-3 text-xs font-semibold text-white hover:bg-[#2c633d]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SWATCH_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setNewTradeColor(hex)}
                        style={{ backgroundColor: hex }}
                        aria-label={`Pick color ${hex}`}
                        className={`h-6 w-6 rounded-full transition-transform ${
                          newTradeColor === hex
                            ? 'scale-110 ring-2 ring-[#36784a] ring-offset-2 dark:ring-offset-[#0f172a]'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </form>
              </section>
            </div>
          )}

          {section === 'archive' && (
            <div className="space-y-5">
              {totalDoneCount === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center dark:border-[#334155]">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Done Archive is empty
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#94a3b8]">
                    Completed schedule items and tasks appear here and can be reopened anytime.
                  </p>
                </div>
              ) : (
                <>
                  {doneScheduleItems.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
                        Completed Schedule Items ({doneScheduleItems.length})
                      </h3>
                      {doneScheduleItems.map((sched) => {
                        const proj = projectMap.get(sched.project_id);
                        const trade = tradeMap.get(sched.trade_id);
                        return (
                          <div
                            key={sched.id}
                            className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94a3b8]">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: trade?.color ?? '#475569' }}
                              />
                              <span className="font-medium">{trade?.name ?? 'Trade'}</span>
                              <span className="font-mono-tabular rounded bg-slate-200 px-1 py-0.5 font-semibold text-slate-700 dark:bg-[#1e293b] dark:text-slate-200">
                                {proj?.short_code ?? '—'}
                              </span>
                              <span className="font-mono-tabular">
                                {formatDurationLabel(sched.duration_days)}
                              </span>
                              {sched.start_date && (
                                <span className="font-mono-tabular">
                                  · {formatShortDate(sched.start_date)}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-semibold text-slate-700 line-through opacity-80 dark:text-slate-200">
                              {sched.title}
                            </p>
                            <div className="mt-2.5 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => reopenScheduleItem(sched.id)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#36784a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2c633d]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reopen Scope</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteScheduleItem(sched.id)}
                                aria-label={`Delete ${sched.title}`}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-500 dark:border-[#334155] dark:text-[#94a3b8]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {doneTasks.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
                        Completed Tasks ({doneTasks.length})
                      </h3>
                      {doneTasks.map((task) => {
                        const proj = projectMap.get(task.project_id);
                        const parentSched = task.schedule_item_id
                          ? scheduleMap.get(task.schedule_item_id)
                          : null;
                        return (
                          <div
                            key={task.id}
                            className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94a3b8]">
                              <span className="font-mono-tabular rounded bg-slate-200 px-1 py-0.5 font-semibold text-slate-700 dark:bg-[#1e293b] dark:text-slate-200">
                                {proj?.short_code ?? '—'}
                              </span>
                              {parentSched && (
                                <span className="truncate font-medium">
                                  · {parentSched.title}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-semibold text-slate-700 line-through opacity-80 dark:text-slate-200">
                              {task.title}
                            </p>
                            <div className="mt-2.5 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => reopenTask(task.id)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#36784a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2c633d]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reopen Task</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTask(task.id)}
                                aria-label={`Delete ${task.title}`}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-500 dark:border-[#334155] dark:text-[#94a3b8]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ProjectEditorRowProps {
  id: string;
  name: string;
  shortCode: string;
  canDelete: boolean;
  onSave: (name: string, shortCode: string) => void;
  onDelete: () => void;
}

const ProjectEditorRow: React.FC<ProjectEditorRowProps> = ({
  name,
  shortCode,
  canDelete,
  onSave,
  onDelete,
}) => {
  const [nameVal, setNameVal] = useState(name);
  const [codeVal, setCodeVal] = useState(shortCode);
  const dirty = nameVal.trim() !== name || codeVal.trim().toUpperCase() !== shortCode;

  React.useEffect(() => {
    setNameVal(name);
    setCodeVal(shortCode);
  }, [name, shortCode]);

  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={codeVal}
        maxLength={6}
        onChange={(e) => setCodeVal(e.target.value)}
        aria-label="Project short code"
        className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold uppercase text-slate-900 focus:border-[#36784a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      />
      <input
        type="text"
        value={nameVal}
        onChange={(e) => setNameVal(e.target.value)}
        aria-label="Project name"
        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-[#36784a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      />
      {dirty && (
        <button
          type="button"
          onClick={() => onSave(nameVal, codeVal)}
          aria-label="Save project"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#36784a] text-white hover:bg-[#2c633d]"
        >
          <Check className="h-4 w-4" />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete project ${name}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-rose-400 hover:text-rose-500 dark:border-[#334155] dark:text-slate-500"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};

interface TradeEditorRowProps {
  id: string;
  name: string;
  color: string;
  canDelete: boolean;
  onSave: (name: string, color: string) => void;
  onDelete: () => void;
}

const TradeEditorRow: React.FC<TradeEditorRowProps> = ({
  name,
  color,
  canDelete,
  onSave,
  onDelete,
}) => {
  const [nameVal, setNameVal] = useState(name);
  const [colorVal, setColorVal] = useState(color);
  const dirty = nameVal.trim() !== name || colorVal !== color;

  React.useEffect(() => {
    setNameVal(name);
    setColorVal(color);
  }, [name, color]);

  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={colorVal}
        onChange={(e) => {
          setColorVal(e.target.value);
          onSave(nameVal || name, e.target.value);
        }}
        aria-label={`Color for ${name}`}
        className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-[#334155]"
      />
      <input
        type="text"
        value={nameVal}
        onChange={(e) => setNameVal(e.target.value)}
        aria-label="Trade name"
        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-[#36784a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      />
      <span
        style={{ backgroundColor: colorVal }}
        className="hidden shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold text-white sm:inline-block"
      >
        Bubble
      </span>
      {dirty && (
        <button
          type="button"
          onClick={() => onSave(nameVal, colorVal)}
          aria-label="Save trade"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#36784a] text-white hover:bg-[#2c633d]"
        >
          <Check className="h-4 w-4" />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete trade ${name}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-rose-400 hover:text-rose-500 dark:border-[#334155] dark:text-slate-500"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
