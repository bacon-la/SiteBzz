import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  History,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Share2,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { formatDurationLabel, formatShortDate, getTodayString } from '../utils/dates';
import {
  DriveBackupFileMeta,
  GDRIVE_BACKUP_FILENAME,
  disconnectDrive,
  downloadDriveBackupContent,
  findDriveBackupFile,
  formatBackupDateTime,
  formatRelativeBackupTime,
  getLastBackupAt,
  getStoredDriveClientId,
  isDriveConnected,
  requestDriveAccessToken,
  setLastBackupAt,
  setStoredDriveClientId,
  shareOrDownloadBackupFile,
  triggerJsonDownload,
  uploadDriveBackup,
} from '../utils/googleDriveBackup';
import { TradeSubManagementPanel } from './TradeSubPicker';

interface SettingsModalProps {
  isOpen: boolean;
  initialSection?: 'general' | 'setup' | 'archive';
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialSection = 'general',
  onClose,
}) => {
  const {
    projects,
    trades,
    scheduleItems,
    scopeItems,
    tasks,
    documents,
    theme,
    hasLegacyBackup,
    getLegacyBackupRaw,
    hasPreV8Backup,
    getPreV8BackupRaw,
    showToast,
    setTheme,
    addProject,
    updateProject,
    deleteProject,
    reopenScopeItem,
    deleteScopeItem,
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
  const [selectedManageTradeId, setSelectedManageTradeId] = useState<string>(
    trades[0]?.id ?? ''
  );

  const [newProjName, setNewProjName] = useState('');
  const [newProjCode, setNewProjCode] = useState('');

  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Backup & Google Drive Sync state
  const [lastBackupAt, setLastBackupAtState] = useState<string | null>(() => getLastBackupAt());
  const [sharingBackup, setSharingBackup] = useState(false);
  const [driveSyncExpanded, setDriveSyncExpanded] = useState(false);
  const [driveClientId, setDriveClientId] = useState<string>(() => getStoredDriveClientId());
  const [driveConnected, setDriveConnected] = useState<boolean>(() =>
    isDriveConnected(getStoredDriveClientId())
  );
  const [driveBusy, setDriveBusy] = useState<'connect' | 'backup' | 'restore-check' | 'restore-apply' | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [pendingDriveRestore, setPendingDriveRestore] = useState<{
    meta: DriveBackupFileMeta;
    accessToken: string;
  } | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
      setConfirmClear(false);
      setImportFeedback(null);
      setSetupError(null);
      setDriveError(null);
      setPendingDriveRestore(null);
      setLastBackupAtState(getLastBackupAt());
      const storedId = getStoredDriveClientId();
      setDriveClientId(storedId);
      setDriveConnected(isDriveConnected(storedId));
      if (!trades.some((t) => t.id === selectedManageTradeId) && trades[0]) {
        setSelectedManageTradeId(trades[0].id);
      }
    }
  }, [isOpen, initialSection, trades, selectedManageTradeId]);

  const doneScopeItems = useMemo(
    () =>
      scopeItems
        .filter((s) => s.status === 'done')
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [scopeItems]
  );

  const doneTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 'done')
        .sort((a, b) => b.status_updated_at.localeCompare(a.status_updated_at)),
    [tasks]
  );

  const totalDoneCount = doneScopeItems.length + doneTasks.length;

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t])), [trades]);
  const groupMap = useMemo(
    () => new Map(scheduleItems.map((g) => [g.id, g])),
    [scheduleItems]
  );
  const scopeMap = useMemo(
    () => new Map(scopeItems.map((s) => [s.id, s])),
    [scopeItems]
  );

  if (!isOpen) return null;

  const recordBackupNow = () => {
    const iso = setLastBackupAt();
    setLastBackupAtState(iso);
  };

  const handleShareToDrive = async () => {
    setSharingBackup(true);
    setImportFeedback(null);
    try {
      const payload = exportJson();
      const filename = `sitebzz-backup-${getTodayString()}.json`;
      const outcome = await shareOrDownloadBackupFile(JSON.stringify(payload, null, 2), filename);
      if (outcome === 'shared') {
        recordBackupNow();
        showToast(`Shared ${filename}`);
      } else if (outcome === 'downloaded') {
        recordBackupNow();
        showToast(`Saved ${filename}`);
      }
    } finally {
      setSharingBackup(false);
    }
  };

  const handleExport = () => {
    const payload = exportJson();
    const filename = `sitebzz-backup-${getTodayString()}.json`;
    triggerJsonDownload(JSON.stringify(payload, null, 2), filename);
    recordBackupNow();
    showToast(`Exported ${filename}`);
  };

  const handleDownloadPreV8Backup = () => {
    const raw = getPreV8BackupRaw();
    if (!raw) return;
    triggerJsonDownload(raw, `sitebzz-pre-v8-backup-${getTodayString()}.json`);
  };

  const handleDownloadLegacyBackup = () => {
    const raw = getLegacyBackupRaw();
    if (!raw) return;
    triggerJsonDownload(raw, `sitebzz-legacy-items-backup-${getTodayString()}.json`);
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

  const handleDriveClientIdChange = (val: string) => {
    setDriveClientId(val);
    setStoredDriveClientId(val);
    setDriveConnected(isDriveConnected(val));
    setDriveError(null);
    setPendingDriveRestore(null);
  };

  const handleDriveConnect = async () => {
    setDriveError(null);
    setPendingDriveRestore(null);
    if (!driveClientId.trim()) {
      setDriveError('Enter your Google OAuth Client ID before connecting.');
      return;
    }
    setDriveBusy('connect');
    try {
      await requestDriveAccessToken(driveClientId, true);
      setDriveConnected(true);
      showToast('Connected to Google Drive');
    } catch (err: unknown) {
      setDriveConnected(isDriveConnected(driveClientId));
      setDriveError(err instanceof Error ? err.message : 'Could not connect to Google Drive.');
    } finally {
      setDriveBusy(null);
    }
  };

  const handleDriveDisconnect = () => {
    disconnectDrive();
    setDriveConnected(false);
    setPendingDriveRestore(null);
    setDriveError(null);
    showToast('Disconnected from Google Drive');
  };

  const handleDriveBackup = async () => {
    setDriveError(null);
    setPendingDriveRestore(null);
    if (!driveClientId.trim()) {
      setDriveError('Enter your Google OAuth Client ID first.');
      return;
    }
    setDriveBusy('backup');
    try {
      const payload = exportJson();
      await uploadDriveBackup(driveClientId, JSON.stringify(payload, null, 2));
      setDriveConnected(true);
      recordBackupNow();
      showToast(`Backed up ${GDRIVE_BACKUP_FILENAME} to Drive`);
    } catch (err: unknown) {
      setDriveConnected(isDriveConnected(driveClientId));
      setDriveError(err instanceof Error ? err.message : 'Google Drive backup failed.');
    } finally {
      setDriveBusy(null);
    }
  };

  const handleDriveRestoreCheck = async () => {
    setDriveError(null);
    setPendingDriveRestore(null);
    if (!driveClientId.trim()) {
      setDriveError('Enter your Google OAuth Client ID first.');
      return;
    }
    setDriveBusy('restore-check');
    try {
      const accessToken = await requestDriveAccessToken(driveClientId);
      setDriveConnected(true);
      const found = await findDriveBackupFile(accessToken);
      if (!found) {
        setDriveError(
          `No ${GDRIVE_BACKUP_FILENAME} found in Google Drive for this OAuth Client ID.`
        );
        return;
      }
      setPendingDriveRestore({ meta: found, accessToken });
    } catch (err: unknown) {
      setDriveConnected(isDriveConnected(driveClientId));
      setDriveError(err instanceof Error ? err.message : 'Could not search Google Drive.');
    } finally {
      setDriveBusy(null);
    }
  };

  const handleDriveRestoreConfirm = async () => {
    if (!pendingDriveRestore) return;
    setDriveError(null);
    setDriveBusy('restore-apply');
    try {
      const rawText = await downloadDriveBackupContent(
        pendingDriveRestore.accessToken,
        pendingDriveRestore.meta.id
      );
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('The Google Drive backup file is not valid JSON.');
      }
      const res = importJson(parsed);
      if (!res.ok) {
        throw new Error(res.error ?? 'Backup file format is not compatible.');
      }
      setPendingDriveRestore(null);
      setImportFeedback({
        ok: true,
        msg: `Restored ${pendingDriveRestore.meta.name} from Google Drive.`,
      });
      showToast(`Restored ${pendingDriveRestore.meta.name} from Drive`);
    } catch (err: unknown) {
      setDriveError(err instanceof Error ? err.message : 'Could not restore Google Drive backup.');
    } finally {
      setDriveBusy(null);
    }
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim() || !newProjCode.trim()) return;
    addProject(newProjName, newProjCode);
    setNewProjName('');
    setNewProjCode('');
    setSetupError(null);
  };

  const isEmptyWorkspace =
    scheduleItems.length === 0 &&
    scopeItems.length === 0 &&
    tasks.length === 0 &&
    documents.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/70 backdrop-blur-xs sm:items-stretch"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-xl border-t border-[#d1dad5] bg-white shadow-2xl sm:h-full sm:max-w-lg sm:rounded-none sm:border-l sm:border-t-0 dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#d1dad5] px-4 py-3 dark:border-[#334155]">
          <h2 id="settings-title" className="text-[17px] font-bold text-[#111a16] dark:text-[#f8fafc]">
            Settings & Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-[#d1dad5] px-4 py-2 dark:border-[#334155]">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#f2f5f3] p-0.5 dark:bg-[#0f172a]">
            <button
              type="button"
              onClick={() => setSection('general')}
              className={`min-h-[34px] rounded-md px-2 text-[13px] font-bold transition-colors ${
                section === 'general'
                  ? 'bg-[#80ad95] text-[#0c1d14]'
                  : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
              }`}
            >
              General
            </button>
            <button
              type="button"
              onClick={() => setSection('setup')}
              className={`min-h-[34px] rounded-md px-2 text-[13px] font-bold transition-colors ${
                section === 'setup'
                  ? 'bg-[#80ad95] text-[#0c1d14]'
                  : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
              }`}
            >
              Projects & Trades
            </button>
            <button
              type="button"
              onClick={() => setSection('archive')}
              className={`min-h-[34px] rounded-md px-2 text-[13px] font-bold transition-colors ${
                section === 'archive'
                  ? 'bg-[#80ad95] text-[#0c1d14]'
                  : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
              }`}
            >
              Archive ({totalDoneCount})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {section === 'general' && (
            <div className="space-y-5">
              {/* Theme Switcher */}
              <section>
                <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  Appearance
                </h3>
                <p className="mt-0.5 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                  Light mode is default for outdoor sun readability; switch to Dark mode for early mornings.
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[14px] font-bold transition-colors ${
                      theme === 'light'
                        ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                        : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:bg-[#e8eeea] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                    <span>Light Mode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[14px] font-bold transition-colors ${
                      theme === 'dark'
                        ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                        : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:bg-[#e8eeea] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Moon className="h-4 w-4" />
                    <span>Dark Mode</span>
                  </button>
                </div>
              </section>

              {/* Install App (PWA) */}
              {!isInstalled && (isInstallable || isIOS) && (
                <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                        Install for Offline Jobsite Use
                      </h3>
                      <p className="mt-0.5 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                        Add SiteBzz to your home screen for full-screen standalone access offline.
                      </p>
                    </div>
                    {isInstallable ? (
                      <button
                        type="button"
                        onClick={() => {
                          void install();
                        }}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#80ad95] px-3.5 py-2 text-[13px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>Install App</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowIOSGuide((prev) => !prev)}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#80ad95] px-3.5 py-2 text-[13px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>Install on iOS</span>
                      </button>
                    )}
                  </div>
                  {showIOSGuide && isIOS && (
                    <div className="mt-2.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-3 text-[13px] leading-relaxed text-[#42524a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]">
                      1. Tap the <strong className="text-[#111a16] dark:text-white">Share</strong>{' '}
                      icon in Safari&apos;s toolbar.
                      <br />
                      2. Scroll down and tap{' '}
                      <strong className="text-[#111a16] dark:text-white">
                        Add to Home Screen
                      </strong>
                      .
                    </div>
                  )}
                </section>
              )}

              {/* Backup & Data (Google Drive + JSON) */}
              <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                    Backup &amp; Data
                  </h3>
                  <span
                    className="font-mono-tabular text-[12px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
                    title={lastBackupAt ? formatBackupDateTime(lastBackupAt) : 'No backup recorded yet'}
                  >
                    Last Backup:{' '}
                    <strong className="text-[#111a16] dark:text-[#f8fafc]">
                      {formatRelativeBackupTime(lastBackupAt)}
                    </strong>
                  </span>
                </div>
                <p className="mt-0.5 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                  Back up projects, trades, subcontractors, schedule groups, scope items, mini-tasks, sort prefs, and document links.
                </p>

                {/* Option A: Zero-Setup Save / Share to Drive */}
                <button
                  type="button"
                  disabled={sharingBackup}
                  onClick={() => {
                    void handleShareToDrive();
                  }}
                  className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#80ad95] px-3.5 py-2 text-[14px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] disabled:opacity-60"
                >
                  {sharingBackup ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Share2 className="h-4 w-4 stroke-[2.25]" />
                  )}
                  <span>Save / Share to Drive</span>
                </button>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 py-2 text-[13px] font-semibold text-[#111a16] transition-colors hover:bg-[#e8eeea] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 py-2 text-[13px] font-semibold text-[#111a16] transition-colors hover:bg-[#e8eeea] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:bg-slate-800"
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

                {/* Option B: Collapsible Direct Google Drive Sync (Optional) */}
                <div className="mt-3 overflow-hidden rounded-lg border border-[#d1dad5] bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#0f172a]">
                  <button
                    type="button"
                    onClick={() => setDriveSyncExpanded((prev) => !prev)}
                    className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] font-bold text-[#111a16] transition-colors hover:bg-[#e8eeea] dark:text-[#f8fafc] dark:hover:bg-slate-800/70"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {driveSyncExpanded ? (
                        <ChevronDown className="h-4 w-4 text-[#42524a] dark:text-[#94a3b8]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[#42524a] dark:text-[#94a3b8]" />
                      )}
                      <Cloud className="h-4 w-4 text-[#2e6c4a] dark:text-[#80ad95]" />
                      <span>Direct Google Drive Sync (Optional)</span>
                    </span>
                    {driveConnected && (
                      <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[11px] font-bold text-[#0c1d14]">
                        Connected
                      </span>
                    )}
                  </button>

                  {driveSyncExpanded && (
                    <div className="space-y-2.5 border-t border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
                      <div>
                        <label
                          htmlFor="gdrive-client-id"
                          className="block text-[12px] font-bold text-[#42524a] dark:text-[#94a3b8]"
                        >
                          Google OAuth Client ID
                        </label>
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            id="gdrive-client-id"
                            type="text"
                            value={driveClientId}
                            onChange={(e) => handleDriveClientIdChange(e.target.value)}
                            placeholder="1234567890-abc...apps.googleusercontent.com"
                            autoComplete="off"
                            spellCheck={false}
                            className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[13px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                          />
                          {driveConnected ? (
                            <button
                              type="button"
                              onClick={handleDriveDisconnect}
                              className="min-h-[38px] shrink-0 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[12px] font-bold text-[#42524a] hover:border-red-400 hover:text-[#dc2626] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]"
                            >
                              Sign Out
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={driveBusy !== null || !driveClientId.trim()}
                              onClick={() => {
                                void handleDriveConnect();
                              }}
                              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-[#80ad95] bg-[#80ad95]/15 px-2.5 text-[12px] font-bold text-[#2e6c4a] hover:bg-[#80ad95] hover:text-[#0c1d14] disabled:opacity-45 dark:text-[#80ad95]"
                            >
                              {driveBusy === 'connect' && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              <span>Connect</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={driveBusy !== null}
                          onClick={() => {
                            void handleDriveBackup();
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#80ad95] px-3 py-2 text-[13px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] disabled:opacity-50"
                        >
                          {driveBusy === 'backup' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CloudUpload className="h-4 w-4" />
                          )}
                          <span>Back Up to Google Drive</span>
                        </button>

                        <button
                          type="button"
                          disabled={driveBusy !== null}
                          onClick={() => {
                            void handleDriveRestoreCheck();
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 py-2 text-[13px] font-semibold text-[#111a16] transition-colors hover:border-[#80ad95] hover:bg-[#e8eeea] disabled:opacity-50 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:hover:bg-slate-800"
                        >
                          {driveBusy === 'restore-check' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CloudDownload className="h-4 w-4" />
                          )}
                          <span>Restore from Google Drive</span>
                        </button>
                      </div>

                      {pendingDriveRestore && (
                        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[13px]">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309] dark:text-amber-300" />
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-[#111a16] dark:text-[#f8fafc]">
                                Replace local data with Drive backup?
                              </p>
                              <p className="mt-0.5 text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                                File: <strong className="text-[#111a16] dark:text-white">{pendingDriveRestore.meta.name}</strong>
                                <br />
                                Modified:{' '}
                                <strong className="font-mono-tabular text-[#111a16] dark:text-white">
                                  {formatBackupDateTime(pendingDriveRestore.meta.modifiedTime)}
                                </strong>
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={driveBusy === 'restore-apply'}
                                  onClick={() => {
                                    void handleDriveRestoreConfirm();
                                  }}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#80ad95] px-3 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-50"
                                >
                                  {driveBusy === 'restore-apply' && (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  )}
                                  <span>Restore Now</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={driveBusy === 'restore-apply'}
                                  onClick={() => setPendingDriveRestore(null)}
                                  className="min-h-[34px] rounded-md border border-[#d1dad5] bg-white px-2.5 text-[12px] font-semibold text-[#42524a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {driveError && (
                        <p className="rounded-lg bg-red-500/15 px-2.5 py-2 text-[12px] font-semibold text-[#b91c1c] dark:text-red-300">
                          {driveError}
                        </p>
                      )}

                      <p className="text-[12px] leading-snug text-[#42524a] dark:text-[#94a3b8]">
                        Uses scoped <code className="font-mono-tabular">drive.file</code> access to sync{' '}
                        <code className="font-mono-tabular">{GDRIVE_BACKUP_FILENAME}</code> created by this same OAuth Client ID. For Share Sheet backups, use <strong>Import JSON</strong>.
                      </p>
                    </div>
                  )}
                </div>

                {hasPreV8Backup && (
                  <button
                    type="button"
                    onClick={handleDownloadPreV8Backup}
                    className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[13px] font-semibold text-[#92400e] transition-colors hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <History className="h-4 w-4" />
                    <span>Download Pre-v8 Backup</span>
                  </button>
                )}

                {hasLegacyBackup && (
                  <button
                    type="button"
                    onClick={handleDownloadLegacyBackup}
                    className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[13px] font-semibold text-[#92400e] transition-colors hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <History className="h-4 w-4" />
                    <span>Download Legacy Backup (v1)</span>
                  </button>
                )}

                {importFeedback && (
                  <p
                    className={`mt-2 rounded-lg px-3 py-2 text-[13px] font-semibold ${
                      importFeedback.ok
                        ? 'bg-[#80ad95]/20 text-[#2e6c4a] dark:text-[#80ad95]'
                        : 'bg-red-500/15 text-[#dc2626] dark:text-red-300'
                    }`}
                  >
                    {importFeedback.msg}
                  </p>
                )}
              </section>

              {/* Done Archive Quick Jump */}
              <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                      Done Archive
                    </h3>
                    <p className="mt-0.5 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                      Inspect or reopen completed scope items and mini-tasks.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('archive')}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 py-1.5 text-[13px] font-semibold text-[#111a16] hover:bg-[#e8eeea] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-100"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span className="tabular-nums">View ({totalDoneCount})</span>
                  </button>
                </div>
              </section>

              {/* Sample Data Reset */}
              <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
                <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  Sample Data
                </h3>
                <p className="mt-0.5 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                  Start fresh with an empty slate while keeping your projects, trades, and subcontractors.
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {confirmClear ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          clearSampleData();
                          setConfirmClear(false);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#dc2626] px-3.5 py-2 text-[13px] font-bold text-white hover:bg-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Yes, Clear All Data</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[40px] rounded-lg border border-[#d1dad5] px-3 py-2 text-[13px] font-semibold text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-[13px] font-bold text-[#b91c1c] hover:bg-red-100 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear Sample Data</span>
                    </button>
                  )}

                  {isEmptyWorkspace && (
                    <button
                      type="button"
                      onClick={reloadSampleData}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3.5 py-2 text-[13px] font-semibold text-[#111a16] hover:bg-[#e8eeea] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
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
            <div className="space-y-5">
              {setupError && (
                <div className="rounded-lg bg-red-500/15 px-3 py-2 text-[13px] font-semibold text-[#b91c1c] dark:text-red-300">
                  {setupError}
                </div>
              )}

              <section>
                <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  Active Projects
                </h3>
                <div className="mt-2 space-y-2">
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

                <form onSubmit={handleAddProject} className="mt-2.5 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newProjCode}
                    onChange={(e) => setNewProjCode(e.target.value)}
                    placeholder="Code (P3)"
                    maxLength={6}
                    className="font-mono-tabular min-h-[40px] w-24 rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[13px] font-bold uppercase text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <input
                    type="text"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="New project name..."
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#80ad95] px-3 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                    <span>Add</span>
                  </button>
                </form>
              </section>

              <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
                <TradeSubManagementPanel
                  mode="manage"
                  selectedTradeId={selectedManageTradeId}
                  onSelectTrade={setSelectedManageTradeId}
                />
              </section>
            </div>
          )}

          {section === 'archive' && (
            <div className="space-y-4">
              {totalDoneCount === 0 ? (
                <div className="rounded-lg border border-dashed border-[#d1dad5] px-4 py-10 text-center dark:border-[#334155]">
                  <p className="text-[15px] font-semibold text-[#111a16] dark:text-slate-200">
                    Done Archive is empty
                  </p>
                  <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                    Completed scope items and mini-tasks appear here and can be reopened anytime.
                  </p>
                </div>
              ) : (
                <>
                  {doneScopeItems.length > 0 && (
                    <section className="space-y-1.5">
                      <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                        Completed Scope Items ({doneScopeItems.length})
                      </h3>
                      <div className="divide-y divide-[#d1dad5] overflow-hidden rounded-lg border border-[#d1dad5] bg-[#f2f5f3] dark:divide-[#334155] dark:border-[#334155] dark:bg-[#0f172a]">
                        {doneScopeItems.map((scope) => {
                          const proj = projectMap.get(scope.project_id);
                          const trade = tradeMap.get(scope.trade_id);
                          const parentGroup = scope.schedule_item_id
                            ? groupMap.get(scope.schedule_item_id)
                            : null;
                          return (
                            <div key={scope.id} className="px-2.5 py-2">
                              <p className="text-[15px] font-semibold text-[#42524a] line-through dark:text-slate-300">
                                {parentGroup ? `${parentGroup.title} › ` : ''}
                                {scope.title}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: trade?.color ?? '#475569' }}
                                  />
                                  <span>{trade?.name ?? 'Trade'}</span>
                                  <span className="font-mono-tabular rounded bg-white px-1.5 py-0.5 font-bold text-[#111a16] dark:bg-[#1e293b] dark:text-slate-200">
                                    {proj?.short_code ?? '—'}
                                  </span>
                                  <span className="font-mono-tabular">
                                    {formatDurationLabel(scope.duration_days)}
                                  </span>
                                  {scope.start_date && (
                                    <span className="font-mono-tabular">
                                      · {formatShortDate(scope.start_date)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => reopenScopeItem(scope.id)}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[#80ad95] px-2.5 py-1 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>Reopen</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteScopeItem(scope.id)}
                                    aria-label={`Delete ${scope.title}`}
                                    className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d1dad5] bg-white text-[#42524a] hover:border-red-400 hover:text-[#dc2626] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {doneTasks.length > 0 && (
                    <section className="space-y-1.5">
                      <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                        Completed Tasks ({doneTasks.length})
                      </h3>
                      <div className="divide-y divide-[#d1dad5] overflow-hidden rounded-lg border border-[#d1dad5] bg-[#f2f5f3] dark:divide-[#334155] dark:border-[#334155] dark:bg-[#0f172a]">
                        {doneTasks.map((task) => {
                          const proj = projectMap.get(task.project_id);
                          const parentScope = task.scope_item_id
                            ? scopeMap.get(task.scope_item_id)
                            : null;
                          return (
                            <div key={task.id} className="px-2.5 py-2">
                              <p className="text-[15px] font-semibold text-[#42524a] line-through dark:text-slate-300">
                                {task.title}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                                  <span className="font-mono-tabular rounded bg-white px-1.5 py-0.5 font-bold text-[#111a16] dark:bg-[#1e293b] dark:text-slate-200">
                                    {proj?.short_code ?? '—'}
                                  </span>
                                  {parentScope && (
                                    <span className="truncate font-medium">
                                      · {parentScope.title}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => reopenTask(task.id)}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[#80ad95] px-2.5 py-1 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>Reopen</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteTask(task.id)}
                                    aria-label={`Delete ${task.title}`}
                                    className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d1dad5] bg-white text-[#42524a] hover:border-red-400 hover:text-[#dc2626] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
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
    <div className="flex items-center gap-1.5">
      <input
        type="text"
        value={codeVal}
        maxLength={6}
        onChange={(e) => setCodeVal(e.target.value)}
        aria-label="Project short code"
        className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[13px] font-bold uppercase text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      />
      <input
        type="text"
        value={nameVal}
        onChange={(e) => setNameVal(e.target.value)}
        aria-label="Project name"
        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[14px] font-medium text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      />
      {dirty && (
        <button
          type="button"
          onClick={() => onSave(nameVal, codeVal)}
          aria-label="Save project"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#80ad95] text-[#0c1d14] hover:bg-[#6d9b83]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete project ${name}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#d1dad5] text-[#42524a] hover:border-red-400 hover:text-[#dc2626] dark:border-[#334155] dark:text-slate-500"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
