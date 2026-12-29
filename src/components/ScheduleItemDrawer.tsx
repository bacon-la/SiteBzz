import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Star,
  Trash2,
  Unlink,
  UserCheck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  DOC_TYPES,
  DURATION_PRESETS,
  DocType,
  OwnerType,
  ScheduleStage,
} from '../types';
import {
  formatDurationLabel,
  formatShortDate,
  getEstimatedEndDate,
} from '../utils/dates';
import {
  evaluateScheduleDependencies,
  getScheduleTaskQueue,
} from '../utils/dependencies';
import { getDisplayHost, sanitizeExternalUrl } from '../utils/url';

interface ScheduleItemDrawerProps {
  scheduleItemId: string | null;
  onClose: () => void;
}

export const ScheduleItemDrawer: React.FC<ScheduleItemDrawerProps> = ({
  scheduleItemId,
  onClose,
}) => {
  const {
    projects,
    trades,
    scheduleItems,
    tasks,
    documents,
    updateScheduleItem,
    deleteScheduleItem,
    markScheduleItemDone,
    reopenScheduleItem,
    addTask,
    completeTask,
    reopenTask,
    deleteTask,
    toggleTaskWaiting,
    reorderChildTask,
    promoteTaskToFront,
    addDocument,
    linkDocumentToScheduleItem,
  } = useStore();

  const item = useMemo(
    () => (scheduleItemId ? scheduleItems.find((s) => s.id === scheduleItemId) ?? null : null),
    [scheduleItemId, scheduleItems]
  );

  // Editable scope fields
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [tradeId, setTradeId] = useState('');
  const [ownerType, setOwnerType] = useState<OwnerType>('sub');
  const [durationDays, setDurationDays] = useState('1');
  const [stage, setStage] = useState<ScheduleStage>('planned');
  const [startDate, setStartDate] = useState('');
  const [dependsOn, setDependsOn] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Inline Task Queue Quick-Add
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskWaiting, setNewTaskWaiting] = useState(false);
  const [showDoneTasks, setShowDoneTasks] = useState(false);

  // Inline Linked Doc Quick-Add
  const [showQuickDocForm, setShowQuickDocForm] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<DocType>('Proposal');
  const [docUrl, setDocUrl] = useState('');
  const [docError, setDocError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setTitle(item.title);
    setProjectId(item.project_id);
    setTradeId(item.trade_id);
    setOwnerType(item.owner_type);
    setDurationDays(String(item.duration_days));
    setStage(item.stage);
    setStartDate(item.start_date ?? '');
    setDependsOn(item.depends_on);
    setNote(item.note);
    setConfirmDelete(false);
    setNewTaskTitle('');
    setNewTaskWaiting(false);
    setShowQuickDocForm(false);
    setDocError(null);
  }, [item?.id]);

  if (!item) return null;

  const parsedDuration = (() => {
    const n = Number(durationDays);
    if (!Number.isFinite(n) || n <= 0) return 1;
    return Math.max(0.5, Math.round(n * 2) / 2);
  })();

  const estimatedEnd =
    stage === 'scheduled' && startDate
      ? getEstimatedEndDate(startDate, parsedDuration)
      : null;

  const isDirty =
    title.trim() !== item.title ||
    projectId !== item.project_id ||
    tradeId !== item.trade_id ||
    ownerType !== item.owner_type ||
    parsedDuration !== item.duration_days ||
    stage !== item.stage ||
    (stage === 'scheduled' ? startDate || null : null) !== item.start_date ||
    note.trim() !== item.note ||
    dependsOn.length !== item.depends_on.length ||
    dependsOn.some((id) => !item.depends_on.includes(id));

  const queue = getScheduleTaskQueue(item.id, tasks);
  const depEval = evaluateScheduleDependencies(item, scheduleItems);

  const sameProjectCandidates = scheduleItems
    .filter((candidate) => candidate.id !== item.id && candidate.project_id === projectId)
    .sort((a, b) => a.sort_order - b.sort_order);

  const attachedDocs = documents.filter((d) => d.schedule_item_id === item.id);
  const unattachedSameProjectDocs = documents.filter(
    (d) => d.project_id === projectId && d.schedule_item_id !== item.id
  );

  const handleSaveScope = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim()) return;
    updateScheduleItem(item.id, {
      title: title.trim(),
      project_id: projectId,
      trade_id: tradeId,
      owner_type: ownerType,
      duration_days: parsedDuration,
      stage: stage === 'scheduled' && startDate ? 'scheduled' : 'planned',
      start_date: stage === 'scheduled' && startDate ? startDate : null,
      depends_on: dependsOn,
      note: note.trim(),
    });
  };

  const toggleBlocker = (blockerId: string) => {
    setDependsOn((prev) =>
      prev.includes(blockerId) ? prev.filter((id) => id !== blockerId) : [...prev, blockerId]
    );
  };

  const handleAddChildTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask({
      project_id: item.project_id,
      schedule_item_id: item.id,
      trade_id: item.trade_id,
      title: newTaskTitle.trim(),
      waiting_on: newTaskWaiting,
      status: 'open',
      follow_up_date: null,
      note: '',
    });
    setNewTaskTitle('');
    setNewTaskWaiting(false);
  };

  const handleQuickAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = sanitizeExternalUrl(docUrl);
    if (!docTitle.trim()) {
      setDocError('Enter a document title.');
      return;
    }
    if (!safeUrl) {
      setDocError('Enter a valid https:// or http:// cloud link.');
      return;
    }
    const created = addDocument({
      project_id: item.project_id,
      trade_id: item.trade_id,
      schedule_item_id: item.id,
      task_id: null,
      title: docTitle.trim(),
      doc_type: docType,
      url: safeUrl,
      note: '',
    });
    if (created) {
      setDocTitle('');
      setDocUrl('');
      setDocError(null);
      setShowQuickDocForm(false);
    }
  };

  const openSiblingIds = queue.openTasks.map((t) => t.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/75 backdrop-blur-xs sm:items-stretch"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-drawer-title"
    >
      <div
        className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl sm:h-full sm:max-w-xl sm:rounded-none sm:border-l sm:border-t-0 dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-[#334155]">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
              Schedule Item
            </span>
            <h2
              id="schedule-drawer-title"
              className="truncate text-base font-bold text-slate-900 dark:text-[#f8fafc]"
            >
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule item drawer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {/* Prominent Mark Complete / Reopen Button */}
          <div>
            {item.status === 'open' ? (
              <button
                type="button"
                onClick={() => {
                  markScheduleItemDone(item.id);
                  onClose();
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#36784a] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#2c633d]"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>Mark Schedule Item Complete</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => reopenScheduleItem(item.id)}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#36784a] bg-[#36784a]/10 px-4 py-2.5 text-sm font-bold text-[#36784a] transition-colors hover:bg-[#36784a] hover:text-white dark:text-emerald-300"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reopen Schedule Item</span>
              </button>
            )}
          </div>

          {/* =============================================================== */}
          {/* TASK QUEUE SECTION (Instant Live Updates)                       */}
          {/* =============================================================== */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#334155] dark:bg-[#0f172a]/70">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#f8fafc]">
                  Prep & Action Task Queue
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#94a3b8]">
                  Step #1 surfaces automatically on Next or Waiting. Completing tasks never auto-completes this scope.
                </p>
              </div>
              <span className="font-mono-tabular shrink-0 rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-[#1e293b] dark:text-slate-300">
                {queue.openTasks.length} open
              </span>
            </div>

            {/* Inline Quick-Add Child Task */}
            <form onSubmit={handleAddChildTask} className="mt-3 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add step (e.g., Confirm rough-in inspection)..."
                  className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
                <button
                  type="submit"
                  disabled={!newTaskTitle.trim()}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-[#36784a] px-3 text-xs font-semibold text-white hover:bg-[#2c633d] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewTaskWaiting(false)}
                  className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    !newTaskWaiting
                      ? 'bg-[#36784a] text-white'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-[#1e293b] dark:text-[#94a3b8]'
                  }`}
                >
                  My Turn (Next)
                </button>
                <button
                  type="button"
                  onClick={() => setNewTaskWaiting(true)}
                  className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    newTaskWaiting
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-[#1e293b] dark:text-[#94a3b8]'
                  }`}
                >
                  Waiting On
                </button>
              </div>
            </form>

            {/* Open Ordered Child Tasks */}
            {queue.openTasks.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-3 py-3 text-center text-xs text-slate-500 dark:border-[#334155] dark:text-[#94a3b8]">
                {queue.allPrepDone
                  ? 'All prep tasks completed!'
                  : 'No open steps queued for this scope yet.'}
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {queue.openTasks.map((task, idx) => {
                  const isFirst = idx === 0;
                  return (
                    <li
                      key={task.id}
                      className={`rounded-xl border p-2.5 ${
                        isFirst
                          ? 'border-[#36784a]/50 bg-white dark:bg-[#1e293b]'
                          : 'border-slate-200 bg-white/80 dark:border-[#334155] dark:bg-[#1e293b]/70'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => completeTask(task.id)}
                          aria-label={`Mark step "${task.title}" complete`}
                          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-slate-300 bg-white text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a] hover:text-white dark:border-slate-500 dark:bg-[#0f172a]"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono-tabular rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                isFirst
                                  ? 'bg-[#36784a] text-white'
                                  : 'bg-slate-200 text-slate-600 dark:bg-[#0f172a] dark:text-slate-400'
                              }`}
                            >
                              {isFirst ? '#1 ACTIVE' : `#${idx + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleTaskWaiting(task.id, !task.waiting_on)}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                task.waiting_on
                                  ? 'bg-amber-500/20 text-amber-800 hover:bg-amber-500/30 dark:text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                              }`}
                            >
                              {task.waiting_on ? (
                                <>
                                  <Clock className="h-2.5 w-2.5" />
                                  <span>Waiting</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-2.5 w-2.5" />
                                  <span>My Turn</span>
                                </>
                              )}
                            </button>
                          </div>

                          <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-[#f8fafc]">
                            {task.title}
                          </p>
                          {task.note && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94a3b8]">
                              {task.note}
                            </p>
                          )}
                        </div>

                        {/* Reorder / Make #1 / Delete */}
                        <div className="flex shrink-0 items-center gap-0.5">
                          {!isFirst && (
                            <button
                              type="button"
                              onClick={() => promoteTaskToFront(task.id)}
                              title="Make #1 active step"
                              aria-label={`Make "${task.title}" #1 active step`}
                              className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-[#36784a] dark:hover:bg-[#0f172a] dark:hover:text-emerald-400"
                            >
                              <Star className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => reorderChildTask(task.id, 'up', openSiblingIds)}
                            aria-label="Move step up"
                            className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-25 dark:hover:bg-[#0f172a] dark:hover:text-white"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queue.openTasks.length - 1}
                            onClick={() => reorderChildTask(task.id, 'down', openSiblingIds)}
                            aria-label="Move step down"
                            className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-25 dark:hover:bg-[#0f172a] dark:hover:text-white"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTask(task.id)}
                            aria-label={`Delete step "${task.title}"`}
                            className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Done Child Tasks Collapsible */}
            {queue.doneTasks.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-[#334155]">
                <button
                  type="button"
                  onClick={() => setShowDoneTasks((prev) => !prev)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-[#94a3b8] dark:hover:text-white"
                >
                  {showDoneTasks ? 'Hide' : 'Show'} completed steps ({queue.doneTasks.length})
                </button>
                {showDoneTasks && (
                  <ul className="mt-2 space-y-1.5">
                    {queue.doneTasks.map((task) => (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/60 px-2.5 py-1.5 text-xs dark:bg-[#1e293b]/50"
                      >
                        <span className="truncate text-slate-500 line-through dark:text-slate-400">
                          {task.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => reopenTask(task.id)}
                          className="shrink-0 text-[11px] font-semibold text-[#36784a] hover:underline dark:text-emerald-400"
                        >
                          Reopen
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          {/* =============================================================== */}
          {/* EDITABLE SCOPE FIELDS                                           */}
          {/* =============================================================== */}
          <form onSubmit={handleSaveScope} className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
              Scope & Schedule Details
            </h3>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Project
                </label>
                <select
                  value={projectId}
                  onChange={(e) => {
                    setProjectId(e.target.value);
                    setDependsOn([]);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.short_code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Trade
                </label>
                <select
                  value={tradeId}
                  onChange={(e) => setTradeId(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  {trades.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Owner + Duration */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Owner
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#334155] dark:bg-[#0f172a]">
                  <button
                    type="button"
                    onClick={() => setOwnerType('sub')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                      ownerType === 'sub'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-600 dark:text-[#94a3b8]'
                    }`}
                  >
                    Subcontractor
                  </button>
                  <button
                    type="button"
                    onClick={() => setOwnerType('me')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                      ownerType === 'me'
                        ? 'bg-[#36784a] text-white'
                        : 'text-slate-600 dark:text-[#94a3b8]'
                    }`}
                  >
                    Me (Field)
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Duration (days, 0.5 increments)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="font-mono-tabular min-h-[42px] w-20 rounded-xl border border-slate-300 bg-white px-2.5 text-center text-sm font-bold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDurationDays(String(preset))}
                        className={`font-mono-tabular rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                          Number(durationDays) === preset
                            ? 'bg-[#36784a] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#0f172a] dark:text-[#94a3b8]'
                        }`}
                      >
                        {formatDurationLabel(preset)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Stage + Start Date + Calculated Business-Day End Date */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#1e293b]">
                <button
                  type="button"
                  onClick={() => {
                    setStage('planned');
                    setStartDate('');
                  }}
                  className={`min-h-[34px] rounded-md text-xs font-semibold transition-colors ${
                    stage === 'planned'
                      ? 'bg-[#36784a] text-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  Planned (Undated)
                </button>
                <button
                  type="button"
                  onClick={() => setStage('scheduled')}
                  className={`min-h-[34px] rounded-md text-xs font-semibold transition-colors ${
                    stage === 'scheduled'
                      ? 'bg-[#36784a] text-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  Scheduled (Dated)
                </button>
              </div>

              {stage === 'scheduled' && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="font-mono-tabular min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                    />
                  </div>
                  {estimatedEnd && (
                    <span className="font-mono-tabular text-xs font-semibold text-[#36784a] dark:text-emerald-400">
                      Est. end (Mon–Fri): {formatShortDate(estimatedEnd)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Blocked By (Same-Project Schedule Items) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Blocked By (Predecessor Schedule Items)
                </label>
                {depEval.hasConflict && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Date overlap detected
                  </span>
                )}
              </div>
              {sameProjectCandidates.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  No other schedule items in this project yet.
                </p>
              ) : (
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-[#334155] dark:bg-[#0f172a]">
                  {sameProjectCandidates.map((cand) => {
                    const checked = dependsOn.includes(cand.id);
                    return (
                      <label
                        key={cand.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white dark:hover:bg-[#1e293b]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBlocker(cand.id)}
                          className="h-4 w-4 rounded accent-[#36784a]"
                        />
                        <span
                          className={`min-w-0 flex-1 truncate font-medium ${
                            cand.status === 'done'
                              ? 'text-slate-400 line-through'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {cand.title}
                        </span>
                        <span className="font-mono-tabular shrink-0 text-[10px] text-slate-400">
                          {cand.status === 'done'
                            ? 'Done'
                            : cand.start_date
                            ? formatShortDate(cand.start_date)
                            : 'Planned'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scope Note */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Scope Note
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Field details, crew requirements, inspection notes..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            {isDirty && (
              <button
                type="submit"
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#36784a] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#2c633d]"
              >
                <Save className="h-4 w-4" />
                <span>Save Scope Changes</span>
              </button>
            )}
          </form>

          {/* =============================================================== */}
          {/* LINKED DOCS SECTION                                             */}
          {/* =============================================================== */}
          <section className="border-t border-slate-200 pt-5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
                <FileText className="h-3.5 w-3.5" />
                <span>Linked Docs ({attachedDocs.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowQuickDocForm((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#36784a] hover:underline dark:text-emerald-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add URL</span>
              </button>
            </div>

            {showQuickDocForm && (
              <form
                onSubmit={handleQuickAddDoc}
                className="mt-2.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Document title..."
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] sm:col-span-2 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                  />
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocType)}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                  >
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="url"
                  value={docUrl}
                  onChange={(e) => setDocUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
                {docError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {docError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickDocForm(false)}
                    className="min-h-[34px] rounded-lg px-2.5 text-xs font-semibold text-slate-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[34px] rounded-lg bg-[#36784a] px-3 text-xs font-semibold text-white hover:bg-[#2c633d]"
                  >
                    Save & Link
                  </button>
                </div>
              </form>
            )}

            {attachedDocs.length > 0 && (
              <ul className="mt-2.5 space-y-2">
                {attachedDocs.map((doc) => {
                  const safeUrl = sanitizeExternalUrl(doc.url);
                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#334155] dark:bg-[#0f172a]"
                    >
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-slate-800 hover:text-[#36784a] dark:text-slate-100 dark:hover:text-emerald-400"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#36784a] dark:text-emerald-400" />
                          <span className="truncate">{doc.title}</span>
                          <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-[#1e293b] dark:text-slate-300">
                            {doc.doc_type}
                          </span>
                          <span className="hidden shrink-0 text-[10px] text-slate-400 sm:inline">
                            {getDisplayHost(safeUrl)}
                          </span>
                        </a>
                      ) : (
                        <span className="truncate text-xs text-slate-400">{doc.title}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => linkDocumentToScheduleItem(doc.id, null)}
                        title="Unlink document"
                        aria-label={`Unlink ${doc.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 hover:text-rose-500"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {unattachedSameProjectDocs.length > 0 && (
              <div className="mt-2.5 flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <select
                  aria-label="Attach existing project document"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      linkDocumentToScheduleItem(e.target.value, item.id);
                      e.target.value = '';
                    }
                  }}
                  className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 focus:border-[#36784a] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
                >
                  <option value="">Attach an existing project doc...</option>
                  {unattachedSameProjectDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.doc_type}] {d.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* Delete Schedule Item */}
          <div className="border-t border-slate-200 pt-4 dark:border-[#334155]">
            {confirmDelete ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3">
                <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                  Delete scope? Child tasks will remain standalone.
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[34px] rounded-lg px-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteScheduleItem(item.id);
                      onClose();
                    }}
                    className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Schedule Item</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
