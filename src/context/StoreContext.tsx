import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PROJECTS,
  DEFAULT_TRADES,
  createSampleDocuments,
  createSampleScheduleGroups,
  createSampleScopeItems,
  createSampleSubcontractors,
  createSampleTasks,
} from '../data/defaults';
import {
  DEFAULT_SORT_PREFS,
  DOC_TYPES,
  DocType,
  ExportPayload,
  LocationTag,
  Project,
  ProjectDocument,
  ScheduleItem,
  ScheduleStage,
  ScopeItem,
  ScopeStatus,
  SortMode,
  SortPrefs,
  SortTabKey,
  Subcontractor,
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
  SUBCONTRACTORS: 'sitebzz_subcontractors',
  SCHEDULE_ITEMS: 'sitebzz_schedule_items',
  SCOPE_ITEMS: 'sitebzz_scope_items',
  TASKS: 'sitebzz_tasks',
  DOCUMENTS: 'siterun_documents',
  THEME: 'siterun_theme',
  SORT_PREFS: 'sitebzz_sort_prefs',
  LEGACY_ITEMS: 'siterun_items',
  LEGACY_BACKUP: 'sitebzz_legacy_items_backup',
  PRE_V8_BACKUP: 'sitebzz_pre_v8_backup',
  INITIALIZED_V2: 'sitebzz_initialized_v2',
  INITIALIZED_V3: 'sitebzz_initialized_v3',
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

export interface DraftScopeTask {
  id: string;
  title: string;
  waiting_on: boolean;
  priority: TaskPriority;
  location_tag: LocationTag;
  due_date?: string | null;
  note?: string;
}

export type AddScheduleGroupInput = {
  id?: string;
  project_id: string;
  title: string;
  note?: string;
  is_collapsed?: boolean;
  silentToast?: boolean;
};

export type AddScopeItemInput = Omit<
  ScopeItem,
  'id' | 'created_at' | 'updated_at' | 'sort_order' | 'subcontractor_id' | 'schedule_item_id'
> & {
  id?: string;
  schedule_item_id?: string | null;
  subcontractor_id?: string | null;
  initialTasks?: DraftScopeTask[];
  silentToast?: boolean;
};

export interface TopLevelSequenceEntry {
  id: string;
  type: 'group' | 'scope';
}

interface StoreContextValue {
  projects: Project[];
  trades: Trade[];
  subcontractors: Subcontractor[];
  scheduleItems: ScheduleItem[]; // Tier 1 broad groups
  scopeItems: ScopeItem[]; // Tier 2 scheduled/trade work units
  tasks: TaskItem[]; // Tier 3 mini-tasks
  documents: ProjectDocument[];
  theme: ThemeMode;
  sortPrefs: SortPrefs;
  toast: ToastNotice | null;
  hasLegacyBackup: boolean;
  getLegacyBackupRaw: () => string | null;
  hasPreV8Backup: boolean;
  getPreV8BackupRaw: () => string | null;
  dismissToast: () => void;
  showToast: (message: string, undoLabel?: string, onUndo?: () => void) => void;
  setTheme: (mode: ThemeMode) => void;
  setSortPref: (tab: SortTabKey, mode: SortMode) => void;

  // Tier 1: Schedule Group CRUD & workflow
  addScheduleGroup: (data: AddScheduleGroupInput) => ScheduleItem;
  updateScheduleGroup: (
    id: string,
    patch: Partial<Omit<ScheduleItem, 'id' | 'created_at'>>
  ) => void;
  deleteScheduleGroup: (id: string) => void;
  toggleScheduleGroupCollapsed: (id: string) => void;
  reorderTopLevelSequence: (
    entryId: string,
    entryType: 'group' | 'scope',
    direction: 'up' | 'down',
    visibleEntries: TopLevelSequenceEntry[]
  ) => void;

  // Tier 2: Scope Item CRUD & workflow
  addScopeItem: (data: AddScopeItemInput) => ScopeItem;
  updateScopeItem: (
    id: string,
    patch: Partial<Omit<ScopeItem, 'id' | 'created_at'>>
  ) => void;
  deleteScopeItem: (id: string) => void;
  markScopeItemDone: (id: string) => void;
  reopenScopeItem: (id: string) => void;
  setScopeItemStartDate: (id: string, date: string | null) => void;
  assignScopeToGroup: (scopeId: string, scheduleItemId: string | null) => void;
  reorderScopeItem: (id: string, direction: 'up' | 'down', visibleIds: string[]) => void;

  // Tier 3: Task CRUD & queue workflow
  addTask: (data: AddTaskInput) => TaskItem;
  updateTask: (id: string, patch: Partial<Omit<TaskItem, 'id' | 'created_at'>>) => void;
  deleteTask: (id: string) => void;
  completeTask: (id: string) => void;
  reopenTask: (id: string) => void;
  toggleTaskWaiting: (id: string, waitingOn: boolean, updatedNote?: string) => void;
  setTaskLocationTag: (id: string, locationTag: LocationTag) => void;
  snoozeTask: (id: string, followUpDate: string | null, noteAppend?: string) => void;
  promoteRadarTaskToNext: (id: string) => void;
  convertRadarTaskToScopeItem: (id: string) => ScopeItem | null;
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
  linkDocumentToScopeItem: (docId: string, scopeItemId: string | null) => void;
  linkDocumentToScheduleGroup: (docId: string, scheduleItemId: string | null) => void;

  // Project CRUD
  addProject: (name: string, shortCode: string) => void;
  updateProject: (id: string, name: string, shortCode: string) => void;
  deleteProject: (id: string) => { ok: boolean; error?: string };

  // Trade CRUD
  addTrade: (name: string, color: string, isSelfPerformed?: boolean) => Trade | null;
  updateTrade: (
    id: string,
    name: string,
    color: string,
    isSelfPerformed?: boolean
  ) => void;
  deleteTrade: (id: string) => { ok: boolean; error?: string };

  // Subcontractor CRUD
  addSubcontractor: (data: Omit<Subcontractor, 'id'>) => Subcontractor | null;
  updateSubcontractor: (id: string, patch: Partial<Omit<Subcontractor, 'id'>>) => void;
  deleteSubcontractor: (id: string) => void;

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

function isDefaultSelfPerformedTrade(id: string, name: string): boolean {
  if (id === 'trade_site') return true;
  const lower = name.trim().toLowerCase();
  return lower === 'site/gc' || lower === 'site / gc' || lower === 'gc';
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
    const isSelfPerformed =
      typeof obj.is_self_performed === 'boolean'
        ? obj.is_self_performed
        : isDefaultSelfPerformedTrade(id, name);
    cleaned.push({ id, name, color, is_self_performed: isSelfPerformed });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_TRADES;
}

function normalizeSubcontractors(
  raw: unknown[] | null,
  trades: Trade[]
): Subcontractor[] {
  if (!Array.isArray(raw)) return [];
  const validTradeIds = new Set(trades.map((t) => t.id));
  const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
  const cleaned: Subcontractor[] = [];

  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('sub');
    const rawTradeId = typeof obj.trade_id === 'string' ? obj.trade_id.trim() : '';
    const tradeId = validTradeIds.has(rawTradeId) ? rawTradeId : fallbackTradeId;
    const contactName =
      typeof obj.contact_name === 'string' && obj.contact_name.trim()
        ? obj.contact_name.trim()
        : undefined;
    const phone =
      typeof obj.phone === 'string' && obj.phone.trim() ? obj.phone.trim() : undefined;
    const note =
      typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : undefined;

    cleaned.push({
      id,
      trade_id: tradeId,
      name,
      ...(contactName ? { contact_name: contactName } : {}),
      ...(phone ? { phone } : {}),
      ...(note ? { note } : {}),
    });
  }
  return cleaned;
}

function normalizeScheduleGroups(
  raw: unknown[] | null,
  projects: Project[]
): ScheduleItem[] {
  if (!Array.isArray(raw)) return [];
  const fallbackProjectId = projects[0]?.id ?? DEFAULT_PROJECTS[0].id;
  const validProjectIds = new Set(projects.map((p) => p.id));
  const nowIso = new Date().toISOString();

  const cleaned: ScheduleItem[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('grp');
    const rawProjId =
      typeof obj.project_id === 'string' && obj.project_id.trim() ? obj.project_id : '';
    const projectId = validProjectIds.has(rawProjId) ? rawProjId : fallbackProjectId;
    cleaned.push({
      id,
      project_id: projectId,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : 'Untitled Group',
      sort_order:
        typeof obj.sort_order === 'number' && Number.isFinite(obj.sort_order)
          ? obj.sort_order
          : idx + 1,
      is_collapsed: Boolean(obj.is_collapsed),
      note: typeof obj.note === 'string' ? obj.note : '',
      created_at:
        typeof obj.created_at === 'string' && obj.created_at ? obj.created_at : nowIso,
      updated_at:
        typeof obj.updated_at === 'string' && obj.updated_at ? obj.updated_at : nowIso,
    });
  }
  return cleaned;
}

function normalizeScopeItems(
  raw: unknown[] | null,
  projects: Project[],
  trades: Trade[],
  validGroupIds: Set<string>,
  validSubcontractorIds?: Set<string>
): ScopeItem[] {
  if (!Array.isArray(raw)) return [];
  const fallbackProjectId = projects[0]?.id ?? DEFAULT_PROJECTS[0].id;
  const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
  const nowIso = new Date().toISOString();

  const cleaned: ScopeItem[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateId('scope');
    const rawGroupId =
      typeof obj.schedule_item_id === 'string' && obj.schedule_item_id.trim()
        ? obj.schedule_item_id.trim()
        : null;
    const scheduleItemId =
      rawGroupId && validGroupIds.has(rawGroupId) ? rawGroupId : null;
    const rawDate =
      typeof obj.start_date === 'string' && DATE_PATTERN.test(obj.start_date)
        ? obj.start_date
        : null;
    const stage: ScheduleStage = rawDate ? 'scheduled' : 'planned';
    const status: ScopeStatus =
      obj.status === 'done'
        ? 'done'
        : obj.status === 'in_progress'
        ? 'in_progress'
        : 'open';
    const rawSubId =
      typeof obj.subcontractor_id === 'string' && obj.subcontractor_id.trim()
        ? obj.subcontractor_id.trim()
        : null;
    const subcontractorId =
      rawSubId && (!validSubcontractorIds || validSubcontractorIds.has(rawSubId))
        ? rawSubId
        : null;
    const dependsOn = Array.isArray(obj.depends_on)
      ? obj.depends_on.filter((dep): dep is string => typeof dep === 'string' && dep !== id)
      : [];

    cleaned.push({
      id,
      project_id:
        typeof obj.project_id === 'string' && obj.project_id.trim()
          ? obj.project_id
          : fallbackProjectId,
      schedule_item_id: scheduleItemId,
      trade_id:
        typeof obj.trade_id === 'string' && obj.trade_id.trim()
          ? obj.trade_id
          : fallbackTradeId,
      subcontractor_id: subcontractorId,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : 'Untitled Scope',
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
  validScopeIds: Set<string>,
  migrateScheduleIdToScopeId = false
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
    const rawScopeId =
      typeof obj.scope_item_id === 'string' && obj.scope_item_id.trim()
        ? obj.scope_item_id.trim()
        : migrateScheduleIdToScopeId &&
          typeof obj.schedule_item_id === 'string' &&
          obj.schedule_item_id.trim()
        ? obj.schedule_item_id.trim()
        : null;
    const scopeItemId =
      rawScopeId && validScopeIds.has(rawScopeId) ? rawScopeId : null;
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
      scope_item_id: scopeItemId,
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
  validGroupIds: Set<string>,
  validScopeIds: Set<string>,
  taskMap: Map<string, TaskItem>,
  migrateOldScheduleIdToScopeId = false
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

    let scheduleItemId: string | null = null;
    let scopeItemId: string | null = null;

    if (migrateOldScheduleIdToScopeId) {
      const oldSchedRef =
        typeof obj.schedule_item_id === 'string' && obj.schedule_item_id.trim()
          ? obj.schedule_item_id.trim()
          : null;
      if (oldSchedRef && validScopeIds.has(oldSchedRef)) {
        scopeItemId = oldSchedRef;
      }
      scheduleItemId = null;
    } else {
      scheduleItemId =
        typeof obj.schedule_item_id === 'string' && validGroupIds.has(obj.schedule_item_id)
          ? obj.schedule_item_id
          : null;
      scopeItemId =
        typeof obj.scope_item_id === 'string' && validScopeIds.has(obj.scope_item_id)
          ? obj.scope_item_id
          : null;
    }

    let taskId: string | null =
      typeof obj.task_id === 'string' && taskMap.has(obj.task_id) ? obj.task_id : null;

    // Legacy v1 item_id fallback
    if (
      !scheduleItemId &&
      !scopeItemId &&
      !taskId &&
      typeof obj.item_id === 'string' &&
      obj.item_id.trim()
    ) {
      if (validScopeIds.has(obj.item_id)) {
        scopeItemId = obj.item_id;
      } else if (taskMap.has(obj.item_id)) {
        taskId = obj.item_id;
        const linkedTask = taskMap.get(obj.item_id);
        if (linkedTask?.scope_item_id && validScopeIds.has(linkedTask.scope_item_id)) {
          scopeItemId = linkedTask.scope_item_id;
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
      scope_item_id: scopeItemId,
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

/**
 * Detects whether a raw `schedule_items` array is in the old 2-table format
 * (where schedule_items had `trade_id` or `stage` fields).
 */
function looksLikeOldTwoTableScheduleArray(arr: unknown[] | null): boolean {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return arr.some(
    (entry) =>
      entry &&
      typeof entry === 'object' &&
      ('trade_id' in (entry as Record<string, unknown>) ||
        'stage' in (entry as Record<string, unknown>) ||
        'owner_type' in (entry as Record<string, unknown>))
  );
}

/**
 * Migrates old 2-table payload (`schedule_items` + `tasks`) into 3-tier format
 * (`schedule_items: []` + `scope_items` + `tasks` + `documents`).
 */
function migrateTwoTablePayloadToThreeTier(
  rawOldScheduleItems: unknown[],
  rawTasks: unknown[] | null,
  rawDocuments: unknown[] | null,
  projects: Project[],
  trades: Trade[],
  subcontractors: Subcontractor[]
): {
  scheduleItems: ScheduleItem[];
  scopeItems: ScopeItem[];
  tasks: TaskItem[];
  documents: ProjectDocument[];
} {
  const validSubIds = new Set(subcontractors.map((s) => s.id));
  const emptyGroupIds = new Set<string>();

  // Move old schedule_items into scope_items preserving exact IDs & depends_on, dropping owner_type
  const scopeItems = normalizeScopeItems(
    rawOldScheduleItems.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const obj = { ...(entry as Record<string, unknown>) };
      delete obj.owner_type;
      obj.schedule_item_id = null;
      return obj;
    }),
    projects,
    trades,
    emptyGroupIds,
    validSubIds
  );

  const scopeIdSet = new Set(scopeItems.map((s) => s.id));
  const tasks = normalizeTasks(rawTasks, projects, scopeIdSet, true);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const documents = normalizeDocuments(
    rawDocuments,
    projects,
    trades,
    emptyGroupIds,
    scopeIdSet,
    taskMap,
    true
  );

  return {
    scheduleItems: [],
    scopeItems,
    tasks,
    documents,
  };
}

/**
 * Migrates legacy v1 flat `siterun_items` payload directly into 3-tier format.
 */
function migrateLegacyV1ItemsPayload(
  rawLegacyItems: unknown[],
  projects: Project[],
  trades: Trade[],
  rawDocuments: unknown[] | null
): {
  scheduleItems: ScheduleItem[];
  scopeItems: ScopeItem[];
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

  const scopeSource = parsed.filter((p) => p.stage === 'planned' || p.stage === 'scheduled');
  const taskSource = parsed.filter((p) => p.stage !== 'planned' && p.stage !== 'scheduled');

  const scopeIdSet = new Set(scopeSource.map((s) => s.id));
  const taskParentFromDep = new Map<string, string>();
  for (const sc of scopeSource) {
    for (const depId of sc.depends_on) {
      if (!scopeIdSet.has(depId) && !taskParentFromDep.has(depId)) {
        taskParentFromDep.set(depId, sc.id);
      }
    }
  }

  const scopeItems: ScopeItem[] = scopeSource.map((old) => {
    const startDate = old.scheduled_date;
    return {
      id: old.id,
      project_id: old.project_id,
      schedule_item_id: null,
      trade_id: old.trade_id,
      subcontractor_id: null,
      title: old.title,
      duration_days: 1,
      sort_order: old.sort_order,
      stage: startDate ? 'scheduled' : 'planned',
      start_date: startDate,
      depends_on: old.depends_on.filter((depId) => scopeIdSet.has(depId)),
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
      scope_item_id: taskParentFromDep.get(old.id) ?? null,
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
    new Set(),
    scopeIdSet,
    taskMap,
    true
  );

  return { scheduleItems: [], scopeItems, tasks, documents };
}

function readInitialState(): {
  projects: Project[];
  trades: Trade[];
  subcontractors: Subcontractor[];
  scheduleItems: ScheduleItem[];
  scopeItems: ScopeItem[];
  tasks: TaskItem[];
  documents: ProjectDocument[];
  theme: ThemeMode;
  sortPrefs: SortPrefs;
  hasLegacyBackup: boolean;
  hasPreV8Backup: boolean;
} {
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
  let initializedV3 = false;
  let hasScheduleKey = false;
  let hasScopeKey = false;
  let rawLegacyItemsString: string | null = null;
  let hasLegacyBackup = false;
  let hasPreV8Backup = false;

  try {
    initializedV2 = localStorage.getItem(STORAGE_KEYS.INITIALIZED_V2) === 'true';
    initializedV3 = localStorage.getItem(STORAGE_KEYS.INITIALIZED_V3) === 'true';
    hasScheduleKey = localStorage.getItem(STORAGE_KEYS.SCHEDULE_ITEMS) !== null;
    hasScopeKey = localStorage.getItem(STORAGE_KEYS.SCOPE_ITEMS) !== null;
    rawLegacyItemsString = localStorage.getItem(STORAGE_KEYS.LEGACY_ITEMS);
    hasLegacyBackup = localStorage.getItem(STORAGE_KEYS.LEGACY_BACKUP) !== null;
    hasPreV8Backup = localStorage.getItem(STORAGE_KEYS.PRE_V8_BACKUP) !== null;
  } catch {
    // ignore
  }

  const storedProjects = readStoredArray<unknown>(STORAGE_KEYS.PROJECTS);
  const storedTrades = readStoredArray<unknown>(STORAGE_KEYS.TRADES);
  const storedSubcontractors = readStoredArray<unknown>(STORAGE_KEYS.SUBCONTRACTORS);
  const storedSchedule = readStoredArray<unknown>(STORAGE_KEYS.SCHEDULE_ITEMS);
  const storedScopes = readStoredArray<unknown>(STORAGE_KEYS.SCOPE_ITEMS);
  const storedTasks = readStoredArray<unknown>(STORAGE_KEYS.TASKS);
  const storedDocuments = readStoredArray<unknown>(STORAGE_KEYS.DOCUMENTS);

  const projects = normalizeProjects(storedProjects);
  const trades = normalizeTrades(storedTrades);

  // =========================================================================
  // CASE 1: Safe one-time migration from 2-table format -> 3-tier format
  // Detect when localStorage has `schedule_items` containing old objects with
  // `trade_id`/`stage` (or an existing v2 workspace) and NO `scope_items` key yet.
  // =========================================================================
  const isTwoTableMigration =
    !hasScopeKey &&
    (looksLikeOldTwoTableScheduleArray(storedSchedule) || (initializedV2 && hasScheduleKey));

  if (isTwoTableMigration) {
    // 1. Copy raw pre-migration data untouched into `sitebzz_pre_v8_backup`
    try {
      if (!hasPreV8Backup) {
        const preV8Snapshot = {
          backed_up_at: new Date().toISOString(),
          projects: storedProjects ?? projects,
          trades: storedTrades ?? trades,
          subcontractors: storedSubcontractors ?? [],
          schedule_items: storedSchedule ?? [],
          tasks: storedTasks ?? [],
          documents: storedDocuments ?? [],
        };
        localStorage.setItem(STORAGE_KEYS.PRE_V8_BACKUP, JSON.stringify(preV8Snapshot));
      }
      hasPreV8Backup = true;
    } catch {
      // ignore quota errors
    }

    const subcontractors = normalizeSubcontractors(storedSubcontractors, trades);
    const migrated = migrateTwoTablePayloadToThreeTier(
      storedSchedule ?? [],
      storedTasks,
      storedDocuments,
      projects,
      trades,
      subcontractors
    );

    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
      localStorage.setItem(STORAGE_KEYS.SUBCONTRACTORS, JSON.stringify(subcontractors));
      localStorage.setItem(
        STORAGE_KEYS.SCHEDULE_ITEMS,
        JSON.stringify(migrated.scheduleItems)
      );
      localStorage.setItem(STORAGE_KEYS.SCOPE_ITEMS, JSON.stringify(migrated.scopeItems));
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(migrated.tasks));
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(migrated.documents));
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
    } catch {
      // ignore quota errors
    }

    return {
      projects,
      trades,
      subcontractors,
      scheduleItems: migrated.scheduleItems,
      scopeItems: migrated.scopeItems,
      tasks: migrated.tasks,
      documents: migrated.documents,
      theme,
      sortPrefs,
      hasLegacyBackup,
      hasPreV8Backup,
    };
  }

  // =========================================================================
  // CASE 2: Safe one-time migration from legacy v1 `siterun_items`
  // =========================================================================
  if (!hasScopeKey && !hasScheduleKey && rawLegacyItemsString) {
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
        // ignore
      }

      const subcontractors = normalizeSubcontractors(storedSubcontractors, trades);
      const migrated = migrateLegacyV1ItemsPayload(
        parsedLegacy,
        projects,
        trades,
        storedDocuments
      );

      try {
        localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
        localStorage.setItem(STORAGE_KEYS.SUBCONTRACTORS, JSON.stringify(subcontractors));
        localStorage.setItem(
          STORAGE_KEYS.SCHEDULE_ITEMS,
          JSON.stringify(migrated.scheduleItems)
        );
        localStorage.setItem(STORAGE_KEYS.SCOPE_ITEMS, JSON.stringify(migrated.scopeItems));
        localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(migrated.tasks));
        localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(migrated.documents));
        localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
        localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
      } catch {
        // ignore
      }

      return {
        projects,
        trades,
        subcontractors,
        scheduleItems: migrated.scheduleItems,
        scopeItems: migrated.scopeItems,
        tasks: migrated.tasks,
        documents: migrated.documents,
        theme,
        sortPrefs,
        hasLegacyBackup,
        hasPreV8Backup,
      };
    }
  }

  // =========================================================================
  // CASE 3: Fresh install with no saved data -> load 3-tier sample data
  // =========================================================================
  if (!initializedV3 && !hasScopeKey && !hasScheduleKey) {
    const subcontractors =
      storedSubcontractors !== null
        ? normalizeSubcontractors(storedSubcontractors, trades)
        : createSampleSubcontractors();
    const scheduleItems = createSampleScheduleGroups();
    const scopeItems = createSampleScopeItems();
    const tasks = createSampleTasks();
    const groupIdSet = new Set(scheduleItems.map((g) => g.id));
    const scopeIdSet = new Set(scopeItems.map((s) => s.id));
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const documents =
      storedDocuments !== null
        ? normalizeDocuments(
            storedDocuments,
            projects,
            trades,
            groupIdSet,
            scopeIdSet,
            taskMap
          )
        : createSampleDocuments();

    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
      localStorage.setItem(STORAGE_KEYS.SUBCONTRACTORS, JSON.stringify(subcontractors));
      localStorage.setItem(STORAGE_KEYS.SCHEDULE_ITEMS, JSON.stringify(scheduleItems));
      localStorage.setItem(STORAGE_KEYS.SCOPE_ITEMS, JSON.stringify(scopeItems));
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(documents));
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
    } catch {
      // ignore
    }

    return {
      projects,
      trades,
      subcontractors,
      scheduleItems,
      scopeItems,
      tasks,
      documents,
      theme,
      sortPrefs,
      hasLegacyBackup,
      hasPreV8Backup,
    };
  }

  // =========================================================================
  // CASE 4: Existing 3-tier workspace
  // =========================================================================
  const subcontractors = normalizeSubcontractors(storedSubcontractors, trades);
  const validSubIds = new Set(subcontractors.map((sub) => sub.id));
  const scheduleItems = normalizeScheduleGroups(storedSchedule, projects);
  const groupIdSet = new Set(scheduleItems.map((g) => g.id));
  const scopeItems = normalizeScopeItems(
    storedScopes,
    projects,
    trades,
    groupIdSet,
    validSubIds
  );
  const scopeIdSet = new Set(scopeItems.map((s) => s.id));
  const tasks = normalizeTasks(storedTasks, projects, scopeIdSet, false);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const documents = normalizeDocuments(
    storedDocuments,
    projects,
    trades,
    groupIdSet,
    scopeIdSet,
    taskMap,
    false
  );

  return {
    projects,
    trades,
    subcontractors,
    scheduleItems,
    scopeItems,
    tasks,
    documents,
    theme,
    sortPrefs,
    hasLegacyBackup,
    hasPreV8Backup,
  };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => readInitialState(), []);
  const [projects, setProjects] = useState<Project[]>(initial.projects);
  const [trades, setTrades] = useState<Trade[]>(initial.trades);
  const [subcontractors, setSubcontractors] = useState<Subcontractor[]>(initial.subcontractors);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>(initial.scheduleItems);
  const [scopeItems, setScopeItems] = useState<ScopeItem[]>(initial.scopeItems);
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks);
  const [documents, setDocuments] = useState<ProjectDocument[]>(initial.documents);
  const [theme, setThemeState] = useState<ThemeMode>(initial.theme);
  const [sortPrefs, setSortPrefs] = useState<SortPrefs>(initial.sortPrefs);
  const [hasLegacyBackup] = useState<boolean>(initial.hasLegacyBackup);
  const [hasPreV8Backup] = useState<boolean>(initial.hasPreV8Backup);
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

  const getPreV8BackupRaw = useCallback((): string | null => {
    try {
      return localStorage.getItem(STORAGE_KEYS.PRE_V8_BACKUP);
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
      localStorage.setItem(STORAGE_KEYS.SUBCONTRACTORS, JSON.stringify(subcontractors));
    } catch {
      // ignore
    }
  }, [subcontractors]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SCHEDULE_ITEMS, JSON.stringify(scheduleItems));
    } catch {
      // ignore
    }
  }, [scheduleItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SCOPE_ITEMS, JSON.stringify(scopeItems));
    } catch {
      // ignore
    }
  }, [scopeItems]);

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
  // TIER 1: SCHEDULE GROUP (`schedule_items`) CRUD & WORKFLOW
  // =========================================================================

  const addScheduleGroup = useCallback(
    (data: AddScheduleGroupInput): ScheduleItem => {
      const now = new Date().toISOString();
      const newId = data.id && data.id.trim() ? data.id.trim() : generateId('grp');
      const created: ScheduleItem = {
        id: newId,
        project_id: data.project_id,
        title: data.title.trim() || 'Untitled Group',
        sort_order: 1,
        is_collapsed: Boolean(data.is_collapsed),
        note: (data.note ?? '').trim(),
        created_at: now,
        updated_at: now,
      };

      setScheduleItems((prev) => {
        const maxGroupOrder = prev.reduce((max, g) => Math.max(max, g.sort_order), 0);
        const maxStandaloneScopeOrder = scopeItems
          .filter((s) => s.schedule_item_id === null)
          .reduce((max, s) => Math.max(max, s.sort_order), 0);
        const nextOrder = Math.max(maxGroupOrder, maxStandaloneScopeOrder) + 1;
        return [...prev, { ...created, sort_order: nextOrder }];
      });

      if (!data.silentToast) {
        showToast(`Created group "${created.title}"`);
      }
      return created;
    },
    [scopeItems, showToast]
  );

  const updateScheduleGroup = useCallback(
    (id: string, patch: Partial<Omit<ScheduleItem, 'id' | 'created_at'>>) => {
      const now = new Date().toISOString();
      setScheduleItems((prev) =>
        prev.map((group) => {
          if (group.id !== id) return group;
          return {
            ...group,
            ...patch,
            title: patch.title !== undefined ? patch.title.trim() : group.title,
            note: patch.note !== undefined ? patch.note.trim() : group.note,
            updated_at: now,
          };
        })
      );
      if (patch.project_id) {
        const nextProjId = patch.project_id;
        setScopeItems((prev) =>
          prev.map((s) =>
            s.schedule_item_id === id ? { ...s, project_id: nextProjId, updated_at: now } : s
          )
        );
      }
    },
    []
  );

  const deleteScheduleGroup = useCallback(
    (id: string) => {
      const target = scheduleItems.find((g) => g.id === id);
      setScheduleItems((prev) => prev.filter((g) => g.id !== id));
      // Preserve all child scope_items as standalone flat items
      setScopeItems((prev) =>
        prev.map((s) =>
          s.schedule_item_id === id ? { ...s, schedule_item_id: null } : s
        )
      );
      setDocuments((prev) =>
        prev.map((d) => (d.schedule_item_id === id ? { ...d, schedule_item_id: null } : d))
      );
      if (target) {
        showToast(`Deleted group "${target.title}" (scopes kept as standalone)`);
      }
    },
    [scheduleItems, showToast]
  );

  const toggleScheduleGroupCollapsed = useCallback((id: string) => {
    setScheduleItems((prev) =>
      prev.map((g) => (g.id === id ? { ...g, is_collapsed: !g.is_collapsed } : g))
    );
  }, []);

  /**
   * Reorders top-level entries in Schedule -> Sequence view (groups + standalone scopes)
   * using their shared `sort_order` scale.
   */
  const reorderTopLevelSequence = useCallback(
    (
      entryId: string,
      entryType: 'group' | 'scope',
      direction: 'up' | 'down',
      visibleEntries: TopLevelSequenceEntry[]
    ) => {
      const currentIdx = visibleEntries.findIndex(
        (e) => e.id === entryId && e.type === entryType
      );
      if (currentIdx === -1) return;
      const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= visibleEntries.length) return;

      const reordered = [...visibleEntries];
      const [moved] = reordered.splice(currentIdx, 1);
      reordered.splice(swapIdx, 0, moved);

      const groupOrderMap = new Map<string, number>();
      const scopeOrderMap = new Map<string, number>();
      reordered.forEach((entry, idx) => {
        const order = (idx + 1) * 10;
        if (entry.type === 'group') groupOrderMap.set(entry.id, order);
        else scopeOrderMap.set(entry.id, order);
      });

      if (groupOrderMap.size > 0) {
        setScheduleItems((prev) =>
          prev.map((g) =>
            groupOrderMap.has(g.id) ? { ...g, sort_order: groupOrderMap.get(g.id)! } : g
          )
        );
      }
      if (scopeOrderMap.size > 0) {
        setScopeItems((prev) =>
          prev.map((s) =>
            scopeOrderMap.has(s.id) ? { ...s, sort_order: scopeOrderMap.get(s.id)! } : s
          )
        );
      }
    },
    []
  );

  // =========================================================================
  // TIER 2: SCOPE ITEM (`scope_items`) CRUD & WORKFLOW
  // =========================================================================

  const addScopeItem = useCallback(
    (data: AddScopeItemInput): ScopeItem => {
      const now = new Date().toISOString();
      const startDate =
        data.start_date && DATE_PATTERN.test(data.start_date) ? data.start_date : null;
      const stage: ScheduleStage = startDate ? 'scheduled' : 'planned';
      const newId = data.id && data.id.trim() ? data.id.trim() : generateId('scope');

      const created: ScopeItem = {
        id: newId,
        project_id: data.project_id,
        schedule_item_id: data.schedule_item_id ?? null,
        trade_id: data.trade_id,
        subcontractor_id: data.subcontractor_id ?? null,
        title: data.title.trim(),
        duration_days: normalizeDuration(data.duration_days),
        sort_order: 1,
        stage,
        start_date: startDate,
        depends_on: Array.isArray(data.depends_on)
          ? data.depends_on.filter((depId) => depId !== newId)
          : [],
        status: data.status ?? 'open',
        note: data.note.trim(),
        created_at: now,
        updated_at: now,
      };

      setScopeItems((prev) => {
        const siblings = created.schedule_item_id
          ? prev.filter((s) => s.schedule_item_id === created.schedule_item_id)
          : prev.filter((s) => s.schedule_item_id === null);
        const maxScopeOrder = siblings.reduce((max, it) => Math.max(max, it.sort_order), 0);
        const maxGroupOrder = created.schedule_item_id
          ? 0
          : scheduleItems.reduce((max, g) => Math.max(max, g.sort_order), 0);
        const nextOrder = Math.max(maxScopeOrder, maxGroupOrder) + 1;
        return [...prev, { ...created, sort_order: nextOrder }];
      });

      if (data.initialTasks && data.initialTasks.length > 0) {
        const validDrafts = data.initialTasks.filter((t) => t.title.trim().length > 0);
        if (validDrafts.length > 0) {
          setTasks((prev) => {
            const maxListOrder = prev.reduce(
              (max, t) => Math.max(max, Number.isFinite(t.list_order) ? t.list_order : 0),
              0
            );
            const createdTasks: TaskItem[] = validDrafts.map((draft, idx) => ({
              id: draft.id || generateId('task'),
              project_id: created.project_id,
              scope_item_id: created.id,
              trade_id: created.trade_id,
              title: draft.title.trim(),
              sort_order: (idx + 1) * 10,
              list_order: maxListOrder + (idx + 1) * 10,
              priority: normalizePriority(draft.priority),
              due_date:
                draft.due_date && DATE_PATTERN.test(draft.due_date) ? draft.due_date : null,
              location_tag: normalizeLocationTag(draft.location_tag),
              waiting_on: Boolean(draft.waiting_on),
              status: 'open',
              follow_up_date: null,
              note: (draft.note ?? '').trim(),
              created_at: now,
              status_updated_at: now,
            }));
            return [...prev, ...createdTasks];
          });
        }
      }

      if (!data.silentToast) {
        showToast(`Saved "${created.title}" to Schedule`);
      }
      return created;
    },
    [scheduleItems, showToast]
  );

  const updateScopeItem = useCallback(
    (id: string, patch: Partial<Omit<ScopeItem, 'id' | 'created_at'>>) => {
      const now = new Date().toISOString();
      setScopeItems((prev) =>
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

  const deleteScopeItem = useCallback(
    (id: string) => {
      const target = scopeItems.find((s) => s.id === id);
      setScopeItems((prev) =>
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
          t.scope_item_id === id
            ? {
                ...t,
                scope_item_id: null,
                trade_id: t.trade_id ?? target?.trade_id ?? null,
              }
            : t
        )
      );
      setDocuments((prev) =>
        prev.map((d) => (d.scope_item_id === id ? { ...d, scope_item_id: null } : d))
      );
      if (target) {
        showToast(`Deleted "${target.title}"`);
      }
    },
    [scopeItems, showToast]
  );

  const markScopeItemDone = useCallback(
    (id: string) => {
      const target = scopeItems.find((s) => s.id === id);
      if (!target || target.status === 'done') return;

      const previousStatus = target.status;
      const previousUpdated = target.updated_at;
      const now = new Date().toISOString();

      const statusMap = new Map<string, ScopeStatus>();
      for (const s of scopeItems) {
        statusMap.set(s.id, s.id === id ? 'done' : s.status);
      }

      const dependentOpen = scopeItems.filter(
        (s) => s.id !== id && s.status !== 'done' && s.depends_on.includes(id)
      );
      const newlyReadyCount = dependentOpen.filter((s) =>
        s.depends_on.every((depId) => {
          const st = statusMap.get(depId);
          return !st || st === 'done';
        })
      ).length;

      setScopeItems((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: 'done', updated_at: now } : s))
      );

      let toastMsg = `Completed "${target.title}"`;
      if (newlyReadyCount > 0) {
        toastMsg = `Completed — unblocked ${newlyReadyCount} scope${newlyReadyCount === 1 ? '' : 's'}`;
      } else if (dependentOpen.length > 0) {
        toastMsg = `Completed — updated ${dependentOpen.length} dependent scope${dependentOpen.length === 1 ? '' : 's'}`;
      }

      showToast(toastMsg, 'Undo', () => {
        setScopeItems((prev) =>
          prev.map((s) =>
            s.id === id ? { ...s, status: previousStatus, updated_at: previousUpdated } : s
          )
        );
      });
    },
    [scopeItems, showToast]
  );

  const reopenScopeItem = useCallback(
    (id: string) => {
      const target = scopeItems.find((s) => s.id === id);
      setScopeItems((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, status: 'open', updated_at: new Date().toISOString() } : s
        )
      );
      showToast(target ? `Reopened "${target.title}"` : 'Reopened scope item');
    },
    [scopeItems, showToast]
  );

  const setScopeItemStartDate = useCallback((id: string, date: string | null) => {
    const now = new Date().toISOString();
    setScopeItems((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (date && DATE_PATTERN.test(date)) {
          return { ...s, stage: 'scheduled', start_date: date, updated_at: now };
        }
        return { ...s, stage: 'planned', start_date: null, updated_at: now };
      })
    );
  }, []);

  const assignScopeToGroup = useCallback(
    (scopeId: string, scheduleItemId: string | null) => {
      const now = new Date().toISOString();
      const targetGroup = scheduleItemId
        ? scheduleItems.find((g) => g.id === scheduleItemId) ?? null
        : null;

      setScopeItems((prev) => {
        const siblings = scheduleItemId
          ? prev.filter((s) => s.schedule_item_id === scheduleItemId && s.id !== scopeId)
          : prev.filter((s) => s.schedule_item_id === null && s.id !== scopeId);
        const maxOrder = siblings.reduce((max, s) => Math.max(max, s.sort_order), 0);
        return prev.map((s) => {
          if (s.id !== scopeId) return s;
          return {
            ...s,
            schedule_item_id: targetGroup ? targetGroup.id : null,
            project_id: targetGroup ? targetGroup.project_id : s.project_id,
            sort_order: maxOrder + 1,
            updated_at: now,
          };
        });
      });
    },
    [scheduleItems]
  );

  const reorderScopeItem = useCallback(
    (id: string, direction: 'up' | 'down', visibleIds: string[]) => {
      const currentIdx = visibleIds.indexOf(id);
      if (currentIdx === -1) return;
      const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= visibleIds.length) return;
      const swapId = visibleIds[swapIdx];

      setScopeItems((prev) => {
        const reindexed = new Map<string, number>();
        visibleIds.forEach((vid, idx) => reindexed.set(vid, (idx + 1) * 10));
        const aOrder = reindexed.get(id)!;
        const bOrder = reindexed.get(swapId)!;
        reindexed.set(id, bOrder);
        reindexed.set(swapId, aOrder);

        return prev.map((it) =>
          reindexed.has(it.id) ? { ...it, sort_order: reindexed.get(it.id)! } : it
        );
      });
    },
    []
  );

  // =========================================================================
  // TIER 3: TASK CRUD & QUEUE WORKFLOW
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
        scope_item_id: data.scope_item_id || null,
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
        const siblings = created.scope_item_id
          ? prev.filter((t) => t.scope_item_id === created.scope_item_id)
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
      if (target.scope_item_id) {
        const parent = scopeItems.find((s) => s.id === target.scope_item_id);
        const remainingOpenSiblings = tasks
          .filter(
            (t) =>
              t.scope_item_id === target.scope_item_id &&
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
          toastMessage = `All tasks done for ${parent.title}`;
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
    [tasks, scopeItems, showToast]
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

  const convertRadarTaskToScopeItem = useCallback(
    (id: string): ScopeItem | null => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return null;

      const fallbackTradeId = trades[0]?.id ?? DEFAULT_TRADES[0].id;
      const parentScope = target.scope_item_id
        ? scopeItems.find((s) => s.id === target.scope_item_id)
        : null;
      const resolvedTradeId =
        target.trade_id || parentScope?.trade_id || fallbackTradeId;

      const now = new Date().toISOString();
      const newScope: ScopeItem = {
        id: generateId('scope'),
        project_id: target.project_id,
        schedule_item_id: parentScope?.schedule_item_id ?? null,
        trade_id: resolvedTradeId,
        subcontractor_id: null,
        title: target.title,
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

      setScopeItems((prev) => {
        const maxOrder = prev.reduce((max, s) => Math.max(max, s.sort_order), 0);
        return [...prev, { ...newScope, sort_order: maxOrder + 1 }];
      });
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast(`Converted "${target.title}" to Scope Item`);
      return newScope;
    },
    [tasks, trades, scopeItems, showToast]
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
      if (!target || !target.scope_item_id) return;

      setTasks((prev) => {
        const openSiblings = prev
          .filter(
            (t) =>
              t.scope_item_id === target.scope_item_id &&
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
        scope_item_id: data.scope_item_id || null,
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

  const linkDocumentToScopeItem = useCallback(
    (docId: string, scopeItemId: string | null) => {
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === docId
            ? {
                ...doc,
                scope_item_id: scopeItemId,
                updated_at: new Date().toISOString(),
              }
            : doc
        )
      );
    },
    []
  );

  const linkDocumentToScheduleGroup = useCallback(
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
        prev.map((g) => (g.project_id === id ? { ...g, project_id: fallbackProject.id } : g))
      );
      setScopeItems((prev) =>
        prev.map((s) => (s.project_id === id ? { ...s, project_id: fallbackProject.id } : s))
      );
      setTasks((prev) =>
        prev.map((t) => (t.project_id === id ? { ...t, project_id: fallbackProject.id } : t))
      );
      setDocuments((prev) =>
        prev.map((d) =>
          d.project_id === id
            ? {
                ...d,
                project_id: fallbackProject.id,
                schedule_item_id: null,
                scope_item_id: null,
                task_id: null,
              }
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
    (name: string, color: string, isSelfPerformed = false): Trade | null => {
      const cleanName = name.trim();
      if (!cleanName) return null;
      const created: Trade = {
        id: generateId('trade'),
        name: cleanName,
        color: color || '#475569',
        is_self_performed: Boolean(isSelfPerformed),
      };
      setTrades((prev) => [...prev, created]);
      showToast(`Added trade "${cleanName}"`);
      return created;
    },
    [showToast]
  );

  const updateTrade = useCallback(
    (id: string, name: string, color: string, isSelfPerformed?: boolean) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      setTrades((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                name: cleanName,
                color: color || t.color,
                is_self_performed:
                  isSelfPerformed !== undefined ? isSelfPerformed : t.is_self_performed,
              }
            : t
        )
      );
    },
    []
  );

  const deleteTrade = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      if (trades.length <= 1) {
        return { ok: false, error: 'Keep at least one trade.' };
      }
      const fallbackTrade = trades.find((t) => t.id !== id);
      if (!fallbackTrade) return { ok: false, error: 'Unable to delete trade.' };

      setScopeItems((prev) =>
        prev.map((s) => (s.trade_id === id ? { ...s, trade_id: fallbackTrade.id } : s))
      );
      setSubcontractors((prev) =>
        prev.map((sub) => (sub.trade_id === id ? { ...sub, trade_id: fallbackTrade.id } : sub))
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
  // SUBCONTRACTOR CRUD
  // =========================================================================

  const addSubcontractor = useCallback(
    (data: Omit<Subcontractor, 'id'>): Subcontractor | null => {
      const cleanName = data.name.trim();
      if (!cleanName || !data.trade_id) return null;
      const created: Subcontractor = {
        id: generateId('sub'),
        trade_id: data.trade_id,
        name: cleanName,
        ...(data.contact_name?.trim() ? { contact_name: data.contact_name.trim() } : {}),
        ...(data.phone?.trim() ? { phone: data.phone.trim() } : {}),
        ...(data.note?.trim() ? { note: data.note.trim() } : {}),
      };
      setSubcontractors((prev) => [...prev, created]);
      showToast(`Added subcontractor "${cleanName}"`);
      return created;
    },
    [showToast]
  );

  const updateSubcontractor = useCallback(
    (id: string, patch: Partial<Omit<Subcontractor, 'id'>>) => {
      setSubcontractors((prev) =>
        prev.map((sub) => {
          if (sub.id !== id) return sub;
          const nextName =
            patch.name !== undefined ? patch.name.trim() || sub.name : sub.name;
          const nextContact =
            patch.contact_name !== undefined ? patch.contact_name.trim() : sub.contact_name;
          const nextPhone =
            patch.phone !== undefined ? patch.phone.trim() : sub.phone;
          const nextNote = patch.note !== undefined ? patch.note.trim() : sub.note;
          return {
            id: sub.id,
            trade_id: patch.trade_id ?? sub.trade_id,
            name: nextName,
            ...(nextContact ? { contact_name: nextContact } : {}),
            ...(nextPhone ? { phone: nextPhone } : {}),
            ...(nextNote ? { note: nextNote } : {}),
          };
        })
      );
    },
    []
  );

  const deleteSubcontractor = useCallback(
    (id: string) => {
      const target = subcontractors.find((s) => s.id === id);
      setSubcontractors((prev) => prev.filter((s) => s.id !== id));
      setScopeItems((prev) =>
        prev.map((item) =>
          item.subcontractor_id === id ? { ...item, subcontractor_id: null } : item
        )
      );
      if (target) {
        showToast(`Removed subcontractor "${target.name}"`);
      }
    },
    [subcontractors, showToast]
  );

  // =========================================================================
  // BACKUP / RESTORE / SAMPLE DATA
  // =========================================================================

  const exportJson = useCallback((): ExportPayload => {
    return {
      version: 6,
      exported_at: new Date().toISOString(),
      projects,
      trades,
      subcontractors,
      schedule_items: scheduleItems,
      scope_items: scopeItems,
      tasks,
      documents,
      sort_prefs: sortPrefs,
    };
  }, [projects, trades, subcontractors, scheduleItems, scopeItems, tasks, documents, sortPrefs]);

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
      const cleanSubcontractors = normalizeSubcontractors(
        Array.isArray(data.subcontractors) ? data.subcontractors : [],
        cleanTrades
      );
      const validSubIds = new Set(cleanSubcontractors.map((sub) => sub.id));

      // Case A: 3-tier backup (`scope_items` + `tasks`)
      if (Array.isArray(data.scope_items) && Array.isArray(data.tasks)) {
        const cleanGroups = normalizeScheduleGroups(
          Array.isArray(data.schedule_items) ? data.schedule_items : [],
          cleanProjects
        );
        const groupIdSet = new Set(cleanGroups.map((g) => g.id));
        const cleanScopes = normalizeScopeItems(
          data.scope_items,
          cleanProjects,
          cleanTrades,
          groupIdSet,
          validSubIds
        );
        const scopeIdSet = new Set(cleanScopes.map((s) => s.id));
        const cleanTasks = normalizeTasks(data.tasks, cleanProjects, scopeIdSet, false);
        const taskMap = new Map(cleanTasks.map((t) => [t.id, t]));
        const cleanDocs = normalizeDocuments(
          Array.isArray(data.documents) ? data.documents : [],
          cleanProjects,
          cleanTrades,
          groupIdSet,
          scopeIdSet,
          taskMap,
          false
        );

        setProjects(cleanProjects);
        setTrades(cleanTrades);
        setSubcontractors(cleanSubcontractors);
        setScheduleItems(cleanGroups);
        setScopeItems(cleanScopes);
        setTasks(cleanTasks);
        setDocuments(cleanDocs);
        if (data.sort_prefs) {
          setSortPrefs(normalizeSortPrefs(data.sort_prefs));
        }
        try {
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
        } catch {
          // ignore
        }
        showToast(
          `Restored ${cleanGroups.length} groups, ${cleanScopes.length} scopes & ${cleanTasks.length} tasks`
        );
        return { ok: true };
      }

      // Case B: Older 2-table backup (`schedule_items` + `tasks`, no `scope_items`)
      if (Array.isArray(data.schedule_items) && Array.isArray(data.tasks)) {
        const migrated = migrateTwoTablePayloadToThreeTier(
          data.schedule_items,
          data.tasks,
          Array.isArray(data.documents) ? data.documents : [],
          cleanProjects,
          cleanTrades,
          cleanSubcontractors
        );

        setProjects(cleanProjects);
        setTrades(cleanTrades);
        setSubcontractors(cleanSubcontractors);
        setScheduleItems(migrated.scheduleItems);
        setScopeItems(migrated.scopeItems);
        setTasks(migrated.tasks);
        setDocuments(migrated.documents);
        if (data.sort_prefs) {
          setSortPrefs(normalizeSortPrefs(data.sort_prefs));
        }
        try {
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
        } catch {
          // ignore
        }
        showToast(
          `Migrated backup: ${migrated.scopeItems.length} scopes, ${migrated.tasks.length} tasks & ${migrated.documents.length} docs`
        );
        return { ok: true };
      }

      // Case C: Legacy v1 backup (`items`)
      if (Array.isArray(data.items)) {
        const migrated = migrateLegacyV1ItemsPayload(
          data.items,
          cleanProjects,
          cleanTrades,
          Array.isArray(data.documents) ? data.documents : []
        );
        setProjects(cleanProjects);
        setTrades(cleanTrades);
        setSubcontractors(cleanSubcontractors);
        setScheduleItems(migrated.scheduleItems);
        setScopeItems(migrated.scopeItems);
        setTasks(migrated.tasks);
        setDocuments(migrated.documents);
        try {
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
          localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
        } catch {
          // ignore
        }
        showToast(
          `Migrated legacy backup: ${migrated.scopeItems.length} scopes, ${migrated.tasks.length} tasks`
        );
        return { ok: true };
      }

      return {
        ok: false,
        error:
          'JSON must include "scope_items" & "tasks" (or older "schedule_items" / "items") arrays.',
      };
    },
    [showToast]
  );

  const clearSampleData = useCallback(() => {
    setScheduleItems([]);
    setScopeItems([]);
    setTasks([]);
    setDocuments([]);
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
    } catch {
      // ignore
    }
    showToast('Cleared all schedule groups, scopes, tasks, and documents');
  }, [showToast]);

  const reloadSampleData = useCallback(() => {
    setProjects(DEFAULT_PROJECTS);
    setTrades(DEFAULT_TRADES);
    setSubcontractors(createSampleSubcontractors());
    setScheduleItems(createSampleScheduleGroups());
    setScopeItems(createSampleScopeItems());
    setTasks(createSampleTasks());
    setDocuments(createSampleDocuments());
    setSortPrefs({ ...DEFAULT_SORT_PREFS });
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V2, 'true');
      localStorage.setItem(STORAGE_KEYS.INITIALIZED_V3, 'true');
    } catch {
      // ignore
    }
    showToast('Loaded sample data');
  }, [showToast]);

  const value: StoreContextValue = {
    projects,
    trades,
    subcontractors,
    scheduleItems,
    scopeItems,
    tasks,
    documents,
    theme,
    sortPrefs,
    toast,
    hasLegacyBackup,
    getLegacyBackupRaw,
    hasPreV8Backup,
    getPreV8BackupRaw,
    dismissToast,
    showToast,
    setTheme,
    setSortPref,
    addScheduleGroup,
    updateScheduleGroup,
    deleteScheduleGroup,
    toggleScheduleGroupCollapsed,
    reorderTopLevelSequence,
    addScopeItem,
    updateScopeItem,
    deleteScopeItem,
    markScopeItemDone,
    reopenScopeItem,
    setScopeItemStartDate,
    assignScopeToGroup,
    reorderScopeItem,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    reopenTask,
    toggleTaskWaiting,
    setTaskLocationTag,
    snoozeTask,
    promoteRadarTaskToNext,
    convertRadarTaskToScopeItem,
    reorderChildTask,
    promoteTaskToFront,
    reorderTaskInTab,
    addDocument,
    updateDocument,
    deleteDocument,
    linkDocumentToScopeItem,
    linkDocumentToScheduleGroup,
    addProject,
    updateProject,
    deleteProject,
    addTrade,
    updateTrade,
    deleteTrade,
    addSubcontractor,
    updateSubcontractor,
    deleteSubcontractor,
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
