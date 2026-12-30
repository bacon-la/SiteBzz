export type ThemeMode = 'dark' | 'light';
export type MainTab = 'Next' | 'Waiting' | 'Radar' | 'Schedule' | 'Docs';
export type ScheduleSubView = 'sequence' | '14day';

export type ScheduleStage = 'planned' | 'scheduled';
export type ScopeStatus = 'open' | 'in_progress' | 'done';
export type ScheduleStatus = ScopeStatus;
export type TaskStatus = 'open' | 'radar' | 'done';

export type TaskPriority = 'high' | 'medium' | 'low';
export type LocationTag = 'site' | 'office' | null;
export type LocationFilter = 'all' | 'site' | 'office';
export type SortMode = 'auto' | 'manual';
export type SortTabKey = 'next' | 'waiting' | 'radar';

export interface SortPrefs {
  next: SortMode;
  waiting: SortMode;
  radar: SortMode;
}

export type DocType =
  | 'Contract'
  | 'Proposal'
  | 'Cost Sheet'
  | 'CO'
  | 'Plan/Spec'
  | 'Other';

export interface Project {
  id: string;
  name: string;
  short_code: string;
}

export interface Trade {
  id: string;
  name: string;
  color: string;
  is_self_performed: boolean;
}

export interface Subcontractor {
  id: string;
  trade_id: string;
  name: string;
  contact_name?: string;
  phone?: string;
  note?: string;
}

/**
 * Tier 1: Broad optional category/group (e.g., "Fireplace", "Kitchen").
 */
export interface ScheduleItem {
  id: string;
  project_id: string;
  title: string;
  sort_order: number;
  is_collapsed: boolean;
  note: string;
  created_at: string; // ISO
  updated_at: string; // ISO
}

/**
 * Tier 2: Actual trade-assigned, scheduled, dependency-linked work unit.
 * `schedule_item_id` is optional so simple items stay flat/standalone.
 */
export interface ScopeItem {
  id: string;
  project_id: string;
  schedule_item_id: string | null;
  trade_id: string;
  subcontractor_id: string | null;
  title: string;
  duration_days: number; // allows 0.5 increments, default 1, no small upper cap
  sort_order: number;
  stage: ScheduleStage;
  start_date: string | null; // YYYY-MM-DD or null
  depends_on: string[]; // array of scope_item IDs
  status: ScopeStatus;
  note: string;
  created_at: string; // ISO
  updated_at: string; // ISO
}

/**
 * Tier 3: Actionable mini-tasks (queue-head per scope_item or standalone).
 */
export interface TaskItem {
  id: string;
  project_id: string;
  scope_item_id: string | null;
  trade_id?: string | null; // used when standalone (scope_item_id === null)
  title: string;
  sort_order: number; // sequential workflow order inside a scope_item
  list_order: number; // manual display order in Next / Waiting / Radar
  priority: TaskPriority;
  due_date: string | null; // YYYY-MM-DD or null
  location_tag: LocationTag;
  waiting_on: boolean;
  status: TaskStatus;
  follow_up_date: string | null; // YYYY-MM-DD or null
  note: string;
  created_at: string; // ISO
  status_updated_at: string; // ISO
}

export interface ProjectDocument {
  id: string;
  project_id: string;
  trade_id: string;
  schedule_item_id: string | null; // optional group-level master doc
  scope_item_id: string | null; // optional scope-level doc
  task_id?: string | null;
  title: string;
  doc_type: DocType;
  url: string;
  note: string;
  updated_at: string; // ISO
}

export interface DependencyEvaluation {
  hasDependencies: boolean;
  openBlockers: ScopeItem[];
  completedBlockers: ScopeItem[];
  isReady: boolean;
  isBlocked: boolean;
  hasConflict: boolean;
  conflictReasons: string[];
}

export interface ScopeQueueSummary {
  allChildTasks: TaskItem[];
  openTasks: TaskItem[];
  doneTasks: TaskItem[];
  radarTasks: TaskItem[];
  activeTask: TaskItem | null;
  nextTask: TaskItem | null;
  remainingAfterActiveCount: number;
  allPrepDone: boolean;
}

export interface ExportPayload {
  version: number;
  exported_at: string;
  projects: Project[];
  trades: Trade[];
  subcontractors?: Subcontractor[];
  schedule_items: ScheduleItem[];
  scope_items: ScopeItem[];
  tasks: TaskItem[];
  documents: ProjectDocument[];
  sort_prefs?: SortPrefs;
}

export const DOC_TYPES: DocType[] = [
  'Contract',
  'Proposal',
  'Cost Sheet',
  'CO',
  'Plan/Spec',
  'Other',
];

export interface DurationPresetOption {
  days: number;
  label: string;
}

export const DURATION_PRESET_OPTIONS: DurationPresetOption[] = [
  { days: 0.5, label: '0.5d' },
  { days: 1, label: '1d' },
  { days: 2, label: '2d' },
  { days: 3, label: '3d' },
  { days: 4, label: '4d' },
  { days: 5, label: '1 wk (5d)' },
  { days: 10, label: '2 wk (10d)' },
  { days: 15, label: '3 wk (15d)' },
];

export const DURATION_PRESETS: number[] = DURATION_PRESET_OPTIONS.map((o) => o.days);

export const DEFAULT_SORT_PREFS: SortPrefs = {
  next: 'auto',
  waiting: 'auto',
  radar: 'auto',
};
