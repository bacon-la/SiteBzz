import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PROJECTS,
  DEFAULT_TRADES,
  createSampleDocuments,
  createSampleScheduleItems,
  createSampleTasks,
} from '../data/defaults';
import {
  DEFAULT_SORT_PREFS,
  DOC_TYPES,
  DocType,
  ExportPayload,
  LocationTag,
  OwnerType,
  Project,
  ProjectDocument,
  ScheduleItem,
  ScheduleStage,
  ScheduleStatus,
  SortMode,
  SortPrefs,
  SortTabKey,
  TaskItem,
  TaskPriority,
  TaskStatus,
  ThemeMode,
  Trade,
} from '../types';
import { formatShortDate, getTodayString } from '../utils/dates';
import { sanitizeExternalUrl } from '../utils/url';

const STORAGE_KEYS = {
  PROJECTS: 'siterun_projects',
  TRADES: 'siterun_trades',
  SCHEDULE_ITEMS: 'sitebzz_schedule_items',
  TASKS: 'sitebzz_tasks',
  DOCUMENTS: 'siterun_documents',
  THEME: 'siterun_theme',
  SORT_PREFS: 'sitebzz_sort_prefs',
  LEGACY_ITEMS: 'siterun_items',
  LEGACY_BACKUP: 'sitebzz_legacy_items_backup',
  INITIALIZED_V2: 'sitebzz_initialized_v2',
} as const;

export interface ToastNotice {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

export type AddTaskInput = Omit<
  TaskItem,
  | 'id'
  | 'created_at'
  | 'status_updated_at'
  | 'sort_order'
  | 'list_order'
  | 'priority'
  | 'due_date'
  | 'location_tag'
> & {
  priority?: TaskPriority;
  due_date?: string | null;
  location_tag?: LocationTag;
};

interface StoreContextValue {
  projects: Project[];
  trades: Trade[];
  scheduleItems: ScheduleItem[];
  tasks: TaskItem[];
  documents: ProjectDocument[];
  theme: ThemeMode;
  sortPrefs: SortPrefs;
  toast: ToastNotice | null;
  hasLegacyBackup: boolean;
  getLegacyBackupRaw: () => string | null;
  dismissToast: () => void;
  setTheme: (mode: ThemeMode) => void;
  setSortPref: (tab: SortTabKey, mode: SortMode) => void;

  // Schedule Item CRUD & workflow
  addScheduleItem: (
    data: Omit<ScheduleItem, 'id' | 'created_at' | 'updated_at' | 'sort_order'>
  ) => ScheduleItem;
  updateScheduleItem: (
    id: string,
    patch: Partial<Omit<ScheduleItem, 'id' | 'created_at'>>
  ) => void;
  deleteScheduleItem: (id: string) => void;
  markScheduleItemDone: (id: string) => void;
  reopenScheduleItem: (id: string) => void;
  setScheduleItemStartDate: (id: string, date: string | null) => void;
  reorderScheduleItem: (id: string, direction: 'up' | 'down', visibleIds: string[]) => void;

  // Task CRUD & queue workflow
  addTask: (data: AddTaskInput) => TaskItem;
  updateTask: (id: string, patch: Partial<Omit<TaskItem, 'id' | 'created_at'>>) => void;
  deleteTask: (id: string) => void;
  completeTask: (id: string) => void;
  reopenTask: (id: string) => void;
  toggleTaskWaiting: (id: string, waitingOn: boolean, updatedNote?: string) => void;
  setTaskLocationTag: (id: string, locationTag: LocationTag) => void;
  snoozeTask: (id: string, followUpDate: string | null, noteAppend?: string) => void;
  promoteRadarTaskToNext: (id: string) => void;
  convertRadarTaskToScheduleItem: (id: string) => ScheduleItem | null;
  reorderChildTask: (taskId: string, direction: 'up' | 'down', siblingIds: string[]) => void;
  promoteTaskToFront: (taskId: string) => void;
  reorderTaskInTab: (
    tab: SortTabKey,
    taskId: string,
    direction: 'up' | 'down',
    visibleOrderedIds: string[]
  ) => void;

  // Document CRUD
  addDocument: (
    data: Omit<ProjectDocument, 'id' | 'updated_at'>
  ) => ProjectDocument | null;
  updateDocument: (
    id: string,
    patch: Partial<Omit<ProjectDocument, 'id'>>
  ) => boolean;
  deleteDocument: (id: string) => void;
  linkDocumentToScheduleItem: (docId: string, scheduleItemId: string | null) => void;

  // Project CRUD
  addProject: (name: string, shortCode: string) => void;
  updateProject: (id: string, name: string, shortCode: string) => void;
  deleteProject: (id: string) => { ok: boolean; error?: string };

  // Trade CRUD
  addTrade: (name: string, color: string) => void;
  updateTrade: (id: string, name: string, color: string) => void;
  deleteTrade: (id: string) => { ok: boolean; error?: string };

  // Backup / Reset
  exportJson: () => ExportPayload;
  importJson: (raw: unknown) => { ok: boolean; error?: string };
  clearSampleData: () => void;
  reloadSampleData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readStoredArray<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function normalizeSortPrefs(raw: unknown): SortPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SORT_PREFS };
  const obj = raw as Record<string, unknown>;
  return {
    next: obj.next === 'manual' ? 'manual' : 'auto',
    waiting: obj.waiting === 'manual' ? 'manual' : 'auto',
    radar: obj.radar === 'manual' ? 'manual' : 'auto',
  };
}

function readStoredSortPrefs(): SortPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SORT_PREFS);
    if (!raw) return { ...DEFAULT_SORT_PREFS };
    return normalizeSortPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SORT_PREFS };
  }
}

function normalizeDuration(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.max(0.5, Math.round(num * 2) / 2);
}

function normalizePriority(val: unknown): TaskPriority {
  if (val === 'high' || val === 'low' || val === 'medium') return val;
  return 'medium';
}

function normalizeLocationTag(val: unknown): LocationTag {
  if (val === 'site' || val === 'office') return val;
  return null;
}

