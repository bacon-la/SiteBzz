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
  MapPin,
  Phone,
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
  LocationTag,
  OwnerType,
  ScheduleStage,
  TaskPriority,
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
import {
  DueDateLabel,
  LocationChip,
  PriorityBadge,
  nextLocationTag,
} from './TaskRowBadges';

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
    setTaskLocationTag,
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
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskLocation, setNewTaskLocation] = useState<LocationTag>(null);
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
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
    setNewTaskPriority('medium');
    setNewTaskLocation(null);
    setNewTaskDueDate('');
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
      priority: newTaskPriority,
      due_date: newTaskDueDate || null,
      location_tag: newTaskLocation,
      note: '',
    });
    setNewTaskTitle('');
    setNewTaskWaiting(false);
    setNewTaskPriority('medium');
    setNewTaskLocation(null);
    setNewTaskDueDate('');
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
      className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/70 backdrop-blur-xs sm:items-stretch"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-drawer-title"
    >
      <div
        className="flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-xl border-t border-[#d1dad5] bg-white shadow-2xl sm:h-full sm:max-w-xl sm:rounded-none sm:border-l sm:border-t-0 dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#d1dad5] px-4 py-2.5 dark:border-[#334155]">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
              Schedule Item
            </span>
            <h2
              id="schedule-drawer-title"
              className="truncate text-[17px] font-bold leading-tight text-[#111a16] dark:text-[#f8fafc]"
            >
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule item drawer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-3.5">
          {/* Prominent Mark Complete / Reopen Button */}
          <div>
            {item.status === 'open' ? (
              <button
                type="button"
                onClick={() => {
                  markScheduleItemDone(item.id);
                  onClose();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#80ad95] px-4 py-2 text-[15px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>Mark Schedule Item Complete</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => reopenScheduleItem(item.id)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#80ad95] bg-[#80ad95]/15 px-4 py-2 text-[15px] font-bold text-[#2e6c4a] transition-colors hover:bg-[#80ad95] hover:text-[#0c1d14] dark:text-[#80ad95]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reopen Schedule Item</span>
              </button>
            )}
          </div>

          {/* =============================================================== */}
          {/* TASK QUEUE SECTION (Ordered strictly by sort_order)             */}
          {/* =============================================================== */}
          <section className="rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-3 dark:border-[#334155] dark:bg-[#0f172a]/70">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  Prep & Action Task Queue
                </h3>
                <p className="text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                  Step #1 surfaces on Next or Waiting. Completing tasks never auto-completes this scope.
                </p>
              </div>
              <span className="font-mono-tabular shrink-0 rounded bg-white px-2 py-0.5 text-[12px] font-bold text-[#111a16] dark:bg-[#1e293b] dark:text-slate-200">
                {queue.openTasks.length} open
              </span>
            </div>

            {/* Inline Quick-Add Child Task */}
            <form onSubmit={handleAddChildTask} className="mt-2.5 space-y-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add step (e.g., Confirm rough-in inspection)..."
                  className="min-h-[40px] min-w-0 flex-1 rounded-md border border-[#d1dad5] bg-white px-2.5 text-[15px] text-[#111a16] placeholder:text-[#42524a]/70 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
                <button
                  type="submit"
                  disabled={!newTaskTitle.trim()}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-md bg-[#80ad95] px-3 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  <span>Add</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Turn */}
                <button
                  type="button"
                  onClick={() => setNewTaskWaiting(false)}
                  className={`min-h-[28px] rounded px-2 text-[12px] font-bold transition-colors ${
                    !newTaskWaiting
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'border border-[#d1dad5] bg-white text-[#42524a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                  }`}
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => setNewTaskWaiting(true)}
                  className={`min-h-[28px] rounded px-2 text-[12px] font-bold transition-colors ${
                    newTaskWaiting
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-[#d1dad5] bg-white text-[#42524a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                  }`}
                >
                  Waiting
                </button>

                {/* Priority */}
                <div className="inline-flex overflow-hidden rounded border border-[#d1dad5] bg-white dark:border-[#334155] dark:bg-[#1e293b]">
                  {(['high', 'medium', 'low'] as TaskPriority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setNewTaskPriority(p)}
                      className={`min-h-[28px] px-2 text-[11px] font-bold uppercase transition-colors ${
                        newTaskPriority === p
                          ? p === 'high'
                            ? 'bg-[#dc2626] text-white'
                            : p === 'medium'
                            ? 'bg-[#80ad95] text-[#0c1d14]'
                            : 'bg-[#42524a] text-white'
                          : 'text-[#42524a] dark:text-[#94a3b8]'
                      }`}
                    >
                      {p === 'medium' ? 'Med' : p}
                    </button>
                  ))}
                </div>

                {/* Location */}
                <div className="inline-flex overflow-hidden rounded border border-[#d1dad5] bg-white dark:border-[#334155] dark:bg-[#1e293b]">
                  <button
                    type="button"
                    onClick={() =>
                      setNewTaskLocation((prev) => (prev === 'site' ? null : 'site'))
                    }
                    className={`inline-flex min-h-[28px] items-center gap-0.5 px-2 text-[11px] font-bold transition-colors ${
                      newTaskLocation === 'site'
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>Site</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewTaskLocation((prev) => (prev === 'office' ? null : 'office'))
                    }
                    className={`inline-flex min-h-[28px] items-center gap-0.5 border-l border-[#d1dad5] px-2 text-[11px] font-bold transition-colors dark:border-[#334155] ${
                      newTaskLocation === 'office'
                        ? 'bg-[#e0f2fe] text-[#075985]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Phone className="h-3 w-3" />
                    <span>Office</span>
                  </button>
                </div>

                {/* Optional Due Date */}
                <input
                  type="date"
                  aria-label="Step due date"
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                  className="font-mono-tabular min-h-[28px] rounded border border-[#d1dad5] bg-white px-1.5 text-[12px] font-medium text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
              </div>
            </form>

            {/* Open Ordered Child Tasks */}
            {queue.openTasks.length === 0 ? (
              <p className="mt-2.5 rounded-md border border-dashed border-[#d1dad5] bg-white/70 px-3 py-2.5 text-center text-[13px] text-[#42524a] dark:border-[#334155] dark:bg-[#1e293b]/50 dark:text-[#94a3b8]">
                {queue.allPrepDone
                  ? 'All prep tasks completed!'
                  : 'No open steps queued for this scope yet.'}
              </p>
            ) : (
              <ul className="mt-2.5 divide-y divide-[#d1dad5] overflow-hidden rounded-lg border border-[#d1dad5] bg-white dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
                {queue.openTasks.map((task, idx) => {
                  const isFirst = idx === 0;
                  return (
                    <li
                      key={task.id}
                      className={`px-2.5 py-2 ${
                        isFirst ? 'border-l-[3px] border-l-[#80ad95]' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => completeTask(task.id)}
                          aria-label={`Mark step "${task.title}" complete`}
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-[#94a3b8] bg-white text-transparent transition-colors hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-slate-500 dark:bg-[#0f172a]"
                        >
                          <Check className="h-4 w-4 stroke-[3]" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold leading-tight text-[#111a16] dark:text-[#f8fafc]">
                            {task.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono-tabular rounded px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                                isFirst
                                  ? 'bg-[#80ad95] text-[#0c1d14]'
                                  : 'bg-[#e8eeea] text-[#42524a] dark:bg-[#0f172a] dark:text-slate-400'
                              }`}
                            >
                              {isFirst ? '#1 ACTIVE' : `#${idx + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleTaskWaiting(task.id, !task.waiting_on)}
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold leading-none transition-colors ${
                                task.waiting_on
                                  ? 'bg-amber-500/20 text-[#92400e] hover:bg-amber-500/30 dark:text-amber-300'
                                  : 'bg-[#80ad95]/20 text-[#2e6c4a] hover:bg-[#80ad95]/30 dark:text-[#80ad95]'
                              }`}
                            >
                              {task.waiting_on ? (
                                <>
                                  <Clock className="h-3 w-3" />
                                  <span>Waiting</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3 w-3" />
                                  <span>My Turn</span>
                                </>
                              )}
                            </button>
                            <PriorityBadge priority={task.priority} />
                            <LocationChip
                              locationTag={task.location_tag}
                              showEmptyTrigger
                              onCycle={() =>
                                setTaskLocationTag(task.id, nextLocationTag(task.location_tag))
                              }
                            />
                            <DueDateLabel dueDate={task.due_date} />
                          </div>
                          {task.note && (
                            <p className="mt-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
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
                              className="flex h-7 w-7 items-center justify-center rounded text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#2e6c4a] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-[#80ad95]"
                            >
                              <Star className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => reorderChildTask(task.id, 'up', openSiblingIds)}
                            aria-label="Move step up"
                            className="flex h-7 w-7 items-center justify-center rounded text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#111a16] disabled:opacity-25 dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queue.openTasks.length - 1}
                            onClick={() => reorderChildTask(task.id, 'down', openSiblingIds)}
                            aria-label="Move step down"
                            className="flex h-7 w-7 items-center justify-center rounded text-[#42524a] hover:bg-[#f2f5f3] hover:text-[#111a16] disabled:opacity-25 dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTask(task.id)}
                            aria-label={`Delete step "${task.title}"`}
                            className="flex h-7 w-7 items-center justify-center rounded text-[#42524a] hover:bg-red-500/10 hover:text-[#dc2626] dark:text-[#94a3b8]"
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
              <div className="mt-2.5 border-t border-[#d1dad5] pt-2 dark:border-[#334155]">
                <button
                  type="button"
                  onClick={() => setShowDoneTasks((prev) => !prev)}
                  className="text-[13px] font-semibold text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white"
                >
                  {showDoneTasks ? 'Hide' : 'Show'} completed steps ({queue.doneTasks.length})
                </button>
                {showDoneTasks && (
                  <ul className="mt-1.5 space-y-1">
                    {queue.doneTasks.map((task) => (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-[13px] dark:bg-[#1e293b]/70"
                      >
                        <span className="truncate text-[#42524a] line-through dark:text-slate-400">
                          {task.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => reopenTask(task.id)}
                          className="shrink-0 text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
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
          <form onSubmit={handleSaveScope} className="space-y-3.5">
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
              Scope & Schedule Details
            </h3>

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="min-h-[42px] w-full rounded-lg border border-[#d1dad5] bg-white px-3 text-[15px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                  Project
                </label>
                <select
                  value={projectId}
                  onChange={(e) => {
                    setProjectId(e.target.value);
                    setDependsOn([]);
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.short_code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                  Trade
                </label>
                <select
                  value={tradeId}
                  onChange={(e) => setTradeId(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                  Owner
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  <button
                    type="button"
                    onClick={() => setOwnerType('sub')}
                    className={`min-h-[36px] rounded-md text-[13px] font-bold transition-colors ${
                      ownerType === 'sub'
                        ? 'bg-[#111a16] text-white dark:bg-slate-600'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    Subcontractor
                  </button>
                  <button
                    type="button"
                    onClick={() => setOwnerType('me')}
                    className={`min-h-[36px] rounded-md text-[13px] font-bold transition-colors ${
                      ownerType === 'me'
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    Me (Field)
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                  Duration (0.5d steps)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="font-mono-tabular min-h-[40px] w-16 rounded-lg border border-[#d1dad5] bg-white px-2 text-center text-[15px] font-bold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDurationDays(String(preset))}
                        className={`font-mono-tabular rounded px-2 py-1 text-[12px] font-bold transition-colors ${
                          Number(durationDays) === preset
                            ? 'bg-[#80ad95] text-[#0c1d14]'
                            : 'bg-[#f2f5f3] text-[#42524a] hover:bg-[#e8eeea] dark:bg-[#0f172a] dark:text-[#94a3b8]'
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
            <div className="rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-2.5 dark:border-[#334155] dark:bg-[#0f172a]">
              <div className="grid grid-cols-2 gap-1 rounded-md bg-white p-0.5 dark:bg-[#1e293b]">
                <button
                  type="button"
                  onClick={() => {
                    setStage('planned');
                    setStartDate('');
                  }}
                  className={`min-h-[34px] rounded text-[13px] font-bold transition-colors ${
                    stage === 'planned'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Planned (Undated)
                </button>
                <button
                  type="button"
                  onClick={() => setStage('scheduled')}
                  className={`min-h-[34px] rounded text-[13px] font-bold transition-colors ${
                    stage === 'scheduled'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Scheduled (Dated)
                </button>
              </div>

              {stage === 'scheduled' && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#42524a] dark:text-[#94a3b8]" />
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="font-mono-tabular min-h-[38px] rounded-md border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                    />
                  </div>
                  {estimatedEnd && (
                    <span className="font-mono-tabular text-[13px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                      Est. end (Mon–Fri): {formatShortDate(estimatedEnd)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Blocked By (Same-Project Schedule Items) */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                  Blocked By (Predecessor Scopes)
                </label>
                {depEval.hasConflict && (
                  <span className="text-[12px] font-bold text-[#b45309] dark:text-amber-400">
                    Date overlap detected
                  </span>
                )}
              </div>
              {sameProjectCandidates.length === 0 ? (
                <p className="text-[13px] text-[#42524a] dark:text-slate-500">
                  No other schedule items in this project yet.
                </p>
              ) : (
                <div className="max-h-36 space-y-0.5 overflow-y-auto rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  {sameProjectCandidates.map((cand) => {
                    const checked = dependsOn.includes(cand.id);
                    return (
                      <label
                        key={cand.id}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-[13px] hover:bg-white dark:hover:bg-[#1e293b]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBlocker(cand.id)}
                          className="h-4 w-4 rounded accent-[#80ad95]"
                        />
                        <span
                          className={`min-w-0 flex-1 truncate font-medium ${
                            cand.status === 'done'
                              ? 'text-[#42524a]/60 line-through'
                              : 'text-[#111a16] dark:text-slate-200'
                          }`}
                        >
                          {cand.title}
                        </span>
                        <span className="font-mono-tabular shrink-0 text-[11px] text-[#42524a] dark:text-[#94a3b8]">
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
              <label className="mb-1 block text-[13px] font-semibold text-[#111a16] dark:text-slate-300">
                Scope Note
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Field details, crew requirements, inspection notes..."
                className="w-full rounded-lg border border-[#d1dad5] bg-white px-3 py-2 text-[14px] leading-snug text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            {isDirty && (
              <button
                type="submit"
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#80ad95] px-4 py-2 text-[14px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
              >
                <Save className="h-4 w-4" />
                <span>Save Scope Changes</span>
              </button>
            )}
          </form>

          {/* =============================================================== */}
          {/* LINKED DOCS SECTION                                             */}
          {/* =============================================================== */}
          <section className="border-t border-[#d1dad5] pt-4 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                <FileText className="h-3.5 w-3.5" />
                <span>Linked Docs ({attachedDocs.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowQuickDocForm((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[13px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add URL</span>
              </button>
            </div>

            {showQuickDocForm && (
              <form
                onSubmit={handleQuickAddDoc}
                className="mt-2 space-y-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-2.5 dark:border-[#334155] dark:bg-[#0f172a]"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Document title..."
                    className="min-h-[38px] rounded-md border border-[#d1dad5] bg-white px-2.5 text-[14px] text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] sm:col-span-2 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                  />
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocType)}
                    className="min-h-[38px] rounded-md border border-[#d1dad5] bg-white px-2 text-[13px] font-semibold text-[#111a16] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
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
                  className="min-h-[38px] w-full rounded-md border border-[#d1dad5] bg-white px-2.5 text-[14px] text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
                {docError && (
                  <p className="text-[12px] font-semibold text-[#dc2626] dark:text-red-400">
                    {docError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickDocForm(false)}
                    className="min-h-[34px] rounded-md px-2.5 text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[34px] rounded-md bg-[#80ad95] px-3 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                  >
                    Save & Link
                  </button>
                </div>
              </form>
            )}

            {attachedDocs.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {attachedDocs.map((doc) => {
                  const safeUrl = sanitizeExternalUrl(doc.url);
                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 py-2 dark:border-[#334155] dark:bg-[#0f172a]"
                    >
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-w-0 flex-1 items-center gap-2 text-[14px] font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#2e6c4a] dark:text-[#80ad95]" />
                          <span className="truncate">{doc.title}</span>
                          <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#42524a] dark:bg-[#1e293b] dark:text-slate-300">
                            {doc.doc_type}
                          </span>
                          <span className="hidden shrink-0 text-[11px] text-[#42524a] sm:inline dark:text-[#94a3b8]">
                            {getDisplayHost(safeUrl)}
                          </span>
                        </a>
                      ) : (
                        <span className="truncate text-[14px] text-[#42524a]">{doc.title}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => linkDocumentToScheduleItem(doc.id, null)}
                        title="Unlink document"
                        aria-label={`Unlink ${doc.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#42524a] hover:text-[#dc2626]"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {unattachedSameProjectDocs.length > 0 && (
              <div className="mt-2 flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-[#42524a]" />
                <select
                  aria-label="Attach existing project document"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      linkDocumentToScheduleItem(e.target.value, item.id);
                      e.target.value = '';
                    }
                  }}
                  className="min-h-[36px] min-w-0 flex-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[13px] text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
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
          <div className="border-t border-[#d1dad5] pt-3 dark:border-[#334155]">
            {confirmDelete ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-2.5 dark:border-red-500/40 dark:bg-red-500/10">
                <span className="text-[13px] font-medium text-[#b91c1c] dark:text-red-300">
                  Delete scope? Child tasks will remain standalone.
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[34px] rounded-md px-2.5 text-[13px] font-semibold text-[#42524a] dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteScheduleItem(item.id);
                      onClose();
                    }}
                    className="min-h-[34px] rounded-md bg-[#dc2626] px-3 text-[13px] font-bold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold text-[#dc2626] hover:bg-red-500/10 dark:text-red-400"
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
