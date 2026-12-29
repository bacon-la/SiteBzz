export type ThemeMode = 'dark' | 'light';
export type MainTab = 'Next' | 'Waiting' | 'Radar' | 'Schedule' | 'Docs';
export type ScheduleSubView = 'sequence' | '14day';

export type OwnerType = 'sub' | 'me';
export type ScheduleStage = 'planned' | 'scheduled';
export type ScheduleStatus = 'open' | 'done';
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
}

export interface ScheduleItem {
  id: string;
  project_id: string;
  trade_id: string;
  title: string;
  owner_type: OwnerType;
  duration_days: number; // allows 0.5 increments, default 1
  sort_order: number;
  stage: ScheduleStage;
  start_date: string | null; // YYYY-MM-DD or null
  depends_on: string[]; // array of schedule_item IDs
  status: ScheduleStatus;
  note: string;
  created_at: string; // ISO
  updated_at: string; // ISO
}

export interface TaskItem {
  id: string;
  project_id: string;
  schedule_item_id: string | null;
  trade_id?: string | null; // used when standalone (schedule_item_id === null)
  title: string;
  sort_order: number; // sequential workflow order inside a schedule_item drawer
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
  schedule_item_id: string | null;
  task_id?: string | null;
  title: string;
  doc_type: DocType;
  url: string;
  note: string;
  updated_at: string; // ISO
}

export interface DependencyEvaluation {
  hasDependencies: boolean;
  openBlockers: ScheduleItem[];
  completedBlockers: ScheduleItem[];
  isReady: boolean;
  isBlocked: boolean;
  hasConflict: boolean;
  conflictReasons: string[];
}

export interface ScheduleQueueSummary {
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
  schedule_items: ScheduleItem[];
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

export const DURATION_PRESETS: number[] = [0.5, 1, 1.5, 2, 3, 5];

export const DEFAULT_SORT_PREFS: SortPrefs = {
  next: 'auto',
  waiting: 'auto',
  radar: 'auto',
};
