import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarRange,
  CheckCircle2,
  CheckSquare,
  MapPin,
  Phone,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  DURATION_PRESETS,
  LocationTag,
  OwnerType,
  ScheduleStage,
  TaskItem,
  TaskPriority,
} from '../types';
import {
  addDaysToDateString,
  formatDurationLabel,
  formatShortDate,
  getEstimatedEndDate,
  getTodayString,
} from '../utils/dates';

export type QuickAddMode = 'task' | 'schedule';
export type TaskBucketChoice = 'next' | 'waiting' | 'radar';

interface QuickAddModalProps {
  isOpen: boolean;
  editingTask: TaskItem | null;
  defaultMode: QuickAddMode;
  defaultTaskBucket?: TaskBucketChoice;
  defaultLocationTag?: LocationTag;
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
  defaultLocationTag = null,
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
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskLocation, setTaskLocation] = useState<LocationTag>(defaultLocationTag);
  const [taskDueDate, setTaskDueDate] = useState('');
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
      setTaskPriority(editingTask.priority ?? 'medium');
      setTaskLocation(editingTask.location_tag ?? null);
      setTaskDueDate(editingTask.due_date ?? '');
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
    setTaskPriority('medium');
    setTaskLocation(defaultLocationTag);
    setTaskDueDate('');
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
    defaultLocationTag,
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

  const today = getTodayString();
  const tomorrow = addDaysToDateString(today, 1);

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center sm:p-4"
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

        {/* Mode Toggle when Adding New */}
        {!editingTask && (
          <div className="border-b border-[#d1dad5] px-4 py-2 dark:border-[#334155]">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#f2f5f3] p-0.5 dark:bg-[#0f172a]">
              <button
                type="button"
                onClick={() => setMode('task')}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-[13px] font-bold transition-colors ${
                  mode === 'task'
                    ? 'bg-[#80ad95] text-[#0c1d14]'
                    : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
                }`}
              >
                <CheckSquare className="h-4 w-4" />
                <span>Task</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('schedule')}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-[13px] font-bold transition-colors ${
                  mode === 'schedule'
                    ? 'bg-[#80ad95] text-[#0c1d14]'
                    : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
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
                    setTaskScheduleId('');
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
                  Link to Schedule Scope
                </label>
                <select
                  value={taskScheduleId}
                  onChange={(e) => setTaskScheduleId(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {!taskScheduleId && (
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
        )}

        {/* ================================================================= */}
        {/* SCHEDULE ITEM FORM (Add New)                                      */}
        {/* ================================================================= */}
        {mode === 'schedule' && !editingTask && (
          <form
            id="quick-add-form"
            onSubmit={handleScheduleSubmit}
            className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5"
          >
            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Schedule Scope Title
              </label>
              <input
                type="text"
                required
                autoFocus
                value={schedTitle}
                onChange={(e) => setSchedTitle(e.target.value)}
                placeholder="e.g., Install kitchen island pendants, Pour garage apron..."
                className="min-h-[42px] w-full rounded-lg border border-[#d1dad5] bg-white px-3 text-[15px] font-semibold text-[#111a16] placeholder:font-normal placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  Project
                </label>
                <select
                  value={schedProjectId}
                  onChange={(e) => {
                    setSchedProjectId(e.target.value);
                    setSchedDependsOn([]);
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
                  Trade
                </label>
                <select
                  value={schedTradeId}
                  onChange={(e) => setSchedTradeId(e.target.value)}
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  Owner
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  <button
                    type="button"
                    onClick={() => setSchedOwner('sub')}
                    className={`min-h-[34px] rounded text-[13px] font-bold ${
                      schedOwner === 'sub'
                        ? 'bg-[#111a16] text-white dark:bg-slate-600'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    Subcontractor
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchedOwner('me')}
                    className={`min-h-[34px] rounded text-[13px] font-bold ${
                      schedOwner === 'me'
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    Me (Field)
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  Duration (0.5d steps)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={schedDuration}
                    onChange={(e) => setSchedDuration(e.target.value)}
                    className="font-mono-tabular min-h-[40px] w-16 rounded-lg border border-[#d1dad5] bg-white px-2 text-center text-[15px] font-bold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {DURATION_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSchedDuration(String(preset))}
                        className={`font-mono-tabular rounded px-2 py-1 text-[12px] font-bold ${
                          Number(schedDuration) === preset
                            ? 'bg-[#80ad95] text-[#0c1d14]'
                            : 'bg-[#f2f5f3] text-[#42524a] dark:bg-[#0f172a] dark:text-[#94a3b8]'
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
            <div className="rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-2.5 dark:border-[#334155] dark:bg-[#0f172a]">
              <div className="grid grid-cols-2 gap-1 rounded-md bg-white p-0.5 dark:bg-[#1e293b]">
                <button
                  type="button"
                  onClick={() => {
                    setSchedStage('planned');
                    setSchedStartDate('');
                  }}
                  className={`min-h-[34px] rounded text-[13px] font-bold ${
                    schedStage === 'planned'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Planned (Undated)
                </button>
                <button
                  type="button"
                  onClick={() => setSchedStage('scheduled')}
                  className={`min-h-[34px] rounded text-[13px] font-bold ${
                    schedStage === 'scheduled'
                      ? 'bg-[#80ad95] text-[#0c1d14]'
                      : 'text-[#42524a] dark:text-[#94a3b8]'
                  }`}
                >
                  Scheduled (Dated)
                </button>
              </div>

              {schedStage === 'scheduled' && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#42524a] dark:text-[#94a3b8]" />
                    <input
                      type="date"
                      value={schedStartDate}
                      onChange={(e) => setSchedStartDate(e.target.value)}
                      className="font-mono-tabular min-h-[38px] rounded-md border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                    />
                  </div>
                  {estimatedEnd && (
                    <span className="font-mono-tabular text-[13px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                      Ends {formatShortDate(estimatedEnd)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {sameProjectBlockers.length > 0 && (
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  Blocked By (Optional)
                </label>
                <div className="max-h-32 space-y-0.5 overflow-y-auto rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  {sameProjectBlockers.map((cand) => (
                    <label
                      key={cand.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-[13px] hover:bg-white dark:hover:bg-[#1e293b]"
                    >
                      <input
                        type="checkbox"
                        checked={schedDependsOn.includes(cand.id)}
                        onChange={() => toggleSchedBlocker(cand.id)}
                        className="h-4 w-4 rounded accent-[#80ad95]"
                      />
                      <span className="truncate font-medium text-[#111a16] dark:text-slate-200">
                        {cand.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Note
              </label>
              <textarea
                rows={2}
                value={schedNote}
                onChange={(e) => setSchedNote(e.target.value)}
                placeholder="Crew access, materials, or inspection prerequisites..."
                className="w-full rounded-lg border border-[#d1dad5] bg-white px-3 py-2 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              />
            </div>
          </form>
        )}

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
