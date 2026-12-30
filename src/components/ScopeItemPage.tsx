import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Flag,
  FolderKanban,
  Lock,
  MapPin,
  Minus,
  Paperclip,
  Phone,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { DraftScopeTask, useStore } from '../context/StoreContext';
import {
  DURATION_PRESET_OPTIONS,
  LocationTag,
  ScopeItem,
  ScopeStatus,
  TaskItem,
  TaskPriority,
} from '../types';
import {
  addDaysToDateString,
  formatDurationDetailed,
  formatDurationLabel,
  formatWeekdayMonthDay,
  getEstimatedEndDate,
  getNextMondayString,
  getTodayString,
} from '../utils/dates';
import {
  evaluateScopeDependencies,
  formatScopeTitleWithStatus,
  getBlockingScopeItems,
} from '../utils/dependencies';
import { LocationChip, PriorityBadge, nextLocationTag } from './TaskRowBadges';
import { TradeSubPickerOverlay } from './TradeSubPicker';

export const NEW_SCOPE_DRAFT_KEY = 'sitebzz_new_scope_draft';

interface NewScopeDraft {
  id: string;
  title: string;
  project_id: string;
  schedule_item_id: string | null;
  trade_id: string;
  subcontractor_id: string | null;
  status: 'open' | 'in_progress';
  duration_days: number;
  start_date: string | null;
  depends_on: string[];
  note: string;
  tasks: DraftScopeTask[];
}

function makeTempId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readNewScopeDraft(): NewScopeDraft | null {
  try {
    const raw = localStorage.getItem(NEW_SCOPE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NewScopeDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : makeTempId('scope'),
      title: typeof parsed.title === 'string' ? parsed.title : '',
      project_id: typeof parsed.project_id === 'string' ? parsed.project_id : '',
      schedule_item_id:
        typeof parsed.schedule_item_id === 'string' ? parsed.schedule_item_id : null,
      trade_id: typeof parsed.trade_id === 'string' ? parsed.trade_id : '',
      subcontractor_id:
        typeof parsed.subcontractor_id === 'string' ? parsed.subcontractor_id : null,
      status: parsed.status === 'in_progress' ? 'in_progress' : 'open',
      duration_days:
        typeof parsed.duration_days === 'number' && parsed.duration_days > 0
          ? parsed.duration_days
          : 1,
      start_date: typeof parsed.start_date === 'string' ? parsed.start_date : null,
      depends_on: Array.isArray(parsed.depends_on)
        ? parsed.depends_on.filter((d): d is string => typeof d === 'string')
        : [],
      note: typeof parsed.note === 'string' ? parsed.note : '',
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    };
  } catch {
    return null;
  }
}

function clearNewScopeDraft(): void {
  try {
    localStorage.removeItem(NEW_SCOPE_DRAFT_KEY);
  } catch {
    // ignore
  }
}

interface ScopeItemPageProps {
  mode: 'new' | 'edit';
  scopeItemId: string | null;
  defaultProjectId: string;
  defaultTradeId: string;
  defaultScheduleItemId?: string | null;
  defaultStartDate?: string | null;
  onClose: () => void;
  onOpenScopeItem: (itemId: string) => void;
  onOpenScheduleGroup?: (groupId: string) => void;
  onEditTask?: (task: TaskItem) => void;
}