function normalizeProjects(raw: unknown[] | null): Project[] {
  if (!Array.isArray(raw)) return DEFAULT_PROJECTS;
  const cleaned: Project[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('proj');
    const name =
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim()
        : `Project ${idx + 1}`;
    const shortCode =
      typeof obj.short_code === 'string' && obj.short_code.trim()
        ? obj.short_code.trim().toUpperCase().slice(0, 6)
        : `P${idx + 1}`;
    cleaned.push({ id, name, short_code: shortCode });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_PROJECTS;
}

function normalizeTrades(raw: unknown[] | null): Trade[] {
  if (!Array.isArray(raw)) return DEFAULT_TRADES;
  const cleaned: Trade[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('trade');
    const name =
      typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : `Trade ${idx + 1}`;
    const color =
      typeof obj.color === 'string' && obj.color.trim() ? obj.color.trim() : '#475569';
    cleaned.push({ id, name, color });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_TRADES;
}

function normalizeScheduleItems(
  raw: unknown[] | null,
  projects: Project[],
  trades: Trade[]
): ScheduleItem[] {
  if (!Array.isArray(raw)) return [];
  const fallbackProjectId = projects[0]?.id ?? DEFAULT_PROJECTS[0].id;
  const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
  const nowIso = new Date().toISOString();

  const cleaned: ScheduleItem[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('sched');
    const rawDate =
      typeof obj.start_date === 'string' && DATE_PATTERN.test(obj.start_date)
        ? obj.start_date
        : null;
    const stage: ScheduleStage = rawDate ? 'scheduled' : 'planned';
    const ownerType: OwnerType = obj.owner_type === 'me' ? 'me' : 'sub';
    const status: ScheduleStatus = obj.status === 'done' ? 'done' : 'open';
    const dependsOn = Array.isArray(obj.depends_on)
      ? obj.depends_on.filter((dep): dep is string => typeof dep === 'string' && dep !== id)
      : [];

    cleaned.push({
      id,
      project_id:
        typeof obj.project_id === 'string' && obj.project_id.trim()
          ? obj.project_id
          : fallbackProjectId,
      trade_id:
        typeof obj.trade_id === 'string' && obj.trade_id.trim()
          ? obj.trade_id
          : fallbackTradeId,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : 'Untitled Scope',
      owner_type: ownerType,
      duration_days: normalizeDuration(obj.duration_days),
      sort_order:
        typeof obj.sort_order === 'number' && Number.isFinite(obj.sort_order)
          ? obj.sort_order
          : idx + 1,
      stage,
      start_date: stage === 'scheduled' ? rawDate : null,
      depends_on: dependsOn,
      status,
      note: typeof obj.note === 'string' ? obj.note : '',
      created_at:
        typeof obj.created_at === 'string' && obj.created_at ? obj.created_at : nowIso,
      updated_at:
        typeof obj.updated_at === 'string' && obj.updated_at ? obj.updated_at : nowIso,
    });
  }

  const validIds = new Set(cleaned.map((s) => s.id));
  return cleaned.map((s) => ({
    ...s,
    depends_on: s.depends_on.filter((depId) => validIds.has(depId)),
  }));
}

function normalizeTasks(
  raw: unknown[] | null,
  projects: Project[],
  validScheduleIds: Set<string>
): TaskItem[] {
  if (!Array.isArray(raw)) return [];
  const fallbackProjectId = projects[0]?.id ?? DEFAULT_PROJECTS[0].id;
  const nowIso = new Date().toISOString();

  const cleaned: TaskItem[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('task');
    const rawScheduleId =
      typeof obj.schedule_item_id === 'string' && obj.schedule_item_id.trim()
        ? obj.schedule_item_id
        : null;
    const scheduleItemId =
      rawScheduleId && validScheduleIds.has(rawScheduleId) ? rawScheduleId : null;
    const status: TaskStatus =
      obj.status === 'radar' ? 'radar' : obj.status === 'done' ? 'done' : 'open';
    const followUpDate =
      typeof obj.follow_up_date === 'string' && DATE_PATTERN.test(obj.follow_up_date)
        ? obj.follow_up_date
        : null;
    const dueDate =
      typeof obj.due_date === 'string' && DATE_PATTERN.test(obj.due_date)
        ? obj.due_date
        : null;
    const sortOrder =
      typeof obj.sort_order === 'number' && Number.isFinite(obj.sort_order)
        ? obj.sort_order
        : idx + 1;
    const listOrder =
      typeof obj.list_order === 'number' && Number.isFinite(obj.list_order)
        ? obj.list_order
        : (idx + 1) * 10;

    cleaned.push({
      id,
      project_id:
        typeof obj.project_id === 'string' && obj.project_id.trim()
          ? obj.project_id
          : fallbackProjectId,
      schedule_item_id: scheduleItemId,
      trade_id:
        typeof obj.trade_id === 'string' && obj.trade_id.trim() ? obj.trade_id : null,
      title:
        typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Untitled Task',
      sort_order: sortOrder,
      list_order: listOrder,
      priority: normalizePriority(obj.priority),
      due_date: dueDate,
      location_tag: normalizeLocationTag(obj.location_tag),
      waiting_on: Boolean(obj.waiting_on),
      status,
      follow_up_date: followUpDate,
      note: typeof obj.note === 'string' ? obj.note : '',
      created_at:
        typeof obj.created_at === 'string' && obj.created_at ? obj.created_at : nowIso,
      status_updated_at:
        typeof obj.status_updated_at === 'string' && obj.status_updated_at
          ? obj.status_updated_at
          : nowIso,
    });
  }
  return cleaned;
}

function normalizeDocuments(
  raw: unknown[] | null,
  projects: Project[],
  trades: Trade[],
  validScheduleIds: Set<string>,
  taskMap: Map<string, TaskItem>
): ProjectDocument[] {
  if (!Array.isArray(raw)) return [];
  const fallbackProjectId = projects[0]?.id ?? DEFAULT_PROJECTS[0].id;
  const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
  const nowIso = new Date().toISOString();

  const cleaned: ProjectDocument[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const safeUrl = sanitizeExternalUrl(String(obj.url ?? ''));
    if (!safeUrl) continue;

    const docType: DocType = DOC_TYPES.includes(obj.doc_type as DocType)
      ? (obj.doc_type as DocType)
      : 'Other';

    let scheduleItemId: string | null =
      typeof obj.schedule_item_id === 'string' && validScheduleIds.has(obj.schedule_item_id)
        ? obj.schedule_item_id
        : null;
    let taskId: string | null =
      typeof obj.task_id === 'string' && taskMap.has(obj.task_id) ? obj.task_id : null;

    if (!scheduleItemId && !taskId && typeof obj.item_id === 'string' && obj.item_id.trim()) {
      if (validScheduleIds.has(obj.item_id)) {
        scheduleItemId = obj.item_id;
      } else if (taskMap.has(obj.item_id)) {
        taskId = obj.item_id;
        const linkedTask = taskMap.get(obj.item_id);
        if (linkedTask?.schedule_item_id && validScheduleIds.has(linkedTask.schedule_item_id)) {
          scheduleItemId = linkedTask.schedule_item_id;
        }
      }
    }

    cleaned.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('doc'),
      project_id:
        typeof obj.project_id === 'string' && obj.project_id.trim()
          ? obj.project_id
          : fallbackProjectId,
      trade_id:
        typeof obj.trade_id === 'string' && obj.trade_id.trim()
          ? obj.trade_id
          : fallbackTradeId,
      schedule_item_id: scheduleItemId,
      task_id: taskId,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : 'Untitled Document',
      doc_type: docType,
      url: safeUrl,
      note: typeof obj.note === 'string' ? obj.note : '',
      updated_at:
        typeof obj.updated_at === 'string' && obj.updated_at ? obj.updated_at : nowIso,
    });
  }
  return cleaned;
}

