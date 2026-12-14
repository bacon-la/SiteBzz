export type ItemType = 'Task' | 'CO' | 'Warranty' | 'Punch' | 'Milestone';
export type ItemStatus = 'Action' | 'Waiting' | 'Radar' | 'Done';
export type ItemStage = 'none' | 'planned' | 'scheduled';
export type ThemeMode = 'dark' | 'light';
export type MainTab = 'Action' | 'Waiting' | 'Radar' | 'Schedule' | 'Docs';
export type ScheduleSubView = 'sequence' | '14day';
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

export interface WorkItem {
  id: string;
  project_id: string;
  trade_id: string;
  title: string;
  type: ItemType;
  status: ItemStatus;
  stage: ItemStage;
  scheduled_date: string | null; // YYYY-MM-DD or null
  sort_order: number;
  depends_on: string[];
  note: string;
  created_at: string; // ISO
  status_updated_at: string; // ISO
}

export interface ProjectDocument {
  id: string;
  project_id: string;
  trade_id: string;
  item_id: string | null;
  title: string;
  doc_type: DocType;
  url: string;
  note: string;
  updated_at: string; // ISO
}

export interface DependencyEvaluation {
  hasDependencies: boolean;
  openBlockers: WorkItem[];
  completedBlockers: WorkItem[];
  isReady: boolean;
  isBlocked: boolean;
  hasConflict: boolean;
  conflictReasons: string[];
}

export interface ExportPayload {
  version: number;
  exported_at: string;
  projects: Project[];
  trades: Trade[];
  items: WorkItem[];
  documents: ProjectDocument[];
}

export const ITEM_TYPES: ItemType[] = ['Task', 'CO', 'Warranty', 'Punch', 'Milestone'];
export const ITEM_STATUSES: ItemStatus[] = ['Action', 'Waiting', 'Radar', 'Done'];
export const ITEM_STAGES: ItemStage[] = ['none', 'planned', 'scheduled'];
export const DOC_TYPES: DocType[] = [
  'Contract',
  'Proposal',
  'Cost Sheet',
  'CO',
  'Plan/Spec',
  'Other',
];