export const ScopeItemPage: React.FC<ScopeItemPageProps> = ({
  mode,
  scopeItemId,
  defaultProjectId,
  defaultTradeId,
  defaultScheduleItemId = null,
  defaultStartDate = null,
  onClose,
  onOpenScopeItem,
  onOpenScheduleGroup,
  onEditTask,
}) => {
  const {
    projects,
    trades,
    subcontractors,
    scheduleItems,
    scopeItems,
    tasks,
    documents,
    addScheduleGroup,
    addScopeItem,
    updateScopeItem,
    deleteScopeItem,
    markScopeItemDone,
    reopenScopeItem,
    addTask,
    completeTask,
    reopenTask,
    toggleTaskWaiting,
    setTaskLocationTag,
    deleteTask,
    reorderChildTask,
    promoteTaskToFront,
    linkDocumentToScopeItem,
  } = useStore();

  const existingItem: ScopeItem | null = useMemo(() => {
    if (mode !== 'edit' || !scopeItemId) return null;
    return scopeItems.find((s) => s.id === scopeItemId) ?? null;
  }, [mode, scopeItemId, scopeItems]);

  const fallbackProjectId = defaultProjectId || projects[0]?.id || '';
  const fallbackTradeId = defaultTradeId || trades[0]?.id || '';

  // Unified form state (live-synced to StoreContext on edit, or localStorage draft on new)
  const [draftId, setDraftId] = useState<string>(() => makeTempId('scope'));
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(fallbackProjectId);
  const [scheduleGroupId, setScheduleGroupId] = useState<string | null>(defaultScheduleItemId);
  const [tradeId, setTradeId] = useState(fallbackTradeId);
  const [subcontractorId, setSubcontractorId] = useState<string | null>(null);
  const [status, setStatus] = useState<ScopeStatus>('open');
  const [durationInput, setDurationInput] = useState('1');
  const [startDate, setStartDate] = useState<string>('');
  const [dependsOn, setDependsOn] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [draftTasks, setDraftTasks] = useState<DraftScopeTask[]>([]);

  // Inline "+ New Group" creator state
  const [showNewGroupInput, setShowNewGroupInput] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');

  // UI sub-states
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showBlockingList, setShowBlockingList] = useState(false);
  const [showLinkDocSelect, setShowLinkDocSelect] = useState(false);
  const [titleWarning, setTitleWarning] = useState(false);

  // Inline Task quick-add state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskWaiting, setNewTaskWaiting] = useState(false);
  const [newTaskLocation, setNewTaskLocation] = useState<LocationTag>(null);
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');

  const titleInputRef = useRef<HTMLInputElement>(null);
  const hydratedKeyRef = useRef<string>('');

  // Hydrate form when switching between New mode and Edit mode or different scopeItemId
  useEffect(() => {
    const key =
      mode === 'edit'
        ? `edit:${scopeItemId ?? ''}`
        : `new:${defaultStartDate ?? ''}:${defaultScheduleItemId ?? ''}`;
    if (hydratedKeyRef.current === key) return;
    hydratedKeyRef.current = key;

    setConfirmDelete(false);
    setShowBlockingList(false);
    setShowLinkDocSelect(false);
    setShowNewGroupInput(false);
    setNewGroupTitle('');
    setTitleWarning(false);
    setNewTaskTitle('');
    setNewTaskWaiting(false);
    setNewTaskLocation(null);
    setNewTaskPriority('medium');

    if (mode === 'edit') {
      if (!existingItem) return;
      setDraftId(existingItem.id);
      setTitle(existingItem.title);
      setProjectId(existingItem.project_id);
      setScheduleGroupId(existingItem.schedule_item_id ?? null);
      setTradeId(existingItem.trade_id);
      setSubcontractorId(existingItem.subcontractor_id ?? null);
      setStatus(existingItem.status);
      setDurationInput(String(existingItem.duration_days));
      setStartDate(existingItem.start_date ?? '');
      setDependsOn(existingItem.depends_on);
      setNote(existingItem.note);
      setDraftTasks([]);
      return;
    }

    // Mode === 'new': if explicit preset group is given, prioritize it; otherwise restore draft
    const presetGroup = defaultScheduleItemId
      ? scheduleItems.find((g) => g.id === defaultScheduleItemId) ?? null
      : null;

    const savedDraft = readNewScopeDraft();
    if (savedDraft && !presetGroup) {
      const validProj = projects.some((p) => p.id === savedDraft.project_id)
        ? savedDraft.project_id
        : fallbackProjectId;
      const validGroup =
        savedDraft.schedule_item_id &&
        scheduleItems.some(
          (g) => g.id === savedDraft.schedule_item_id && g.project_id === validProj
        )
          ? savedDraft.schedule_item_id
          : null;
      const validTrade = trades.some((t) => t.id === savedDraft.trade_id)
        ? savedDraft.trade_id
        : fallbackTradeId;
      const validSub =
        savedDraft.subcontractor_id &&
        subcontractors.some(
          (s) => s.id === savedDraft.subcontractor_id && s.trade_id === validTrade
        )
          ? savedDraft.subcontractor_id
          : null;

      setDraftId(savedDraft.id);
      setTitle(savedDraft.title);
      setProjectId(validProj);
      setScheduleGroupId(validGroup);
      setTradeId(validTrade);
      setSubcontractorId(validSub);
      setStatus(savedDraft.status);
      setDurationInput(String(savedDraft.duration_days));
      setStartDate(defaultStartDate ?? savedDraft.start_date ?? '');
      setDependsOn(savedDraft.depends_on);
      setNote(savedDraft.note);
      setDraftTasks(savedDraft.tasks);
    } else {
      setDraftId(makeTempId('scope'));
      setTitle('');
      setProjectId(presetGroup ? presetGroup.project_id : fallbackProjectId);
      setScheduleGroupId(presetGroup ? presetGroup.id : null);
      setTradeId(fallbackTradeId);
      setSubcontractorId(null);
      setStatus('open');
      setDurationInput('1');
      setStartDate(defaultStartDate ?? '');
      setDependsOn([]);
      setNote('');
      setDraftTasks([]);
    }
  }, [
    mode,
    scopeItemId,
    existingItem,
    defaultStartDate,
    defaultScheduleItemId,
    fallbackProjectId,
    fallbackTradeId,
    projects,
    trades,
    subcontractors,
    scheduleItems,
  ]);

  // Keep status synced if markScopeItemDone / reopenScopeItem updates existingItem externally
  useEffect(() => {
    if (mode === 'edit' && existingItem) {
      setStatus(existingItem.status);
    }
  }, [mode, existingItem]);

  const parsedDuration = useMemo(() => {
    const num = Number(durationInput);
    if (!Number.isFinite(num) || num <= 0) return 1;
    return Math.max(0.5, Math.round(num * 2) / 2);
  }, [durationInput]);

  // Continuous draft persistence in `new` mode so edits are never lost
  useEffect(() => {
    if (mode !== 'new') return;
    const hasContent =
      title.trim().length > 0 ||
      note.trim().length > 0 ||
      draftTasks.length > 0 ||
      dependsOn.length > 0 ||
      Boolean(startDate) ||
      Boolean(scheduleGroupId);
    if (!hasContent) {
      clearNewScopeDraft();
      return;
    }
    const payload: NewScopeDraft = {
      id: draftId,
      title,
      project_id: projectId,
      schedule_item_id: scheduleGroupId,
      trade_id: tradeId,
      subcontractor_id: subcontractorId,
      status: status === 'in_progress' ? 'in_progress' : 'open',
      duration_days: parsedDuration,
      start_date: startDate || null,
      depends_on: dependsOn,
      note,
      tasks: draftTasks,
    };
    try {
      localStorage.setItem(NEW_SCOPE_DRAFT_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [
    mode,
    draftId,
    title,
    projectId,
    scheduleGroupId,
    tradeId,
    subcontractorId,
    status,
    parsedDuration,
    startDate,
    dependsOn,
    note,
    draftTasks,
  ]);

  const autoSavePatch = useCallback(
    (patch: Partial<Omit<ScopeItem, 'id' | 'created_at'>>) => {
      if (mode !== 'edit' || !existingItem) return;
      updateScopeItem(existingItem.id, patch);
    },
    [mode, existingItem, updateScopeItem]
  );

  const commitAndClose = useCallback(
    (source: 'back' | 'save') => {
      const cleanTitle = title.trim();

      if (mode === 'edit') {
        if (existingItem && cleanTitle) {
          updateScopeItem(existingItem.id, {
            title: cleanTitle,
            project_id: projectId,
            schedule_item_id: scheduleGroupId,
            trade_id: tradeId,
            subcontractor_id: subcontractorId,
            status,
            duration_days: parsedDuration,
            stage: startDate ? 'scheduled' : 'planned',
            start_date: startDate || null,
            depends_on: dependsOn,
            note: note.trim(),
          });
        }
        onClose();
        return;
      }

      if (!cleanTitle) {
        const hasOtherContent =
          draftTasks.length > 0 || note.trim().length > 0 || dependsOn.length > 0;
        if (source === 'save' && hasOtherContent) {
          setTitleWarning(true);
          titleInputRef.current?.focus();
          return;
        }
        clearNewScopeDraft();
        onClose();
        return;
      }

      addScopeItem({
        id: draftId,
        project_id: projectId || fallbackProjectId,
        schedule_item_id: scheduleGroupId,
        trade_id: tradeId || fallbackTradeId,
        subcontractor_id: subcontractorId,
        title: cleanTitle,
        duration_days: parsedDuration,
        stage: startDate ? 'scheduled' : 'planned',
        start_date: startDate || null,
        depends_on: dependsOn,
        status: status === 'in_progress' ? 'in_progress' : 'open',
        note: note.trim(),
        initialTasks: draftTasks,
      });
      clearNewScopeDraft();
      onClose();
    },
    [
      mode,
      existingItem,
      title,
      projectId,
      scheduleGroupId,
      tradeId,
      subcontractorId,
      status,
      parsedDuration,
      startDate,
      dependsOn,
      note,
      draftTasks,
      draftId,
      fallbackProjectId,
      fallbackTradeId,
      addScopeItem,
      updateScopeItem,
      onClose,
    ]
  );

  useEffect(() => {
    if (pickerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        commitAndClose('back');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [pickerOpen, commitAndClose]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const selectedTrade = useMemo(
    () => trades.find((t) => t.id === tradeId) ?? trades[0] ?? null,
    [trades, tradeId]
  );
  const selectedSub = useMemo(
    () => (subcontractorId ? subcontractors.find((s) => s.id === subcontractorId) ?? null : null),
    [subcontractors, subcontractorId]
  );
  const projectGroups = useMemo(
    () =>
      scheduleItems
        .filter((g) => g.project_id === projectId)
        .sort((a, b) => a.sort_order - b.sort_order),
    [scheduleItems, projectId]
  );

  const sameProjectCandidates = useMemo(() => {
    const activeId = mode === 'edit' ? existingItem?.id : draftId;
    return scopeItems
      .filter((s) => s.project_id === projectId && s.id !== activeId)
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [scopeItems, projectId, mode, existingItem, draftId]);

  const previewScopeItem: ScopeItem = useMemo(
    () => ({
      id: mode === 'edit' && existingItem ? existingItem.id : draftId,
      project_id: projectId,
      schedule_item_id: scheduleGroupId,
      trade_id: tradeId,
      subcontractor_id: subcontractorId,
      title: title || 'New Scope',
      duration_days: parsedDuration,
      sort_order: existingItem?.sort_order ?? 999,
      stage: startDate ? 'scheduled' : 'planned',
      start_date: startDate || null,
      depends_on: dependsOn,
      status,
      note,
      created_at: existingItem?.created_at ?? '',
      updated_at: existingItem?.updated_at ?? '',
    }),
    [
      mode,
      existingItem,
      draftId,
      projectId,
      scheduleGroupId,
      tradeId,
      subcontractorId,
      title,
      parsedDuration,
      startDate,
      dependsOn,
      status,
      note,
    ]
  );

  const depEval = useMemo(
    () => evaluateScopeDependencies(previewScopeItem, scopeItems),
    [previewScopeItem, scopeItems]
  );

  const blockingItems = useMemo(() => {
    if (mode !== 'edit' || !existingItem || status === 'done') return [];
    return getBlockingScopeItems(existingItem.id, scopeItems);
  }, [mode, existingItem, status, scopeItems]);

  const openEditTasks = useMemo(() => {
    if (mode !== 'edit' || !existingItem) return [];
    return tasks
      .filter((t) => t.scope_item_id === existingItem.id && t.status === 'open')
      .sort((a, b) => {
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        return a.created_at.localeCompare(b.created_at);
      });
  }, [mode, existingItem, tasks]);

  const doneEditTasks = useMemo(() => {
    if (mode !== 'edit' || !existingItem) return [];
    return tasks
      .filter((t) => t.scope_item_id === existingItem.id && t.status === 'done')
      .sort((a, b) => b.status_updated_at.localeCompare(a.status_updated_at));
  }, [mode, existingItem, tasks]);

  const linkedDocs = useMemo(() => {
    if (mode !== 'edit' || !existingItem) return [];
    return documents.filter((d) => d.scope_item_id === existingItem.id);
  }, [mode, existingItem, documents]);

  const linkableDocs = useMemo(() => {
    if (mode !== 'edit' || !existingItem) return [];
    return documents.filter(
      (d) => d.project_id === existingItem.project_id && d.scope_item_id !== existingItem.id
    );
  }, [mode, existingItem, documents]);

  if (mode === 'edit' && !existingItem) {
    return null;
  }

  const today = getTodayString();
  const tomorrow = addDaysToDateString(today, 1);
  const nextMonday = getNextMondayString(today);
  const plusOneWeek = addDaysToDateString(today, 7);
  const plusTwoWeeks = addDaysToDateString(today, 14);

  const estimatedEnd = startDate ? getEstimatedEndDate(startDate, parsedDuration) : null;

  const summaryLine = (() => {
    const durDetail = formatDurationDetailed(parsedDuration);
    if (!startDate) {
      return `Planned (No Date) · ${durDetail}`;
    }
    const startLabel = formatWeekdayMonthDay(startDate);
    if (estimatedEnd && estimatedEnd !== startDate) {
      const endLabel = formatWeekdayMonthDay(estimatedEnd);
      return `${startLabel} → ${endLabel} (${durDetail})`;
    }
    return `${startLabel} (${durDetail})`;
  })();

  // Handlers
  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (titleWarning && val.trim()) setTitleWarning(false);
    if (val.trim()) {
      autoSavePatch({ title: val.trim() });
    }
  };

  const handleProjectSelect = (nextProjId: string) => {
    setProjectId(nextProjId);
    const filteredDeps = dependsOn.filter((depId) => {
      const dep = scopeItems.find((s) => s.id === depId);
      return dep && dep.project_id === nextProjId;
    });
    const keepGroup =
      scheduleGroupId &&
      scheduleItems.some((g) => g.id === scheduleGroupId && g.project_id === nextProjId)
        ? scheduleGroupId
        : null;
    setDependsOn(filteredDeps);
    setScheduleGroupId(keepGroup);
    autoSavePatch({
      project_id: nextProjId,
      schedule_item_id: keepGroup,
      depends_on: filteredDeps,
    });
  };

  const handleGroupChange = (nextGroupId: string) => {
    const clean = nextGroupId || null;
    setScheduleGroupId(clean);
    autoSavePatch({ schedule_item_id: clean });
  };

  const handleCreateInlineGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newGroupTitle.trim();
    if (!clean) return;
    const created = addScheduleGroup({
      project_id: projectId || fallbackProjectId,
      title: clean,
    });
    setScheduleGroupId(created.id);
    autoSavePatch({ schedule_item_id: created.id });
    setNewGroupTitle('');
    setShowNewGroupInput(false);
  };

  const handleTradeSubChange = (nextTradeId: string, nextSubId: string | null) => {
    setTradeId(nextTradeId);
    setSubcontractorId(nextSubId);
    autoSavePatch({ trade_id: nextTradeId, subcontractor_id: nextSubId });
  };

  const handleStatusChange = (nextStatus: 'open' | 'in_progress') => {
    setStatus(nextStatus);
    autoSavePatch({ status: nextStatus });
  };

  const handleDurationSet = (val: number) => {
    const clean = Math.max(0.5, Math.round(val * 2) / 2);
    setDurationInput(String(clean));
    autoSavePatch({ duration_days: clean });
  };

  const handleDurationInputChange = (raw: string) => {
    setDurationInput(raw);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0.5) {
      const clean = Math.max(0.5, Math.round(num * 2) / 2);
      autoSavePatch({ duration_days: clean });
    }
  };

  const handleStartDateChange = (nextDate: string) => {
    setStartDate(nextDate);
    autoSavePatch({
      stage: nextDate ? 'scheduled' : 'planned',
      start_date: nextDate || null,
    });
  };

  const handleToggleBlocker = (depId: string) => {
    const next = dependsOn.includes(depId)
      ? dependsOn.filter((id) => id !== depId)
      : [...dependsOn, depId];
    setDependsOn(next);
    autoSavePatch({ depends_on: next });
  };

  const handleNoteChange = (val: string) => {
    setNote(val);
    autoSavePatch({ note: val });
  };

  const handleHeaderCheckToggle = () => {
    if (mode === 'edit' && existingItem) {
      if (status === 'done') {
        reopenScopeItem(existingItem.id);
      } else {
        markScopeItemDone(existingItem.id);
      }
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setTitleWarning(true);
      titleInputRef.current?.focus();
      return;
    }
    const created = addScopeItem({
      id: draftId,
      project_id: projectId || fallbackProjectId,
      schedule_item_id: scheduleGroupId,
      trade_id: tradeId || fallbackTradeId,
      subcontractor_id: subcontractorId,
      title: cleanTitle,
      duration_days: parsedDuration,
      stage: startDate ? 'scheduled' : 'planned',
      start_date: startDate || null,
      depends_on: dependsOn,
      status: 'open',
      note: note.trim(),
      initialTasks: draftTasks,
      silentToast: true,
    });
    clearNewScopeDraft();
    markScopeItemDone(created.id);
    onClose();
  };

  const handleAddInlineTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTaskTitle.trim();
    if (!clean) return;

    if (mode === 'edit' && existingItem) {
      addTask({
        project_id: projectId,
        scope_item_id: existingItem.id,
        trade_id: tradeId,
        title: clean,
        waiting_on: newTaskWaiting,
        status: 'open',
        priority: newTaskPriority,
        location_tag: newTaskLocation,
        due_date: null,
        follow_up_date: null,
        note: '',
      });
    } else {
      const draftTask: DraftScopeTask = {
        id: makeTempId('task'),
        title: clean,
        waiting_on: newTaskWaiting,
        priority: newTaskPriority,
        location_tag: newTaskLocation,
        due_date: null,
        note: '',
      };
      setDraftTasks((prev) => [...prev, draftTask]);
    }

    setNewTaskTitle('');
    setNewTaskWaiting(false);
    setNewTaskPriority('medium');
    setNewTaskLocation(null);
  };

  const moveDraftTask = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= draftTasks.length) return;
    setDraftTasks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const updateDraftTask = (taskId: string, patch: Partial<DraftScopeTask>) => {
    setDraftTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
  };

  const removeDraftTask = (taskId: string) => {
    setDraftTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleDeleteOrDiscard = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (mode === 'edit' && existingItem) {
      deleteScopeItem(existingItem.id);
    } else {
      clearNewScopeDraft();
    }
    onClose();
  };

  const openEditTaskIds = openEditTasks.map((t) => t.id);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#f2f5f3] text-[#111a16] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scope-page-heading"
    >
      {/* STICKY TOP BAR */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#d1dad5] bg-white px-2 sm:px-4 dark:border-[#334155] dark:bg-[#1e293b]">
        <button
          type="button"
          onClick={() => commitAndClose('back')}
          aria-label="Save and go back"
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg px-2 text-[14px] font-bold text-[#111a16] transition-colors hover:bg-[#f2f5f3] dark:text-[#f8fafc] dark:hover:bg-[#0f172a]"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <h1
          id="scope-page-heading"
          className="truncate text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]"
        >
          {mode === 'new' ? 'New Scope Item' : 'Edit Scope Item'}
        </h1>

        <button
          type="button"
          onClick={handleHeaderCheckToggle}
          title={status === 'done' ? 'Reopen scope item' : 'Mark scope item complete'}
          aria-label={status === 'done' ? 'Reopen scope item' : 'Mark scope item complete'}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
            status === 'done'
              ? 'bg-[#80ad95] text-[#0c1d14] hover:bg-[#6d9b83]'
              : 'text-[#42524a] hover:bg-[#80ad95]/20 hover:text-[#2e6c4a] dark:text-[#94a3b8] dark:hover:text-[#80ad95]'
          }`}
        >
          <CheckCircle2 className="h-6 w-6" />
        </button>
      </header>

      {/* SCROLLABLE FULL-PAGE BODY */}
      <div className="flex-1 overflow-y-auto px-3 py-3 sm:px-4 sm:py-4">
        <div className="mx-auto max-w-2xl space-y-3.5 pb-6">
          {/* 1. TITLE + STATUS */}
          <section className="rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <label
              htmlFor="scope-title-input"
              className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]"
            >
              Scope Title
            </label>
            <input
              ref={titleInputRef}
              id="scope-title-input"
              type="text"
              autoFocus={mode === 'new'}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="e.g., Fireplace Brick Sides, Rough-in Electrical, Siding Patch Back..."
              className={`min-h-[44px] w-full rounded-lg border bg-[#f2f5f3] px-3 text-[17px] font-bold text-[#111a16] placeholder:font-normal placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:bg-[#0f172a] dark:text-[#f8fafc] ${
                titleWarning
                  ? 'border-[#dc2626] ring-2 ring-[#dc2626]/30'
                  : 'border-[#d1dad5] dark:border-[#334155]'
              }`}
            />
            {titleWarning && (
              <p className="mt-1 text-[12px] font-semibold text-[#dc2626] dark:text-red-400">
                Enter a title to save this scope item, or tap Discard below.
              </p>
            )}

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                Status
              </span>
              {status === 'done' ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#80ad95]/20 px-2.5 py-1 text-[12px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed
                  </span>
                  {existingItem && (
                    <button
                      type="button"
                      onClick={() => reopenScopeItem(existingItem.id)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#80ad95] px-2.5 text-[12px] font-bold text-[#2e6c4a] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:text-[#80ad95]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </button>
                  )}
                </div>
              ) : (
                <div
                  role="group"
                  aria-label="Scope item status"
                  className="inline-grid grid-cols-2 gap-0.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-0.5 dark:border-[#334155] dark:bg-[#0f172a]"
                >
                  <button
                    type="button"
                    onClick={() => handleStatusChange('open')}
                    className={`min-h-[34px] rounded-md px-3 text-[13px] font-bold transition-colors ${
                      status === 'open'
                        ? 'bg-[#111a16] text-white dark:bg-slate-600'
                        : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
                    }`}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('in_progress')}
                    className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-bold transition-colors ${
                      status === 'in_progress'
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        status === 'in_progress' ? 'bg-[#0c1d14]' : 'bg-[#80ad95]'
                      }`}
                    />
                    <span>In Progress</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 2. PROJECT + SCHEDULE GROUP (OPTIONAL) + TRADE & SUBCONTRACTOR */}
          <section className="space-y-3 rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            {/* Project Selector Pills */}
            <div>
              <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                Project
              </span>
              <div className="flex flex-wrap gap-1.5">
                {projects.map((p) => {
                  const active = p.id === projectId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProjectSelect(p.id)}
                      className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-[13px] font-bold transition-colors ${
                        active
                          ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                          : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]'
                      }`}
                    >
                      <span className="font-mono-tabular mr-1">{p.short_code}</span>
                      <span className="font-semibold opacity-90">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Schedule Group (Optional) Selector + Inline + New Group */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                  <FolderKanban className="h-3.5 w-3.5" />
                  <span>Schedule Group (Optional)</span>
                </span>
                <div className="flex items-center gap-2">
                  {scheduleGroupId && onOpenScheduleGroup && (
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'edit' && existingItem && title.trim()) {
                          updateScopeItem(existingItem.id, { title: title.trim() });
                        }
                        onOpenScheduleGroup(scheduleGroupId);
                      }}
                      className="text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                    >
                      Open Group →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowNewGroupInput((prev) => !prev)}
                    className="inline-flex items-center gap-0.5 rounded-md bg-[#80ad95]/20 px-2 py-0.5 text-[12px] font-bold text-[#2e6c4a] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:text-[#80ad95] dark:hover:text-[#0c1d14]"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>New Group</span>
                  </button>
                </div>
              </div>

              <select
                aria-label="Schedule Group"
                value={scheduleGroupId ?? ''}
                onChange={(e) => handleGroupChange(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                <option value="">None (Standalone)</option>
                {projectGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>

              {showNewGroupInput && (
                <form
                  onSubmit={handleCreateInlineGroup}
                  className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#80ad95] bg-[#f2f5f3] p-1.5 dark:bg-[#0f172a]"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newGroupTitle}
                    onChange={(e) => setNewGroupTitle(e.target.value)}
                    placeholder="Group name (e.g., Fireplace, Kitchen)..."
                    className="min-h-[38px] min-w-0 flex-1 rounded-md border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                  />
                  <button
                    type="submit"
                    disabled={!newGroupTitle.trim()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-md bg-[#80ad95] px-3 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                    <span>Create</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewGroupInput(false);
                      setNewGroupTitle('');
                    }}
                    aria-label="Cancel new group"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#42524a] hover:bg-white dark:text-[#94a3b8]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>

            {/* Tappable Trade & Subcontractor Row (auto ME badge if trade.is_self_performed) */}
            <div>
              <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                Trade &amp; Subcontractor
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className={`flex min-h-[54px] w-full items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors hover:border-[#80ad95] ${
                  selectedTrade?.is_self_performed
                    ? 'border-[#80ad95] bg-[#80ad95]/10 dark:bg-[#80ad95]/15'
                    : 'border-[#d1dad5] bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#0f172a]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: selectedTrade?.color ?? '#475569' }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                        {selectedTrade?.name ?? 'Select Trade'}
                      </span>
                      {selectedTrade?.is_self_performed && (
                        <span className="shrink-0 rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-wide text-[#0c1d14]">
                          ME
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                      {selectedSub
                        ? `${selectedSub.name}${
                            selectedSub.phone ? ` · ${selectedSub.phone}` : ''
                          }`
                        : selectedTrade?.is_self_performed
                        ? 'Self-performed (GC / ME)'
                        : 'Subcontractor: None / Unassigned'}
                    </div>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                  <span>Pick / Edit</span>
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            </div>
          </section>

          {/* 3. DURATION & START DATE */}
          <section className="space-y-3 rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                  Duration (Mon–Fri Business Days)
                </span>
                <span className="font-mono-tabular text-[12px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                  {formatDurationDetailed(parsedDuration)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESET_OPTIONS.map((opt) => {
                  const active = parsedDuration === opt.days;
                  return (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => handleDurationSet(opt.days)}
                      className={`font-mono-tabular min-h-[36px] rounded-lg border px-2.5 py-1 text-[13px] font-bold transition-colors ${
                        active
                          ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                          : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                  Custom:
                </span>
                <button
                  type="button"
                  onClick={() => handleDurationSet(Math.max(0.5, parsedDuration - 0.5))}
                  aria-label="Decrease duration by 0.5 days"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={durationInput}
                    onChange={(e) => handleDurationInputChange(e.target.value)}
                    aria-label="Custom duration in business days"
                    className="font-mono-tabular w-16 bg-transparent text-center text-[15px] font-bold text-[#111a16] focus:outline-none dark:text-[#f8fafc]"
                  />
                  <span className="text-[12px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                    days
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDurationSet(parsedDuration + 0.5)}
                  aria-label="Increase duration by 0.5 days"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-t border-[#d1dad5] pt-3 dark:border-[#334155]">
              <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                Start Date
              </span>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStartDateChange('')}
                  className={`min-h-[34px] rounded-lg border px-2.5 text-[12px] font-bold transition-colors ${
                    !startDate
                      ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                      : 'border-[#d1dad5] bg-[#f2f5f3] text-[#42524a] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]'
                  }`}
                >
                  Planned (No Date)
                </button>
                {[
                  { label: 'Today', value: today },
                  { label: 'Tomorrow', value: tomorrow },
                  { label: 'Next Mon', value: nextMonday },
                  { label: '+1 wk', value: plusOneWeek },
                  { label: '+2 wk', value: plusTwoWeeks },
                ].map((chip) => {
                  const active = startDate === chip.value;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleStartDateChange(chip.value)}
                      className={`min-h-[34px] rounded-lg border px-2.5 text-[12px] font-bold transition-colors ${
                        active
                          ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                          : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center gap-2">
                <div className="flex min-h-[42px] flex-1 items-center gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  <Calendar className="h-4 w-4 shrink-0 text-[#42524a] dark:text-[#94a3b8]" />
                  <input
                    type="date"
                    aria-label="Start date"
                    value={startDate}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className="font-mono-tabular min-w-0 flex-1 bg-transparent text-[14px] font-semibold text-[#111a16] focus:outline-none dark:text-[#f8fafc]"
                  />
                  {startDate && (
                    <button
                      type="button"
                      onClick={() => handleStartDateChange('')}
                      aria-label="Clear start date"
                      className="rounded p-1 text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="font-mono-tabular mt-2 rounded-lg bg-[#80ad95]/15 px-3 py-2 text-[13px] font-bold text-[#2e6c4a] dark:bg-[#80ad95]/20 dark:text-[#80ad95]">
                {summaryLine}
              </div>
            </div>
          </section>

          {/* 4. INLINE TASK QUEUE (BOTH NEW & EDIT) */}
          <section className="rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  Task Queue ({mode === 'edit' ? openEditTasks.length : draftTasks.length})
                </h2>
                <p className="text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                  Only task #1 surfaces on Next / Waiting until checked off.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleAddInlineTask}
              className="mb-2.5 space-y-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-2 dark:border-[#334155] dark:bg-[#0f172a]"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add mini-task (quote, sample, field step, permit)..."
                  className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
                <button
                  type="submit"
                  disabled={!newTaskTitle.trim()}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-[#80ad95] px-3 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4 stroke-[2.75]" />
                  <span>Add</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-md border border-[#d1dad5] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1e293b]">
                  <button
                    type="button"
                    onClick={() => setNewTaskWaiting(false)}
                    className={`min-h-[28px] rounded px-2 text-[11px] font-bold ${
                      !newTaskWaiting
                        ? 'bg-[#80ad95] text-[#0c1d14]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    My Turn
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTaskWaiting(true)}
                    className={`min-h-[28px] rounded px-2 text-[11px] font-bold ${
                      newTaskWaiting
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    Waiting
                  </button>
                </div>

                <div className="inline-flex rounded-md border border-[#d1dad5] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1e293b]">
                  <button
                    type="button"
                    onClick={() =>
                      setNewTaskLocation((prev) => (prev === 'site' ? null : 'site'))
                    }
                    className={`inline-flex min-h-[28px] items-center gap-0.5 rounded px-2 text-[11px] font-bold ${
                      newTaskLocation === 'site'
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <MapPin className="h-3 w-3" />
                    Site
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewTaskLocation((prev) => (prev === 'office' ? null : 'office'))
                    }
                    className={`inline-flex min-h-[28px] items-center gap-0.5 rounded px-2 text-[11px] font-bold ${
                      newTaskLocation === 'office'
                        ? 'bg-[#e0f2fe] text-[#075985]'
                        : 'text-[#42524a] dark:text-[#94a3b8]'
                    }`}
                  >
                    <Phone className="h-3 w-3" />
                    Office
                  </button>
                </div>

                <div className="inline-flex rounded-md border border-[#d1dad5] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1e293b]">
                  {(['high', 'medium', 'low'] as const).map((prio) => (
                    <button
                      key={prio}
                      type="button"
                      onClick={() => setNewTaskPriority(prio)}
                      className={`min-h-[28px] rounded px-2 text-[11px] font-bold ${
                        newTaskPriority === prio
                          ? prio === 'high'
                            ? 'bg-[#dc2626] text-white'
                            : prio === 'medium'
                            ? 'bg-[#80ad95] text-[#0c1d14]'
                            : 'bg-[#42524a] text-white dark:bg-slate-600'
                          : 'text-[#42524a] dark:text-[#94a3b8]'
                      }`}
                    >
                      {prio === 'high' ? 'High' : prio === 'medium' ? 'Med' : 'Low'}
                    </button>
                  ))}
                </div>
              </div>
            </form>

            {mode === 'edit' && (
              <>
                {openEditTasks.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#d1dad5] px-3 py-4 text-center text-[13px] text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]">
                    No open tasks queued for this scope.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {openEditTasks.map((task, idx) => {
                      const isFirst = idx === 0;
                      return (
                        <div
                          key={task.id}
                          className={`rounded-lg border p-2 ${
                            isFirst
                              ? 'border-[#80ad95] bg-[#80ad95]/10 dark:bg-[#80ad95]/15'
                              : 'border-[#d1dad5] bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#0f172a]'
                          }`}
                        >
                          <div className="flex items-start gap-1.5">
                            {/* Left Edge: 40x40 Check-Circle */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                completeTask(task.id);
                              }}
                              aria-label={`Complete task "${task.title}"`}
                              className="group/chk flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#80ad95]/15 active:scale-95"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#80ad95] bg-white text-transparent transition-colors group-hover/chk:bg-[#80ad95] group-hover/chk:text-[#0c1d14] dark:bg-[#1e293b]">
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                              </span>
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`font-mono-tabular rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    isFirst
                                      ? 'bg-[#80ad95] text-[#0c1d14]'
                                      : 'bg-white text-[#42524a] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                                  }`}
                                >
                                  {isFirst ? '#1 Active' : `#${idx + 1}`}
                                </span>
                                <PriorityBadge priority={task.priority} />
                                <LocationChip
                                  locationTag={task.location_tag}
                                  onCycle={() =>
                                    setTaskLocationTag(
                                      task.id,
                                      nextLocationTag(task.location_tag)
                                    )
                                  }
                                  showEmptyTrigger
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleTaskWaiting(task.id, !task.waiting_on)
                                  }
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                    task.waiting_on
                                      ? 'bg-amber-500/20 text-[#92400e] dark:text-amber-300'
                                      : 'bg-white text-[#42524a] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                                  }`}
                                >
                                  {task.waiting_on ? (
                                    <>
                                      <Clock className="h-3 w-3" />
                                      Waiting
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3 w-3" />
                                      My Turn
                                    </>
                                  )}
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => onEditTask?.(task)}
                                className="mt-1 block w-full text-left text-[15px] font-semibold leading-snug text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]"
                              >
                                {task.title}
                              </button>

                              <div className="mt-1 flex items-center gap-2">
                                {!isFirst && (
                                  <button
                                    type="button"
                                    onClick={() => promoteTaskToFront(task.id)}
                                    className="inline-flex items-center gap-1 text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                                  >
                                    <Star className="h-3 w-3" />
                                    Make #1
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteTask(task.id)}
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#42524a] hover:text-[#dc2626] dark:text-[#94a3b8] dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Remove
                                </button>
                              </div>
                            </div>

                            {/* Right Edge: Stacked Up/Down Reorder Controls */}
                            <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5 pt-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  reorderChildTask(task.id, 'up', openEditTaskIds);
                                }}
                                aria-label={`Move "${task.title}" up`}
                                className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === openEditTasks.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  reorderChildTask(task.id, 'down', openEditTaskIds);
                                }}
                                aria-label={`Move "${task.title}" down`}
                                className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {doneEditTasks.length > 0 && (
                  <div className="mt-2.5 space-y-1 border-t border-[#d1dad5] pt-2 dark:border-[#334155]">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                      Completed Tasks ({doneEditTasks.length})
                    </span>
                    {doneEditTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-md bg-[#f2f5f3] px-2.5 py-1.5 text-[13px] dark:bg-[#0f172a]"
                      >
                        <span className="truncate text-[#42524a] line-through dark:text-[#94a3b8]">
                          {task.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => reopenTask(task.id)}
                          className="shrink-0 text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                        >
                          Reopen
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {mode === 'new' && (
              <>
                {draftTasks.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#d1dad5] px-3 py-4 text-center text-[13px] text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]">
                    Add mini-tasks above — they will save together with this scope item.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {draftTasks.map((task, idx) => {
                      const isFirst = idx === 0;
                      return (
                        <div
                          key={task.id}
                          className={`rounded-lg border p-2 ${
                            isFirst
                              ? 'border-[#80ad95] bg-[#80ad95]/10 dark:bg-[#80ad95]/15'
                              : 'border-[#d1dad5] bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#0f172a]'
                          }`}
                        >
                          <div className="flex items-start gap-1.5">
                            {/* Left Edge: Subtle Draft Check-Circle Placeholder for Consistent Alignment */}
                            <div
                              aria-hidden="true"
                              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center"
                            >
                              <span className="h-6 w-6 rounded-full border-2 border-dashed border-[#80ad95]/70 bg-white/70 dark:bg-[#1e293b]/70" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`font-mono-tabular rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    isFirst
                                      ? 'bg-[#80ad95] text-[#0c1d14]'
                                      : 'bg-white text-[#42524a] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                                  }`}
                                >
                                  {isFirst ? '#1 Active' : `#${idx + 1}`}
                                </span>
                                <PriorityBadge priority={task.priority} />
                                <LocationChip
                                  locationTag={task.location_tag}
                                  onCycle={() =>
                                    updateDraftTask(task.id, {
                                      location_tag: nextLocationTag(task.location_tag),
                                    })
                                  }
                                  showEmptyTrigger
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraftTask(task.id, {
                                      waiting_on: !task.waiting_on,
                                    })
                                  }
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                    task.waiting_on
                                      ? 'bg-amber-500/20 text-[#92400e] dark:text-amber-300'
                                      : 'bg-white text-[#42524a] dark:bg-[#1e293b] dark:text-[#94a3b8]'
                                  }`}
                                >
                                  {task.waiting_on ? (
                                    <>
                                      <Clock className="h-3 w-3" />
                                      Waiting
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3 w-3" />
                                      My Turn
                                    </>
                                  )}
                                </button>
                              </div>
                              <p className="mt-1 text-[15px] font-semibold leading-snug text-[#111a16] dark:text-[#f8fafc]">
                                {task.title}
                              </p>
                              <div className="mt-1 flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => removeDraftTask(task.id)}
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#42524a] hover:text-[#dc2626] dark:text-[#94a3b8] dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Remove
                                </button>
                              </div>
                            </div>

                            {/* Right Edge: Stacked Up/Down Reorder Controls */}
                            <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5 pt-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveDraftTask(idx, 'up');
                                }}
                                aria-label={`Move "${task.title}" up`}
                                className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draftTasks.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveDraftTask(idx, 'down');
                                }}
                                aria-label={`Move "${task.title}" down`}
                                className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>

          {/* 5. DEPENDENCIES & DOWNSTREAM BLOCKING IMPACT */}
          <section className="space-y-3 rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                Dependencies
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {depEval.hasDependencies && (
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[12px] font-bold ${
                      depEval.hasConflict
                        ? 'border border-amber-500/60 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                        : depEval.isBlocked
                        ? 'border border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200'
                        : 'bg-[#80ad95]/20 text-[#2e6c4a] dark:text-[#80ad95]'
                    }`}
                  >
                    {depEval.hasConflict ? (
                      <>
                        <AlertTriangle className="h-3 w-3" />
                        Conflict
                      </>
                    ) : depEval.isBlocked ? (
                      <>
                        <Lock className="h-3 w-3" />
                        Blocked ({depEval.openBlockers.length})
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        Ready
                      </>
                    )}
                  </span>
                )}

                {blockingItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowBlockingList((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded border border-[#fb923c] bg-[#ffedd5] px-2 py-0.5 text-[12px] font-bold text-[#9a3412] transition-colors hover:bg-[#fed7aa] dark:border-orange-500/40 dark:bg-orange-500/20 dark:text-orange-300"
                  >
                    <Flag className="h-3 w-3 shrink-0" />
                    <span>
                      Blocks {blockingItems.length} item{blockingItems.length === 1 ? '' : 's'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {showBlockingList && blockingItems.length > 0 && (
              <div className="rounded-lg border border-[#fb923c]/70 bg-[#ffedd5]/50 p-2.5 dark:border-orange-500/35 dark:bg-orange-500/10">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[#9a3412] dark:text-orange-300">
                    Waiting on this scope ({blockingItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowBlockingList(false)}
                    className="rounded p-0.5 text-[#9a3412] dark:text-orange-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  {blockingItems.map((downstream) => {
                    const proj = projectMap.get(downstream.project_id);
                    return (
                      <button
                        key={downstream.id}
                        type="button"
                        onClick={() => {
                          setShowBlockingList(false);
                          onOpenScopeItem(downstream.id);
                        }}
                        className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-md bg-white px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-[#f2f5f3] dark:bg-[#1e293b] dark:hover:bg-[#0f172a]"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-mono-tabular mr-1.5 rounded bg-[#e8eeea] px-1 py-0.5 text-[11px] font-bold text-[#111a16] dark:bg-[#0f172a] dark:text-slate-200">
                            {proj?.short_code ?? '—'}
                          </span>
                          <span className="font-semibold text-[#111a16] dark:text-[#f8fafc]">
                            {downstream.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] font-bold text-[#42524a] dark:text-[#94a3b8]">
                          {downstream.status === 'in_progress'
                            ? 'IN PROG'
                            : downstream.start_date
                            ? formatWeekdayMonthDay(downstream.start_date)
                            : 'Planned'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {depEval.conflictReasons.length > 0 && (
              <div className="rounded-lg border border-amber-400/60 bg-amber-50 px-2.5 py-2 text-[12px] font-medium text-[#92400e] dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
                {depEval.conflictReasons.map((reason, idx) => (
                  <p key={idx}>{reason}</p>
                ))}
              </div>
            )}

            <div>
              <span className="mb-1.5 block text-[12px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                Blocked By (Same Project Scopes)
              </span>
              {sameProjectCandidates.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#d1dad5] px-3 py-3 text-center text-[13px] text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]">
                  No other scope items in this project yet.
                </p>
              ) : (
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  {sameProjectCandidates.map((cand) => {
                    const checked = dependsOn.includes(cand.id);
                    return (
                      <label
                        key={cand.id}
                        className="flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-[13px] hover:bg-white dark:hover:bg-[#1e293b]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleBlocker(cand.id)}
                            className="h-4 w-4 shrink-0 rounded accent-[#80ad95]"
                          />
                          <span
                            className={`truncate font-medium ${
                              cand.status === 'done'
                                ? 'text-[#42524a] line-through dark:text-slate-500'
                                : 'text-[#111a16] dark:text-slate-200'
                            }`}
                          >
                            {formatScopeTitleWithStatus(cand)}
                          </span>
                        </span>
                        <span className="font-mono-tabular shrink-0 text-[11px] font-semibold text-[#42524a] dark:text-[#94a3b8]">
                          {cand.status === 'done'
                            ? 'Done'
                            : cand.start_date
                            ? formatDurationLabel(cand.duration_days)
                            : 'Planned'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 6. LINKED DOCUMENTS (Edit Mode) */}
          {mode === 'edit' && existingItem && (
            <section className="rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  <Paperclip className="h-4 w-4" />
                  <span>Linked Docs ({linkedDocs.length})</span>
                </h2>
                {linkableDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowLinkDocSelect((prev) => !prev)}
                    className="text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                  >
                    {showLinkDocSelect ? 'Hide' : '+ Link Existing Doc'}
                  </button>
                )}
              </div>

              {showLinkDocSelect && linkableDocs.length > 0 && (
                <div className="mb-2 space-y-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  {linkableDocs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        linkDocumentToScopeItem(doc.id, existingItem.id);
                        setShowLinkDocSelect(false);
                      }}
                      className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[13px] font-medium text-[#111a16] hover:bg-white dark:text-slate-200 dark:hover:bg-[#1e293b]"
                    >
                      <span className="truncate">{doc.title}</span>
                      <span className="shrink-0 text-[11px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                        Link
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {linkedDocs.length === 0 ? (
                <p className="text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                  No proposals or specs linked to this scope yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {linkedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 py-2 dark:border-[#334155] dark:bg-[#0f172a]"
                    >
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{doc.title}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => linkDocumentToScopeItem(doc.id, null)}
                        className="shrink-0 text-[12px] font-semibold text-[#42524a] hover:text-[#dc2626] dark:text-[#94a3b8]"
                      >
                        Unlink
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 7. SCOPE NOTE */}
          <section className="rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <label
              htmlFor="scope-note-input"
              className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]"
            >
              Scope Note
            </label>
            <textarea
              id="scope-note-input"
              rows={3}
              value={note}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder="Crew access, material staging, inspection prerequisites..."
              className="w-full rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 py-2 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
          </section>

          {/* 8. SUBTLE DELETE / DISCARD AT VERY BOTTOM */}
          <div className="flex items-center justify-center pt-2">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 dark:border-red-500/40 dark:bg-red-500/10">
                <span className="text-[13px] font-semibold text-[#b91c1c] dark:text-red-300">
                  {mode === 'edit' ? 'Delete this scope item?' : 'Discard this new draft?'}
                </span>
                <button
                  type="button"
                  onClick={handleDeleteOrDiscard}
                  className="min-h-[36px] rounded-lg bg-[#dc2626] px-3 text-[13px] font-bold text-white hover:bg-red-700"
                >
                  {mode === 'edit' ? 'Yes, Delete' : 'Yes, Discard'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[36px] rounded-lg border border-[#d1dad5] bg-white px-3 text-[13px] font-semibold text-[#42524a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-[#dc2626]/85 transition-colors hover:bg-red-500/10 hover:text-[#dc2626] dark:text-red-400/85 dark:hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
                <span>{mode === 'edit' ? 'Delete Scope Item' : 'Discard Draft'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* STICKY BOTTOM BAR */}
      <footer className="sticky bottom-0 z-20 shrink-0 border-t border-[#d1dad5] bg-white px-3 py-2.5 pb-safe sm:px-4 dark:border-[#334155] dark:bg-[#1e293b]">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={() => commitAndClose('save')}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#80ad95] px-4 text-[16px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] active:scale-[0.99]"
          >
            <Check className="h-5 w-5 stroke-[2.75]" />
            <span>Save Item &amp; Close</span>
          </button>
        </div>
      </footer>

      <TradeSubPickerOverlay
        isOpen={pickerOpen}
        selectedTradeId={tradeId}
        selectedSubcontractorId={subcontractorId}
        onChange={handleTradeSubChange}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};
