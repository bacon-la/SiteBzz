import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  CheckSquare,
  FolderKanban,
  MapPin,
  Phone,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { LocationTag, TaskItem, TaskPriority } from '../types';
import { addDaysToDateString, getTodayString } from '../utils/dates';
import { formatScopeTitleWithStatus } from '../utils/dependencies';

export type QuickAddMode = 'task' | 'scope' | 'group';
export type TaskBucketChoice = 'next' | 'waiting' | 'radar';

interface QuickAddModalProps {
  isOpen: boolean;
  editingTask: TaskItem | null;
  defaultTaskBucket?: TaskBucketChoice;
  defaultLocationTag?: LocationTag;
  defaultProjectId: string;
  defaultTradeId: string;
  defaultScopeItemId?: string | null;
  onSwitchToNewScopePage: () => void;
  onSwitchToNewGroupPage: () => void;
  onClose: () => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  editingTask,
  defaultTaskBucket = 'next',
  defaultLocationTag = null,
  defaultProjectId,
  defaultTradeId,
  defaultScopeItemId = null,
  onSwitchToNewScopePage,
  onSwitchToNewGroupPage,
  onClose,
}) => {
  const {
    projects,
    trades,
    scheduleItems,
    scopeItems,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    reopenTask,
  } = useStore();

  const [taskTitle, setTaskTitle] = useState('');
  const [taskProjectId, setTaskProjectId] = useState(defaultProjectId);
  const [taskScopeId, setTaskScopeId] = useState<string>('');
  const [taskTradeId, setTaskTradeId] = useState<string>(defaultTradeId);
  const [taskBucket, setTaskBucket] = useState<TaskBucketChoice>(defaultTaskBucket);
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskLocation, setTaskLocation] = useState<LocationTag>(defaultLocationTag);
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskFollowUp, setTaskFollowUp] = useState('');
  const [taskNote, setTaskNote] = useState('');
  const [confirmDeleteTask, setConfirmDeleteTask] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteTask(false);

    if (editingTask) {
      setTaskTitle(editingTask.title);
      setTaskProjectId(editingTask.project_id);
      setTaskScopeId(editingTask.scope_item_id ?? '');
      setTaskTradeId(editingTask.trade_id ?? trades[0]?.id ?? '');
      setTaskBucket(
        editingTask.status === 'radar'
          ? 'radar'
          : editingTask.waiting_on
          ? 'waiting'
          : 'next'
      );
      setTaskPriority(editingTask.priority ?? 'medium');
      setTaskLocation(editingTask.location_tag ?? null);
      setTaskDueDate(editingTask.due_date ?? '');
      setTaskFollowUp(editingTask.follow_up_date ?? '');
      setTaskNote(editingTask.note);
      return;
    }

    const presetScope = defaultScopeItemId
      ? scopeItems.find((s) => s.id === defaultScopeItemId) ?? null
      : null;

    const fallbackProj =
      presetScope?.project_id || defaultProjectId || projects[0]?.id || '';
    const fallbackTrade =
      presetScope?.trade_id || defaultTradeId || trades[0]?.id || '';

    setTaskTitle('');
    setTaskProjectId(fallbackProj);
    setTaskScopeId(presetScope ? presetScope.id : '');
    setTaskTradeId(fallbackTrade);
    setTaskBucket(defaultTaskBucket);
    setTaskPriority('medium');
    setTaskLocation(defaultLocationTag);
    setTaskDueDate('');
    setTaskFollowUp('');
    setTaskNote('');
  }, [
    isOpen,
    editingTask,
    defaultTaskBucket,
    defaultLocationTag,
    defaultProjectId,
    defaultTradeId,
    defaultScopeItemId,
    scopeItems,
    projects,
    trades,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const groupMap = useMemo(
    () => new Map(scheduleItems.map((g) => [g.id, g])),
    [scheduleItems]
  );

  const openScopesForTaskProject = useMemo(() => {
    return scopeItems
      .filter((s) => s.project_id === taskProjectId && s.status !== 'done')
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [scopeItems, taskProjectId]);

  if (!isOpen) return null;

  const today = getTodayString();
  const tomorrow = addDaysToDateString(today, 1);

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    const linkedScope = taskScopeId
      ? scopeItems.find((s) => s.id === taskScopeId) ?? null
      : null;

    const status =
      editingTask?.status === 'done'
        ? 'done'
        : taskBucket === 'radar'
        ? 'radar'
        : 'open';
    const waitingOn = taskBucket === 'waiting';

    const payload = {
      project_id: linkedScope?.project_id ?? taskProjectId,
      scope_item_id: linkedScope ? linkedScope.id : null,
      trade_id: linkedScope ? linkedScope.trade_id : taskTradeId || null,
      title: taskTitle.trim(),
      waiting_on: waitingOn,
      status,
      priority: taskPriority,
      due_date: taskDueDate || null,
      location_tag: taskLocation,
      follow_up_date: taskFollowUp || null,
      note: taskNote.trim(),
    } as const;

    if (editingTask) {
      updateTask(editingTask.id, payload);
    } else {
      addTask(payload);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-xl border border-[#d1dad5] bg-white shadow-2xl sm:max-w-lg sm:rounded-xl dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d1dad5] px-4 py-2.5 dark:border-[#334155]">
          <h2
            id="quick-add-title"
            className="text-[17px] font-bold text-[#111a16] dark:text-[#f8fafc]"
          >
            {editingTask ? 'Edit Task' : 'Quick Add'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Toggle when Adding New — Scope & Group hand off to Full-Page Editors */}
        {!editingTask && (
          <div className="border-b border-[#d1dad5] px-4 py-2 dark:border-[#334155]">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#f2f5f3] p-0.5 dark:bg-[#0f172a]">
              <button
                type="button"
                className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md bg-[#80ad95] text-[13px] font-bold text-[#0c1d14]"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Task</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToNewScopePage}
                className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md text-[13px] font-bold text-[#42524a] transition-colors hover:bg-white hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#1e293b] dark:hover:text-white"
              >
                <CalendarRange className="h-3.5 w-3.5" />
                <span>Scope</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToNewGroupPage}
                className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md text-[13px] font-bold text-[#42524a] transition-colors hover:bg-white hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#1e293b] dark:hover:text-white"
              >
                <FolderKanban className="h-3.5 w-3.5" />
                <span>Group</span>
              </button>
            </div>
          </div>
        )}

        {/* TASK FORM (Add or Edit) */}
        <form
          id="quick-add-form"
          onSubmit={handleTaskSubmit}
          className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5"
        >
          {editingTask && (
            <div>
              {editingTask.status !== 'done' ? (
                <button
                  type="button"
                  onClick={() => {
                    completeTask(editingTask.id);
                    onClose();
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#80ad95] px-4 py-2 text-[14px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Mark Task Complete</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    reopenTask(editingTask.id);
                    onClose();
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#80ad95] bg-[#80ad95]/15 px-4 py-2 text-[14px] font-bold text-[#2e6c4a] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:text-[#80ad95]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Reopen Task</span>
                </button>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
              Task Title
            </label>
            <input
              type="text"
              required
              autoFocus={!editingTask}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g., Approve mortar sample, Call mason for revised quote..."
              className="min-h-[42px] w-full rounded-lg border border-[#d1dad5] bg-white px-3 text-[15px] font-semibold text-[#111a16] placeholder:font-normal placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
          </div>

          {/* Priority + Location Tag Row */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Priority
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]">
                <button
                  type="button"
                  onClick={() => setTaskPriority('high')}
                  className={`min-h-[34px] rounded text-[12px] font-bold transition-colors ${
                    taskPriority === 'high'
                      ? 'bg-[#dc2626] text-white'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  High
                </button>
                <button
                  type="button"
                  onClick={() => setTaskPriority('medium')}
                  className={`min-h-[34px] rounded text-[12px] font-bold transition-colors ${
                    taskPriority === 'medium'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Med
                </button>
                <button
                  type="button"
                  onClick={() => setTaskPriority('low')}
                  className={`min-h-[34px] rounded text-[12px] font-bold transition-colors ${
                    taskPriority === 'low'
                      ? 'bg-[#42524a] text-white dark:bg-slate-600'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Low
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Location Tag
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]">
                <button
                  type="button"
                  onClick={() => setTaskLocation('site')}
                  className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded text-[12px] font-bold transition-colors ${
                    taskLocation === 'site'
                      ? 'border border-[#f59e0b] bg-[#fef3c7] text-[#92400e]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Site</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTaskLocation('office')}
                  className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded text-[12px] font-bold transition-colors ${
                    taskLocation === 'office'
                      ? 'border border-[#38bdf8] bg-[#e0f2fe] text-[#075985]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Office</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTaskLocation(null)}
                  className={`min-h-[34px] rounded text-[12px] font-bold transition-colors ${
                    taskLocation === null
                      ? 'bg-[#111a16] text-white dark:bg-slate-600'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  None
                </button>
              </div>
            </div>
          </div>

          {/* Bucket Picker: My Turn | Waiting | Radar */}
          <div>
            <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
              Status / Queue
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]">
              <button
                type="button"
                onClick={() => setTaskBucket('next')}
                className={`min-h-[34px] rounded text-[13px] font-bold transition-colors ${
                  taskBucket === 'next'
                    ? 'bg-[#80ad95] text-[#0c1d14]'
                    : 'text-[#42524a] dark:text-[#94a3b8]'
                }`}
              >
                My Turn
              </button>
              <button
                type="button"
                onClick={() => setTaskBucket('waiting')}
                className={`min-h-[34px] rounded text-[13px] font-bold transition-colors ${
                  taskBucket === 'waiting'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-[#42524a] dark:text-[#94a3b8]'
                }`}
              >
                Waiting
              </button>
              <button
                type="button"
                onClick={() => setTaskBucket('radar')}
                className={`min-h-[34px] rounded text-[13px] font-bold transition-colors ${
                  taskBucket === 'radar'
                    ? 'bg-[#111a16] text-white dark:bg-slate-600'
                    : 'text-[#42524a] dark:text-[#94a3b8]'
                }`}
              >
                Radar
              </button>
            </div>
          </div>

          {/* Due Date + Quick Chips */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Due Date (Optional)
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTaskDueDate(today)}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold transition-colors ${
                    taskDueDate === today
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'bg-[#f2f5f3] text-[#42524a] hover:bg-[#e8eeea] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setTaskDueDate(tomorrow)}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold transition-colors ${
                    taskDueDate === tomorrow
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'bg-[#f2f5f3] text-[#42524a] hover:bg-[#e8eeea] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                  }`}
                >
                  Tomorrow
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="font-mono-tabular min-h-[40px] flex-1 rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
              {taskDueDate && (
                <button
                  type="button"
                  onClick={() => setTaskDueDate('')}
                  aria-label="Clear due date"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#d1dad5] text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:text-[#94a3b8]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Project
              </label>
              <select
                value={taskProjectId}
                onChange={(e) => {
                  setTaskProjectId(e.target.value);
                  setTaskScopeId('');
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
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Link to Scope Item
              </label>
              <select
                value={taskScopeId}
                onChange={(e) => setTaskScopeId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                <option value="">None (Standalone)</option>
                {openScopesForTaskProject.map((s) => {
                  const grp = s.schedule_item_id ? groupMap.get(s.schedule_item_id) : null;
                  const prefix = grp ? `${grp.title} › ` : '';
                  return (
                    <option key={s.id} value={s.id}>
                      {prefix}
                      {formatScopeTitleWithStatus(s)}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {!taskScopeId && (
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  Trade
                </label>
                <select
                  value={taskTradeId}
                  onChange={(e) => setTaskTradeId(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  {trades.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Snooze / Follow-Up Date
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={taskFollowUp}
                  onChange={(e) => setTaskFollowUp(e.target.value)}
                  className="font-mono-tabular min-h-[40px] flex-1 rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                />
                {taskFollowUp && (
                  <button
                    type="button"
                    onClick={() => setTaskFollowUp('')}
                    aria-label="Clear follow-up date"
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#d1dad5] text-[#42524a] hover:text-[#111a16] dark:border-[#334155] dark:text-[#94a3b8]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
              Note
            </label>
            <textarea
              rows={2}
              value={taskNote}
              onChange={(e) => setTaskNote(e.target.value)}
              placeholder="Quote amounts, contact details, or jobsite context..."
              className="w-full rounded-lg border border-[#d1dad5] bg-white px-3 py-2 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#d1dad5] px-4 py-3 pb-safe dark:border-[#334155]">
          {editingTask ? (
            <button
              type="button"
              onClick={() => {
                if (!confirmDeleteTask) {
                  setConfirmDeleteTask(true);
                  return;
                }
                deleteTask(editingTask.id);
                onClose();
              }}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-bold transition-colors ${
                confirmDeleteTask
                  ? 'bg-[#dc2626] text-white hover:bg-red-700'
                  : 'text-[#dc2626] hover:bg-red-500/10 dark:text-red-400'
              }`}
            >
              <Trash2 className="h-4 w-4" />
              <span>{confirmDeleteTask ? 'Confirm Delete' : 'Delete'}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-[#d1dad5] px-4 py-2 text-[14px] font-semibold text-[#42524a] hover:bg-[#f2f5f3] dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="quick-add-form"
              className="min-h-[42px] rounded-lg bg-[#80ad95] px-5 py-2 text-[14px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
            >
              {editingTask ? 'Save Task' : 'Add Task'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