function migrateLegacyItemsPayload(
  rawLegacyItems: unknown[],
  projects: Project[],
  trades: Trade[],
  rawDocuments: unknown[] | null
): {
  scheduleItems: ScheduleItem[];
  tasks: TaskItem[];
  documents: ProjectDocument[];
} {
  const fallbackProjectId = projects[0]?.id ?? DEFAULT_PROJECTS[0].id;
  const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
  const nowIso = new Date().toISOString();

  interface ParsedLegacy {
    id: string;
    project_id: string;
    trade_id: string;
    title: string;
    status: string;
    stage: string;
    scheduled_date: string | null;
    sort_order: number;
    depends_on: string[];
    note: string;
    created_at: string;
    status_updated_at: string;
  }

  const parsed: ParsedLegacy[] = [];
  for (let idx = 0; idx < rawLegacyItems.length; idx++) {
    const entry = rawLegacyItems[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('item');
    const rawDate =
      typeof obj.scheduled_date === 'string' && DATE_PATTERN.test(obj.scheduled_date)
        ? obj.scheduled_date
        : null;
    const stageStr =
      obj.stage === 'planned' || obj.stage === 'scheduled'
        ? obj.stage
        : rawDate
        ? 'scheduled'
        : 'none';

    parsed.push({
      id,
      project_id:
        typeof obj.project_id === 'string' && obj.project_id.trim()
          ? obj.project_id
          : fallbackProjectId,
      trade_id:
        typeof obj.trade_id === 'string' && obj.trade_id.trim()
          ? obj.trade_id
          : fallbackTradeId,
      title:
        typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Untitled Item',
      status: typeof obj.status === 'string' ? obj.status : 'Action',
      stage: stageStr,
      scheduled_date: rawDate,
      sort_order:
        typeof obj.sort_order === 'number' && Number.isFinite(obj.sort_order)
          ? obj.sort_order
          : idx + 1,
      depends_on: Array.isArray(obj.depends_on)
        ? obj.depends_on.filter((d): d is string => typeof d === 'string' && d !== id)
        : [],
      note: typeof obj.note === 'string' ? obj.note : '',
      created_at:
        typeof obj.created_at === 'string' && obj.created_at ? obj.created_at : nowIso,
      status_updated_at:
        typeof obj.status_updated_at === 'string' && obj.status_updated_at
          ? obj.status_updated_at
          : nowIso,
    });
  }

  const scheduleSource = parsed.filter((p) => p.stage === 'planned' || p.stage === 'scheduled');
  const taskSource = parsed.filter((p) => p.stage !== 'planned' && p.stage !== 'scheduled');

  const scheduleIdSet = new Set(scheduleSource.map((s) => s.id));

  const taskParentFromDep = new Map<string, string>();
  for (const sched of scheduleSource) {
    for (const depId of sched.depends_on) {
      if (!scheduleIdSet.has(depId) && !taskParentFromDep.has(depId)) {
        taskParentFromDep.set(depId, sched.id);
      }
    }
  }

  const scheduleItems: ScheduleItem[] = scheduleSource.map((old) => {
    const startDate = old.scheduled_date;
    return {
      id: old.id,
      project_id: old.project_id,
      trade_id: old.trade_id,
      title: old.title,
      owner_type: 'sub',
      duration_days: 1,
      sort_order: old.sort_order,
      stage: startDate ? 'scheduled' : 'planned',
      start_date: startDate,
      depends_on: old.depends_on.filter((depId) => scheduleIdSet.has(depId)),
      status: old.status === 'Done' ? 'done' : 'open',
      note: old.note,
      created_at: old.created_at,
      updated_at: old.status_updated_at || old.created_at,
    };
  });

  const tasks: TaskItem[] = taskSource.map((old, idx) => {
    const status: TaskStatus =
      old.status === 'Radar' ? 'radar' : old.status === 'Done' ? 'done' : 'open';
    const waitingOn = old.status === 'Waiting';
    return {
      id: old.id,
      project_id: old.project_id,
      schedule_item_id: taskParentFromDep.get(old.id) ?? null,
      trade_id: old.trade_id,
      title: old.title,
      sort_order: old.sort_order,
      list_order: (idx + 1) * 10,
      priority: 'medium',
      due_date: null,
      location_tag: null,
      waiting_on: waitingOn,
      status,
      follow_up_date: null,
      note: old.note,
      created_at: old.created_at,
      status_updated_at: old.status_updated_at || old.created_at,
    };
  });

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const documents = normalizeDocuments(
    rawDocuments,
    projects,
    trades,
    scheduleIdSet,
    taskMap
  );

  return { scheduleItems, tasks, documents };
}

function readInitialState(): {
  projects: Project[];
  trades: Trade[];
  scheduleItems: ScheduleItem[];
  tasks: TaskItem[];
  documents: ProjectDocument[];
  theme: ThemeMode;
  sortPrefs: SortPrefs;
  hasLegacyBackup: boolean;
} {
  // Default to Light mode; respect saved 'dark' or 'light' preference
  let theme: ThemeMode = 'light';
  try {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
    if (savedTheme === 'dark' || savedTheme === 'light') {
      theme = savedTheme;
    }
  } catch {
    theme = 'light';
  }

  const sortPrefs = readStoredSortPrefs();

  let initializedV2 = false;
  let hasScheduleKey = false;
  let rawLegacyItemsString: string | null = null;
  let hasLegacyBackup = false;

  try {
    initializedV2 = localStorage.getItem(STORAGE_KEYS.INITIALIZED_V2) === 'true';
    hasScheduleKey = localStorage.getItem(STORAGE_KEYS.SCHEDULE_ITEMS) !== null;
    rawLegacyItemsString = localStorage.getItem(STORAGE_KEYS.LEGACY_ITEMS);
    hasLegacyBackup = localStorage.getItem(STORAGE_KEYS.LEGACY_BACKUP) !== null;
  } catch {
    initializedV2 = false;
    hasScheduleKey = false;
    rawLegacyItemsString = null;
    hasLegacyBackup = false;
  }

  const storedProjects = readStoredArray<unknown>(STORAGE_KEYS.PROJECTS);
  const storedTrades = readStoredArray<unknown>(STORAGE_KEYS.TRADES);
  const storedDocuments = readStoredArray<unknown>(STORAGE_KEYS.DOCUMENTS);

  const projects = normalizeProjects(storedProjects);
  const trades = normalizeTrades(storedTrades);

  // Case 1: Safe one-time migration from legacy `siterun_items`
  if (!hasScheduleKey && rawLegacyItemsString) {
    let parsedLegacy: unknown[] | null = null;
    try {
      const candidate = JSON.parse(rawLegacyItemsString);
      if (Array.isArray(candidate)) {
        parsedLegacy = candidate;
      }
    } catch {
      parsedLegacy = null;
    }

    if (parsedLegacy !== null) {
      try {
        if (!hasLegacyBackup) {
          localStorage.setItem(STORAGE_KEYS.LEGACY_BACKUP, rawLegacyItemsString);
        }
        hasLegacyBackup = true;
      } catch {
        // Ignore quota errors
      }

      const migrated = migrateLegacyItemsPayload(
        parsedLegacy,
        projects,
        trades,
        storedDocuments
      );

      try {
        localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
        localStorage.setItem(
          STORAGE_KEYS.SCHEDULE_ITEMS,
          JSON.stringify(migrated.scheduleItems)
        );
        localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(migrated.tasks));
        localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(migrated.documents));
        localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
      } catch {
        // Ignore quota errors
      }

      return {
        projects,
        trades,
        scheduleItems: migrated.scheduleItems,
        tasks: migrated.tasks,
        documents: migrated.documents,
        theme,
        sortPrefs,
        hasLegacyBackup,
      };
    }
  }

  // Case 2: Fresh install with no saved data
  if (!initializedV2 && !hasScheduleKey) {
    const scheduleItems = createSampleScheduleItems();
    const tasks = createSampleTasks();
    const scheduleIdSet = new Set(scheduleItems.map((s) => s.id));
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const documents =
      storedDocuments !== null
        ? normalizeDocuments(storedDocuments, projects, trades, scheduleIdSet, taskMap)
        : createSampleDocuments();

    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
      localStorage.setItem(STORAGE_KEYS.SCHEDULE_ITEMS, JSON.stringify(scheduleItems));
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(documents));
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
    } catch {
      // Ignore quota errors
    }

    return {
      projects,
      trades,
      scheduleItems,
      tasks,
      documents,
      theme,
      sortPrefs,
      hasLegacyBackup,
    };
  }

  // Case 3: Existing two-table workspace (preserve existing saved data + default new task fields gracefully)
  const storedSchedule = readStoredArray<unknown>(STORAGE_KEYS.SCHEDULE_ITEMS);
  const storedTasks = readStoredArray<unknown>(STORAGE_KEYS.TASKS);

  const scheduleItems = normalizeScheduleItems(storedSchedule, projects, trades);
  const scheduleIdSet = new Set(scheduleItems.map((s) => s.id));
  const tasks = normalizeTasks(storedTasks, projects, scheduleIdSet);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const documents = normalizeDocuments(
    storedDocuments,
    projects,
    trades,
    scheduleIdSet,
    taskMap
  );

  return {
    projects,
    trades,
    scheduleItems,
    tasks,
    documents,
    theme,
    sortPrefs,
    hasLegacyBackup,
  };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => readInitialState(), []);
  const [projects, setProjects] = useState<Project[]>(initial.projects);
  const [trades, setTrades] = useState<Trade[]>(initial.trades);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>(initial.scheduleItems);
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks);
  const [documents, setDocuments] = useState<ProjectDocument[]>(initial.documents);
  const [theme, setThemeState] = useState<ThemeMode>(initial.theme);
  const [sortPrefs, setSortPrefs] = useState<SortPrefs>(initial.sortPrefs);
  const [hasLegacyBackup] = useState<boolean>(initial.hasLegacyBackup);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((message: string, undoLabel?: string, onUndo?: () => void) => {
    const id = generateId('toast');
    setToast({ id, message, undoLabel, onUndo });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const getLegacyBackupRaw = useCallback((): string | null => {
    try {
      return localStorage.getItem(STORAGE_KEYS.LEGACY_BACKUP);
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SORT_PREFS, JSON.stringify(sortPrefs));
    } catch {
      // ignore
    }
  }, [sortPrefs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
    } catch {
      // ignore
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
    } catch {
      // ignore
    }
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SCHEDULE_ITEMS, JSON.stringify(scheduleItems));
    } catch {
      // ignore
    }
  }, [scheduleItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(documents));
    } catch {
      // ignore
    }
  }, [documents]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const setSortPref = useCallback((tab: SortTabKey, mode: SortMode) => {
    setSortPrefs((prev) => ({ ...prev, [tab]: mode }));
  }, []);

  // =========================================================================
  // SCHEDULE ITEM CRUD & WORKFLOW
  // =========================================================================

  const addScheduleItem = useCallback(
    (
      data: Omit<ScheduleItem, 'id' | 'created_at' | 'updated_at' | 'sort_order'>
    ): ScheduleItem => {
      const now = new Date().toISOString();
      const startDate =
        data.start_date && DATE_PATTERN.test(data.start_date) ? data.start_date : null;
      const stage: ScheduleStage = startDate ? 'scheduled' : 'planned';
      const newId = generateId('sched');

      const created: ScheduleItem = {
        ...data,
        id: newId,
        title: data.title.trim(),
        note: data.note.trim(),
        duration_days: normalizeDuration(data.duration_days),
        stage,
        start_date: startDate,
        depends_on: Array.isArray(data.depends_on) ? data.depends_on : [],
        sort_order: 1,
        created_at: now,
        updated_at: now,
      };

      setScheduleItems((prev) => {
        const maxOrder = prev.reduce((max, it) => Math.max(max, it.sort_order), 0);
        return [...prev, { ...created, sort_order: maxOrder + 1 }];
      });

      showToast(`Added "${created.title}" to Schedule`);
      return created;
    },
    [showToast]
  );

  const updateScheduleItem = useCallback(
    (id: string, patch: Partial<Omit<ScheduleItem, 'id' | 'created_at'>>) => {
      const now = new Date().toISOString();
      setScheduleItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextStartDate =
            patch.start_date !== undefined ? patch.start_date : item.start_date;
          let nextStage: ScheduleStage =
            patch.stage !== undefined ? patch.stage : item.stage;

          if (patch.start_date !== undefined) {
            nextStage = patch.start_date ? 'scheduled' : 'planned';
          } else if (patch.stage === 'planned') {
            return {
              ...item,
              ...patch,
              title: patch.title !== undefined ? patch.title.trim() : item.title,
              note: patch.note !== undefined ? patch.note.trim() : item.note,
              duration_days:
                patch.duration_days !== undefined
                  ? normalizeDuration(patch.duration_days)
                  : item.duration_days,
              stage: 'planned',
              start_date: null,
              updated_at: now,
            };
          }

          return {
            ...item,
            ...patch,
            title: patch.title !== undefined ? patch.title.trim() : item.title,
            note: patch.note !== undefined ? patch.note.trim() : item.note,
            duration_days:
              patch.duration_days !== undefined
                ? normalizeDuration(patch.duration_days)
                : item.duration_days,
            stage: nextStage,
            start_date: nextStage === 'scheduled' ? nextStartDate : null,
            updated_at: now,
          };
        })
      );
    },
    []
  );

  const deleteScheduleItem = useCallback(
    (id: string) => {
      const target = scheduleItems.find((s) => s.id === id);
      setScheduleItems((prev) =>
        prev
          .filter((s) => s.id !== id)
          .map((s) =>
            s.depends_on.includes(id)
              ? { ...s, depends_on: s.depends_on.filter((depId) => depId !== id) }
              : s
          )
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.schedule_item_id === id
            ? {
                ...t,
                schedule_item_id: null,
                trade_id: t.trade_id ?? target?.trade_id ?? null,
              }
            : t
        )
      );
      setDocuments((prev) =>
        prev.map((d) => (d.schedule_item_id === id ? { ...d, schedule_item_id: null } : d))
      );
      if (target) {
        showToast(`Deleted "${target.title}"`);
      }
    },
    [scheduleItems, showToast]
  );

  const markScheduleItemDone = useCallback(
    (id: string) => {
      const target = scheduleItems.find((s) => s.id === id);
      if (!target || target.status === 'done') return;

      const previousUpdated = target.updated_at;
      const now = new Date().toISOString();

      const statusMap = new Map<string, ScheduleStatus>();
      for (const s of scheduleItems) {
        statusMap.set(s.id, s.id === id ? 'done' : s.status);
      }

      const dependentOpen = scheduleItems.filter(
        (s) => s.id !== id && s.status !== 'done' && s.depends_on.includes(id)
      );
      const newlyReadyCount = dependentOpen.filter((s) =>
        s.depends_on.every((depId) => {
          const st = statusMap.get(depId);
          return !st || st === 'done';
        })
      ).length;

      setScheduleItems((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: 'done', updated_at: now } : s))
      );

      let toastMsg = `Completed "${target.title}"`;
      if (newlyReadyCount > 0) {
        toastMsg = `Completed — unblocked ${newlyReadyCount} schedule item${newlyReadyCount === 1 ? '' : 's'}`;
      } else if (dependentOpen.length > 0) {
        toastMsg = `Completed — updated ${dependentOpen.length} dependent item${dependentOpen.length === 1 ? '' : 's'}`;
      }

      showToast(toastMsg, 'Undo', () => {
        setScheduleItems((prev) =>
          prev.map((s) =>
            s.id === id ? { ...s, status: 'open', updated_at: previousUpdated } : s
          )
        );
      });
    },
    [scheduleItems, showToast]
  );

  const reopenScheduleItem = useCallback(
    (id: string) => {
      const target = scheduleItems.find((s) => s.id === id);
      setScheduleItems((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, status: 'open', updated_at: new Date().toISOString() } : s
        )
      );
      showToast(target ? `Reopened "${target.title}"` : 'Reopened schedule item');
    },
    [scheduleItems, showToast]
  );

  const setScheduleItemStartDate = useCallback((id: string, date: string | null) => {
    const now = new Date().toISOString();
    setScheduleItems((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (date && DATE_PATTERN.test(date)) {
          return { ...s, stage: 'scheduled', start_date: date, updated_at: now };
        }
        return { ...s, stage: 'planned', start_date: null, updated_at: now };
      })
    );
  }, []);

  const reorderScheduleItem = useCallback(
    (id: string, direction: 'up' | 'down', visibleIds: string[]) => {
      const currentIdx = visibleIds.indexOf(id);
      if (currentIdx === -1) return;
      const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= visibleIds.length) return;
      const swapId = visibleIds[swapIdx];

      setScheduleItems((prev) => {
        const orderMap = new Map<string, number>();
        visibleIds.forEach((vid, idx) => {
          const found = prev.find((s) => s.id === vid);
          orderMap.set(vid, found ? found.sort_order : idx + 1);
        });

        let aOrder = orderMap.get(id)!;
        let bOrder = orderMap.get(swapId)!;

        if (aOrder === bOrder) {
          const reindexed = new Map<string, number>();
          visibleIds.forEach((vid, idx) => reindexed.set(vid, (idx + 1) * 10));
          aOrder = reindexed.get(id)!;
          bOrder = reindexed.get(swapId)!;
          reindexed.set(id, bOrder);
          reindexed.set(swapId, aOrder);
          return prev.map((it) =>
            reindexed.has(it.id) ? { ...it, sort_order: reindexed.get(it.id)! } : it
          );
        }

        return prev.map((it) => {
          if (it.id === id) return { ...it, sort_order: bOrder };
          if (it.id === swapId) return { ...it, sort_order: aOrder };
          return it;
        });
      });
    },
    []
  );

  // =========================================================================
  // TASK CRUD & QUEUE WORKFLOW
  // =========================================================================

  const addTask = useCallback(
    (data: AddTaskInput): TaskItem => {
      const now = new Date().toISOString();
      const newId = generateId('task');
      const targetTab: SortTabKey =
        data.status === 'radar' ? 'radar' : data.waiting_on ? 'waiting' : 'next';
      const insertAtTopManual = sortPrefs[targetTab] === 'manual';

      const created: TaskItem = {
        ...data,
        id: newId,
        title: data.title.trim(),
        note: data.note.trim(),
        schedule_item_id: data.schedule_item_id || null,
        trade_id: data.trade_id ?? null,
        priority: normalizePriority(data.priority),
        due_date:
          data.due_date && DATE_PATTERN.test(data.due_date) ? data.due_date : null,
        location_tag: normalizeLocationTag(data.location_tag),
        follow_up_date:
          data.follow_up_date && DATE_PATTERN.test(data.follow_up_date)
            ? data.follow_up_date
            : null,
        sort_order: 1,
        list_order: 1,
        created_at: now,
        status_updated_at: now,
      };

      setTasks((prev) => {
        const siblings = created.schedule_item_id
          ? prev.filter((t) => t.schedule_item_id === created.schedule_item_id)
          : prev;
        const maxSortOrder = siblings.reduce((max, t) => Math.max(max, t.sort_order), 0);

        let nextListOrder = 10;
        if (prev.length > 0) {
          if (insertAtTopManual) {
            const minListOrder = prev.reduce(
              (min, t) => Math.min(min, Number.isFinite(t.list_order) ? t.list_order : 0),
              Infinity
            );
            nextListOrder = Number.isFinite(minListOrder) ? minListOrder - 1 : 0;
          } else {
            const maxListOrder = prev.reduce(
              (max, t) => Math.max(max, Number.isFinite(t.list_order) ? t.list_order : 0),
              0
            );
            nextListOrder = maxListOrder + 10;
          }
        }

        return [
          ...prev,
          { ...created, sort_order: maxSortOrder + 1, list_order: nextListOrder },
        ];
      });

      showToast(`Added task "${created.title}"`);
      return created;
    },
    [sortPrefs, showToast]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<Omit<TaskItem, 'id' | 'created_at'>>) => {
      const now = new Date().toISOString();
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== id) return task;
          const statusOrWaitingChanged =
            (patch.status !== undefined && patch.status !== task.status) ||
            (patch.waiting_on !== undefined && patch.waiting_on !== task.waiting_on);

          return {
            ...task,
            ...patch,
            title: patch.title !== undefined ? patch.title.trim() : task.title,
            note: patch.note !== undefined ? patch.note.trim() : task.note,
            priority:
              patch.priority !== undefined
                ? normalizePriority(patch.priority)
                : task.priority,
            due_date:
              patch.due_date !== undefined
                ? patch.due_date && DATE_PATTERN.test(patch.due_date)
                  ? patch.due_date
                  : null
                : task.due_date,
            location_tag:
              patch.location_tag !== undefined
                ? normalizeLocationTag(patch.location_tag)
                : task.location_tag,
            status_updated_at: statusOrWaitingChanged
              ? now
              : patch.status_updated_at ?? task.status_updated_at,
          };
        })
      );
    },
    []
  );

  const deleteTask = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      setDocuments((prev) =>
        prev.map((d) => (d.task_id === id ? { ...d, task_id: null } : d))
      );
      if (target) {
        showToast(`Deleted task "${target.title}"`);
      }
    },
    [tasks, showToast]
  );

  const completeTask = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target || target.status === 'done') return;

      const previousStatus = target.status;
      const previousUpdated = target.status_updated_at;
      const now = new Date().toISOString();

      let toastMessage = `Completed "${target.title}"`;
      if (target.schedule_item_id) {
        const parent = scheduleItems.find((s) => s.id === target.schedule_item_id);
        const remainingOpenSiblings = tasks
          .filter(
            (t) =>
              t.schedule_item_id === target.schedule_item_id &&
              t.id !== id &&
              t.status === 'open'
          )
          .sort((a, b) => {
            if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
            return a.created_at.localeCompare(b.created_at);
          });

        if (remainingOpenSiblings.length > 0) {
          const nextUp = remainingOpenSiblings[0];
          toastMessage = `Up next → ${nextUp.title}${nextUp.waiting_on ? ' (Waiting)' : ''}`;
        } else if (parent) {
          toastMessage = `All prep done for ${parent.title}`;
        }
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, status: 'done', status_updated_at: now } : t
        )
      );

      showToast(toastMessage, 'Undo', () => {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === id
              ? { ...t, status: previousStatus, status_updated_at: previousUpdated }
              : t
          )
        );
      });
    },
    [tasks, scheduleItems, showToast]
  );

  const reopenTask = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, status: 'open', status_updated_at: new Date().toISOString() }
            : t
        )
      );
      showToast(target ? `Reopened "${target.title}"` : 'Reopened task');
    },
    [tasks, showToast]
  );

  const toggleTaskWaiting = useCallback(
    (id: string, waitingOn: boolean, updatedNote?: string) => {
      const now = new Date().toISOString();
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                waiting_on: waitingOn,
                note: updatedNote !== undefined ? updatedNote.trim() : t.note,
                status_updated_at: now,
              }
            : t
        )
      );
      showToast(waitingOn ? 'Moved to Waiting' : 'Moved to My Turn (Next)');
    },
    [showToast]
  );

  const setTaskLocationTag = useCallback((id: string, locationTag: LocationTag) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, location_tag: locationTag } : t))
    );
  }, []);

  const snoozeTask = useCallback(
    (id: string, followUpDate: string | null, noteAppend?: string) => {
      const cleanDate =
        followUpDate && DATE_PATTERN.test(followUpDate) ? followUpDate : null;
      const extraNote = noteAppend?.trim() ?? '';
      const todayStamp = formatShortDate(getTodayString());

      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          let nextNote = t.note;
          if (extraNote) {
            const stamped = `[${todayStamp}] ${extraNote}`;
            nextNote = t.note ? `${t.note} · ${stamped}` : stamped;
          }
          return {
            ...t,
            follow_up_date: cleanDate,
            note: nextNote,
          };
        })
      );

      if (cleanDate) {
        showToast(`Snoozed until ${formatShortDate(cleanDate)}`);
      } else {
        showToast('Brought back to Next');
      }
    },
    [showToast]
  );

  const promoteRadarTaskToNext = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: 'open',
                waiting_on: false,
                follow_up_date: null,
                status_updated_at: new Date().toISOString(),
              }
            : t
        )
      );
      showToast(target ? `Promoted "${target.title}" to Next` : 'Promoted to Next');
    },
    [tasks, showToast]
  );

  const convertRadarTaskToScheduleItem = useCallback(
    (id: string): ScheduleItem | null => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return null;

      const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
      const parentSched = target.schedule_item_id
        ? scheduleItems.find((s) => s.id === target.schedule_item_id)
        : null;
      const resolvedTradeId =
        target.trade_id || parentSched?.trade_id || fallbackTradeId;

      const now = new Date().toISOString();
      const newSched: ScheduleItem = {
        id: generateId('sched'),
        project_id: target.project_id,
        trade_id: resolvedTradeId,
        title: target.title,
        owner_type: 'sub',
        duration_days: 1,
        sort_order: 1,
        stage: 'planned',
        start_date: null,
        depends_on: [],
        status: 'open',
        note: target.note,
        created_at: now,
        updated_at: now,
      };

      setScheduleItems((prev) => {
        const maxOrder = prev.reduce((max, s) => Math.max(max, s.sort_order), 0);
        return [...prev, { ...newSched, sort_order: maxOrder + 1 }];
      });
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast(`Converted "${target.title}" to Schedule Item`);
      return newSched;
    },
    [tasks, trades, scheduleItems, showToast]
  );

  const reorderChildTask = useCallback(
    (taskId: string, direction: 'up' | 'down', siblingIds: string[]) => {
      const currentIdx = siblingIds.indexOf(taskId);
      if (currentIdx === -1) return;
      const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= siblingIds.length) return;
      const swapId = siblingIds[swapIdx];

      setTasks((prev) => {
        const reindexed = new Map<string, number>();
        siblingIds.forEach((sid, idx) => reindexed.set(sid, (idx + 1) * 10));
        const aOrder = reindexed.get(taskId)!;
        const bOrder = reindexed.get(swapId)!;
        reindexed.set(taskId, bOrder);
        reindexed.set(swapId, aOrder);

        return prev.map((t) =>
          reindexed.has(t.id) ? { ...t, sort_order: reindexed.get(t.id)! } : t
        );
      });
    },
    []
  );

  const promoteTaskToFront = useCallback(
    (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target || !target.schedule_item_id) return;

      setTasks((prev) => {
        const openSiblings = prev
          .filter(
            (t) =>
              t.schedule_item_id === target.schedule_item_id &&
              t.status === 'open' &&
              t.id !== taskId
          )
          .sort((a, b) => a.sort_order - b.sort_order);

        const orderMap = new Map<string, number>();
        orderMap.set(taskId, 10);
        openSiblings.forEach((s, idx) => orderMap.set(s.id, (idx + 2) * 10));

        return prev.map((t) =>
          orderMap.has(t.id) ? { ...t, sort_order: orderMap.get(t.id)! } : t
        );
      });

      showToast(`"${target.title}" is now #1 active step`);
    },
    [tasks, showToast]
  );

  /**
   * Snapshots visible order into `list_order` (never touching `sort_order`),
   * swaps the target task up/down, and switches that tab's sort_prefs to "manual".
   */
  const reorderTaskInTab = useCallback(
    (
      tab: SortTabKey,
      taskId: string,
      direction: 'up' | 'down',
      visibleOrderedIds: string[]
    ) => {
      const currentIdx = visibleOrderedIds.indexOf(taskId);
      if (currentIdx === -1) return;
      const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= visibleOrderedIds.length) return;

      const swapId = visibleOrderedIds[swapIdx];

      setTasks((prev) => {
        const snapshotMap = new Map<string, number>();
        visibleOrderedIds.forEach((vid, idx) => snapshotMap.set(vid, (idx + 1) * 10));

        const aOrder = snapshotMap.get(taskId)!;
        const bOrder = snapshotMap.get(swapId)!;
        snapshotMap.set(taskId, bOrder);
        snapshotMap.set(swapId, aOrder);

        return prev.map((t) =>
          snapshotMap.has(t.id) ? { ...t, list_order: snapshotMap.get(t.id)! } : t
        );
      });

      setSortPrefs((prev) => (prev[tab] === 'manual' ? prev : { ...prev, [tab]: 'manual' }));
    },
    []
  );

  // =========================================================================
  // DOCUMENT CRUD
  // =========================================================================

  const addDocument = useCallback(
    (data: Omit<ProjectDocument, 'id' | 'updated_at'>): ProjectDocument | null => {
      const safeUrl = sanitizeExternalUrl(data.url);
      const cleanTitle = data.title.trim();
      if (!safeUrl || !cleanTitle) return null;

      const newDoc: ProjectDocument = {
        ...data,
        id: generateId('doc'),
        title: cleanTitle,
        url: safeUrl,
        note: data.note.trim(),
        schedule_item_id: data.schedule_item_id || null,
        task_id: data.task_id || null,
        updated_at: new Date().toISOString(),
      };

      setDocuments((prev) => [newDoc, ...prev]);
      showToast(`Saved doc "${cleanTitle}"`);
      return newDoc;
    },
    [showToast]
  );

  const updateDocument = useCallback(
    (id: string, patch: Partial<Omit<ProjectDocument, 'id'>>): boolean => {
      if (patch.url !== undefined) {
        const safeUrl = sanitizeExternalUrl(patch.url);
        if (!safeUrl) return false;
        patch = { ...patch, url: safeUrl };
      }

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? {
                ...doc,
                ...patch,
                title: patch.title !== undefined ? patch.title.trim() : doc.title,
                note: patch.note !== undefined ? patch.note.trim() : doc.note,
                updated_at: new Date().toISOString(),
              }
            : doc
        )
      );
      return true;
    },
    []
  );

  const deleteDocument = useCallback(
    (id: string) => {
      setDocuments((prev) => {
        const target = prev.find((d) => d.id === id);
        if (target) {
          showToast(`Removed doc "${target.title}"`);
        }
        return prev.filter((d) => d.id !== id);
      });
    },
    [showToast]
  );

  const linkDocumentToScheduleItem = useCallback(
    (docId: string, scheduleItemId: string | null) => {
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === docId
            ? {
                ...doc,
                schedule_item_id: scheduleItemId,
                updated_at: new Date().toISOString(),
              }
            : doc
        )
      );
    },
    []
  );

  // =========================================================================
  // PROJECT & TRADE CRUD
  // =========================================================================

  const addProject = useCallback(
    (name: string, shortCode: string) => {
      const cleanName = name.trim();
      const cleanCode = shortCode.trim().toUpperCase().slice(0, 6);
      if (!cleanName || !cleanCode) return;
      setProjects((prev) => [
        ...prev,
        { id: generateId('proj'), name: cleanName, short_code: cleanCode },
      ]);
      showToast(`Added project ${cleanCode}`);
    },
    [showToast]
  );

  const updateProject = useCallback((id: string, name: string, shortCode: string) => {
    const cleanName = name.trim();
    const cleanCode = shortCode.trim().toUpperCase().slice(0, 6);
    if (!cleanName || !cleanCode) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name: cleanName, short_code: cleanCode } : p))
    );
  }, []);

  const deleteProject = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      if (projects.length <= 1) {
        return { ok: false, error: 'Keep at least one active project.' };
      }
      const fallbackProject = projects.find((p) => p.id !== id);
      if (!fallbackProject) return { ok: false, error: 'Unable to delete project.' };

      setScheduleItems((prev) =>
        prev.map((s) => (s.project_id === id ? { ...s, project_id: fallbackProject.id } : s))
      );
      setTasks((prev) =>
        prev.map((t) => (t.project_id === id ? { ...t, project_id: fallbackProject.id } : t))
      );
      setDocuments((prev) =>
        prev.map((d) =>
          d.project_id === id
            ? { ...d, project_id: fallbackProject.id, schedule_item_id: null, task_id: null }
            : d
        )
      );
      setProjects((prev) => prev.filter((p) => p.id !== id));
      showToast(`Removed project (reassigned records to ${fallbackProject.short_code})`);
      return { ok: true };
    },
    [projects, showToast]
  );

  const addTrade = useCallback(
    (name: string, color: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      setTrades((prev) => [
        ...prev,
        { id: generateId('trade'), name: cleanName, color: color || '#475569' },
      ]);
      showToast(`Added trade "${cleanName}"`);
    },
    [showToast]
  );

  const updateTrade = useCallback((id: string, name: string, color: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setTrades((prev) =>
      prev.map((t) => (t.id === id ? { ...t, name: cleanName, color: color || t.color } : t))
    );
  }, []);

  const deleteTrade = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      if (trades.length <= 1) {
        return { ok: false, error: 'Keep at least one trade.' };
      }
      const fallbackTrade = trades.find((t) => t.id !== id);
      if (!fallbackTrade) return { ok: false, error: 'Unable to delete trade.' };

      setScheduleItems((prev) =>
        prev.map((s) => (s.trade_id === id ? { ...s, trade_id: fallbackTrade.id } : s))
      );
      setTasks((prev) =>
        prev.map((t) => (t.trade_id === id ? { ...t, trade_id: fallbackTrade.id } : t))
      );
      setDocuments((prev) =>
        prev.map((d) => (d.trade_id === id ? { ...d, trade_id: fallbackTrade.id } : d))
      );
      setTrades((prev) => prev.filter((t) => t.id !== id));
      showToast(`Removed trade (reassigned records to ${fallbackTrade.name})`);
      return { ok: true };
    },
    [trades, showToast]
  );

  // =========================================================================
  // BACKUP / RESTORE / SAMPLE DATA
  // =========================================================================

  const exportJson = useCallback((): ExportPayload => {
    return {
      version: 4,
      exported_at: new Date().toISOString(),
      projects,
      trades,
      schedule_items: scheduleItems,
      tasks,
      documents,
      sort_prefs: sortPrefs,
    };
  }, [projects, trades, scheduleItems, tasks, documents, sortPrefs]);

  const importJson = useCallback(
    (raw: unknown): { ok: boolean; error?: string } => {
      if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Invalid JSON file format.' };
      }
      const data = raw as Record<string, unknown>;
      if (!Array.isArray(data.projects) || !Array.isArray(data.trades)) {
        return {
          ok: false,
          error: 'JSON must include top-level "projects" and "trades" arrays.',
        };
      }
      if (data.projects.length === 0 || data.trades.length === 0) {
        return {
          ok: false,
          error: 'Backup must include at least one project and one trade.',
        };
      }

      const cleanProjects = normalizeProjects(data.projects);
      const cleanTrades = normalizeTrades(data.trades);

      if (Array.isArray(data.schedule_items) && Array.isArray(data.tasks)) {
        const cleanSchedule = normalizeScheduleItems(
          data.schedule_items,
          cleanProjects,
          cleanTrades
        );
        const scheduleIdSet = new Set(cleanSchedule.map((s) => s.id));
        const cleanTasks = normalizeTasks(data.tasks, cleanProjects, scheduleIdSet);
        const taskMap = new Map(cleanTasks.map((t) => [t.id, t]));
        const cleanDocs = normalizeDocuments(
          Array.isArray(data.documents) ? data.documents : [],
          cleanProjects,
          cleanTrades,
          scheduleIdSet,
          taskMap
        );

        setProjects(cleanProjects);
        setTrades(cleanTrades);
        setScheduleItems(cleanSchedule);
        setTasks(cleanTasks);
        setDocuments(cleanDocs);
        if (data.sort_prefs) {
          setSortPrefs(normalizeSortPrefs(data.sort_prefs));
        }
        try {
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
        } catch {
          // ignore
        }
        showToast(
          `Restored ${cleanSchedule.length} schedule items, ${cleanTasks.length} tasks & ${cleanDocs.length} docs`
        );
        return { ok: true };
      }

      if (Array.isArray(data.items)) {
        const migrated = migrateLegacyItemsPayload(
          data.items,
          cleanProjects,
          cleanTrades,
          Array.isArray(data.documents) ? data.documents : []
        );
        setProjects(cleanProjects);
        setTrades(cleanTrades);
        setScheduleItems(migrated.scheduleItems);
        setTasks(migrated.tasks);
        setDocuments(migrated.documents);
        try {
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
        } catch {
          // ignore
        }
        showToast(
          `Migrated backup: ${migrated.scheduleItems.length} schedule items, ${migrated.tasks.length} tasks`
        );
        return { ok: true };
      }

      return {
        ok: false,
        error:
          'JSON must include "schedule_items" & "tasks" (or legacy "items") arrays.',
      };
    },
    [showToast]
  );

  const clearSampleData = useCallback(() => {
    setScheduleItems([]);
    setTasks([]);
    setDocuments([]);
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
    } catch {
      // ignore
    }
    showToast('Cleared all schedule items, tasks, and documents');
  }, [showToast]);

  const reloadSampleData = useCallback(() => {
    setProjects(DEFAULT_PROJECTS);
    setTrades(DEFAULT_TRADES);
    setScheduleItems(createSampleScheduleItems());
    setTasks(createSampleTasks());
    setDocuments(createSampleDocuments());
    setSortPrefs({ ...DEFAULT_SORT_PREFS });
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
    } catch {
      // ignore
    }
    showToast('Loaded sample data');
  }, [showToast]);

  const value: StoreContextValue = {
    projects,
    trades,
    scheduleItems,
    tasks,
    documents,
    theme,
    sortPrefs,
    toast,
    hasLegacyBackup,
    getLegacyBackupRaw,
    dismissToast,
    setTheme,
    setSortPref,
    addScheduleItem,
    updateScheduleItem,
    deleteScheduleItem,
    markScheduleItemDone,
    reopenScheduleItem,
    setScheduleItemStartDate,
    reorderScheduleItem,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    reopenTask,
    toggleTaskWaiting,
    setTaskLocationTag,
    snoozeTask,
    promoteRadarTaskToNext,
    convertRadarTaskToScheduleItem,
    reorderChildTask,
    promoteTaskToFront,
    reorderTaskInTab,
    addDocument,
    updateDocument,
    deleteDocument,
    linkDocumentToScheduleItem,
    addProject,
    updateProject,
    deleteProject,
    addTrade,
    updateTrade,
    deleteTrade,
    exportJson,
    importJson,
    clearSampleData,
    reloadSampleData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
