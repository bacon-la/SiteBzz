import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarRange,
  CheckCircle2,
  CheckSquare,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  DURATION_PRESETS,
  OwnerType,
  ScheduleStage,
  TaskItem,
} from '../types';
import {
  formatDurationLabel,
  formatShortDate,
  getEstimatedEndDate,
} from '../utils/dates';

export type QuickAddMode = 'task' | 'schedule';
export type TaskBucketChoice = 'next' | 'waiting' | 'radar';

interface QuickAddModalProps {
  isOpen: boolean;
  editingTask: TaskItem | null;
  defaultMode: QuickAddMode;
  defaultTaskBucket?: TaskBucketChoice;
  defaultProjectId: string;
  defaultTradeId: string;
  defaultDate?: string | null;
  onClose: () => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  editingTask,
  defaultMode,
  defaultTaskBucket = 'next',
  defaultProjectId,
  defaultTradeId,
  defaultDate = null,
  onClose,
}) => {
  const {
    projects,
    trades,
    scheduleItems,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    reopenTask,
    addScheduleItem,
  } = useStore();

  const [mode, setMode] = useState<QuickAddMode>(defaultMode);

  // Task fields
  const [taskTitle, setTaskTitle] = useState('');
  const [taskProjectId, setTaskProjectId] = useState(defaultProjectId);
  const [taskScheduleId, setTaskScheduleId] = useState<string>('');
  const [taskTradeId, setTaskTradeId] = useState<string>(defaultTradeId);
  const [taskBucket, setTaskBucket] = useState<TaskBucketChoice>(defaultTaskBucket);
  const [taskFollowUp, setTaskFollowUp] = useState('');
  const [taskNote, setTaskNote] = useState('');
  const [confirmDeleteTask, setConfirmDeleteTask] = useState(false);

  // Schedule Item fields
  const [schedTitle, setSchedTitle] = useState('');
  const [schedProjectId, setSchedProjectId] = useState(defaultProjectId);
  const [schedTradeId, setSchedTradeId] = useState(defaultTradeId);
  const [schedOwner, setSchedOwner] = useState<OwnerType>('sub');
  const [schedDuration, setSchedDuration] = useState('1');
  const [schedStage, setSchedStage] = useState<ScheduleStage>('planned');
  const [schedStartDate, setSchedStartDate] = useState('');
  const [schedDependsOn, setSchedDependsOn] = useState<string[]>([]);
  const [schedNote, setSchedNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteTask(false);

    if (editingTask) {
      setMode('task');
      setTaskTitle(editingTask.title);
      setTaskProjectId(editingTask.project_id);
      setTaskScheduleId(editingTask.schedule_item_id ?? '');
      setTaskTradeId(editingTask.trade_id ?? trades[0]?.id ?? '');
      setTaskBucket(
        editingTask.status === 'radar'
          ? 'radar'
          : editingTask.waiting_on
          ? 'waiting'
          : 'next'
      );
      setTaskFollowUp(editingTask.follow_up_date ?? '');
      setTaskNote(editingTask.note);
      return;
    }

    const fallbackProj = defaultProjectId || projects[0]?.id || '';
    const fallbackTrade = defaultTradeId || trades[0]?.id || '';

    setMode(defaultDate ? 'schedule' : defaultMode);

    // Reset task fields
    setTaskTitle('');
    setTaskProjectId(fallbackProj);
    setTaskScheduleId('');
    setTaskTradeId(fallbackTrade);
    setTaskBucket(defaultTaskBucket);
    setTaskFollowUp('');
    setTaskNote('');

    // Reset schedule fields
    setSchedTitle('');
    setSchedProjectId(fallbackProj);
    setSchedTradeId(fallbackTrade);
    setSchedOwner('sub');
    setSchedDuration('1');
    setSchedStage(defaultDate ? 'scheduled' : 'planned');
    setSchedStartDate(defaultDate ?? '');
    setSchedDependsOn([]);
    setSchedNote('');
  }, [
    isOpen,
    editingTask,
    defaultMode,
    defaultTaskBucket,
    defaultProjectId,
    defaultTradeId,
    defaultDate,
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

  const openSchedulesForTaskProject = useMemo(() => {
    return scheduleItems
      .filter((s) => s.project_id === taskProjectId && s.status === 'open')
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [scheduleItems, taskProjectId]);

  const sameProjectBlockers = useMemo(() => {
    return scheduleItems
      .filter((s) => s.project_id === schedProjectId)
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [scheduleItems, schedProjectId]);

  if (!isOpen) return null;

  const parsedDuration = (() => {
    const num = Number(schedDuration);
    if (!Number.isFinite(num) || num <= 0) return 1;
    return Math.max(0.5, Math.round(num * 2) / 2);
  })();

  const estimatedEnd =
    schedStage === 'scheduled' && schedStartDate
      ? getEstimatedEndDate(schedStartDate, parsedDuration)
      : null;

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    const linkedSchedule = taskScheduleId
      ? scheduleItems.find((s) => s.id === taskScheduleId) ?? null
      : null;

    const status =
      editingTask?.status === 'done'
        ? 'done'
        : taskBucket === 'radar'
        ? 'radar'
        : 'open';
    const waitingOn = taskBucket === 'waiting';

    const payload = {
      project_id: linkedSchedule?.project_id ?? taskProjectId,
      schedule_item_id: linkedSchedule ? linkedSchedule.id : null,
      trade_id: linkedSchedule ? linkedSchedule.trade_id : taskTradeId || null,
      title: taskTitle.trim(),
      waiting_on: waitingOn,
      status,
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

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim()) return;

    addScheduleItem({
      project_id: schedProjectId,
      trade_id: schedTradeId,
      title: schedTitle.trim(),
      owner_type: schedOwner,
      duration_days: parsedDuration,
      stage: schedStage === 'scheduled' && schedStartDate ? 'scheduled' : 'planned',
      start_date: schedStage === 'scheduled' && schedStartDate ? schedStartDate : null,
      depends_on: schedDependsOn,
      status: 'open',
      note: schedNote.trim(),
    });
    onClose();
  };

  const toggleSchedBlocker = (id: string) => {
    setSchedDependsOn((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#334155]">
          <h2
            id="quick-add-title"
            className="text-base font-bold text-slate-900 dark:text-[#f8fafc]"
          >
            {editingTask ? 'Edit Task' : 'Quick Add'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Toggle when Adding New */}
        {!editingTask && (
          <div className="border-b border-slate-200 px-5 py-2.5 dark:border-[#334155]">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#0f172a]">
              <button
                type="button"
                onClick={() => setMode('task')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === 'task'
                    ? 'bg-[#36784a] text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-white'
                }`}
              >
                <CheckSquare className="h-4 w-4" />
                <span>Task</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('schedule')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === 'schedule'
                    ? 'bg-[#36784a] text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:text-white'
                }`}
              >
                <CalendarRange className="h-4 w-4" />
                <span>Schedule Item</span>
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TASK FORM (Add or Edit)                                           */}
        {/* ================================================================= */}
        {mode === 'task' && (
          <form
            id="quick-add-form"
            onSubmit={handleTaskSubmit}
            className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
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
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#36784a] px-4 py-2 text-sm font-bold text-white hover:bg-[#2c633d]"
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
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#36784a] bg-[#36784a]/10 px-4 py-2 text-sm font-bold text-[#36784a] hover:bg-[#36784a] hover:text-white dark:text-emerald-300"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Reopen Task</span>
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Task Title
              </label>
              <input
                type="text"
                required
                autoFocus={!editingTask}
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g., Get revised framing proposal, Confirm walkthrough..."
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            {/* Bucket Picker: My Turn | Waiting | Radar */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Status / Queue
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#334155] dark:bg-[#0f172a]">
                <button
                  type="button"
                  onClick={() => setTaskBucket('next')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    taskBucket === 'next'
                      ? 'bg-[#36784a] text-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  My Turn
                </button>
                <button
                  type="button"
                  onClick={() => setTaskBucket('waiting')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    taskBucket === 'waiting'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  Waiting
                </button>
                <button
                  type="button"
                  onClick={() => setTaskBucket('radar')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    taskBucket === 'radar'
                      ? 'bg-slate-700 text-white dark:bg-slate-600'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  Radar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Project
                </label>
                <select
                  value={taskProjectId}
                  onChange={(e) => {
                    setTaskProjectId(e.target.value);
                    setTaskScheduleId('');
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
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Link to Schedule Item (Optional)
                </label>
                <select
                  value={taskScheduleId}
                  onChange={(e) => setTaskScheduleId(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  <option value="">None (Standalone)</option>
                  {openSchedulesForTaskProject.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!taskScheduleId && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                    Trade (for filtering / Radar)
                  </label>
                  <select
                    value={taskTradeId}
                    onChange={(e) => setTaskTradeId(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Follow-up / Snooze Date (Optional)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={taskFollowUp}
                    onChange={(e) => setTaskFollowUp(e.target.value)}
                    className="font-mono-tabular min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  {taskFollowUp && (
                    <button
                      type="button"
                      onClick={() => setTaskFollowUp('')}
                      aria-label="Clear follow-up date"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-slate-700 dark:border-[#334155]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Note
              </label>
              <textarea
                rows={3}
                value={taskNote}
                onChange={(e) => setTaskNote(e.target.value)}
                placeholder="Quote amounts, contact details, or jobsite context..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>
          </form>
        )}

        {/* ================================================================= */}
        {/* SCHEDULE ITEM FORM (Add New)                                      */}
        {/* ================================================================= */}
        {mode === 'schedule' && !editingTask && (
          <form
            id="quick-add-form"
            onSubmit={handleScheduleSubmit}
            className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Schedule Scope Title
              </label>
              <input
                type="text"
                required
                autoFocus
                value={schedTitle}
                onChange={(e) => setSchedTitle(e.target.value)}
                placeholder="e.g., Install kitchen island pendants, Pour garage apron..."
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Project
                </label>
                <select
                  value={schedProjectId}
                  onChange={(e) => {
                    setSchedProjectId(e.target.value);
                    setSchedDependsOn([]);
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
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Trade
                </label>
                <select
                  value={schedTradeId}
                  onChange={(e) => setSchedTradeId(e.target.value)}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Owner
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#334155] dark:bg-[#0f172a]">
                  <button
                    type="button"
                    onClick={() => setSchedOwner('sub')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold ${
                      schedOwner === 'sub'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-600 dark:text-[#94a3b8]'
                    }`}
                  >
                    Subcontractor
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchedOwner('me')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold ${
                      schedOwner === 'me'
                        ? 'bg-[#36784a] text-white'
                        : 'text-slate-600 dark:text-[#94a3b8]'
                    }`}
                  >
                    Me (Field)
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Duration (0.5d increments)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={schedDuration}
                    onChange={(e) => setSchedDuration(e.target.value)}
                    className="font-mono-tabular min-h-[42px] w-20 rounded-xl border border-slate-300 bg-white px-2 text-center text-sm font-bold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {DURATION_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSchedDuration(String(preset))}
                        className={`font-mono-tabular rounded-md px-2 py-1 text-[11px] font-semibold ${
                          Number(schedDuration) === preset
                            ? 'bg-[#36784a] text-white'
                            : 'bg-slate-100 text-slate-600 dark:bg-[#0f172a] dark:text-[#94a3b8]'
                        }`}
                      >
                        {formatDurationLabel(preset)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Stage + Start Date */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#1e293b]">
                <button
                  type="button"
                  onClick={() => {
                    setSchedStage('planned');
                    setSchedStartDate('');
                  }}
                  className={`min-h-[34px] rounded-md text-xs font-semibold ${
                    schedStage === 'planned'
                      ? 'bg-[#36784a] text-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  Planned (Undated)
                </button>
                <button
                  type="button"
                  onClick={() => setSchedStage('scheduled')}
                  className={`min-h-[34px] rounded-md text-xs font-semibold ${
                    schedStage === 'scheduled'
                      ? 'bg-[#36784a] text-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  Scheduled (Dated)
                </button>
              </div>

              {schedStage === 'scheduled' && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <input
                      type="date"
                      value={schedStartDate}
                      onChange={(e) => setSchedStartDate(e.target.value)}
                      className="font-mono-tabular min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                    />
                  </div>
                  {estimatedEnd && (
                    <span className="font-mono-tabular text-xs font-semibold text-[#36784a] dark:text-emerald-400">
                      Ends {formatShortDate(estimatedEnd)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {sameProjectBlockers.length > 0 && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                  Blocked By (Optional)
                </label>
                <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-[#334155] dark:bg-[#0f172a]">
                  {sameProjectBlockers.map((cand) => (
                    <label
                      key={cand.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-white dark:hover:bg-[#1e293b]"
                    >
                      <input
                        type="checkbox"
                        checked={schedDependsOn.includes(cand.id)}
                        onChange={() => toggleSchedBlocker(cand.id)}
                        className="h-4 w-4 rounded accent-[#36784a]"
                      />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {cand.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Note
              </label>
              <textarea
                rows={2}
                value={schedNote}
                onChange={(e) => setSchedNote(e.target.value)}
                placeholder="Crew access, materials, or inspection prerequisites..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 pb-safe dark:border-[#334155]">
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
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                confirmDeleteTask
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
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
              className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="quick-add-form"
              className="min-h-[44px] rounded-lg bg-[#36784a] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2c633d]"
            >
              {editingTask
                ? 'Save Task'
                : mode === 'schedule'
                ? 'Add Schedule Item'
                : 'Add Task'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
