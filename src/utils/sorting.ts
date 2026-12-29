import { SortMode, TaskItem, TaskPriority } from '../types';

export const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/**
 * Auto-Sort Logic:
 * 1. priority: high -> medium -> low
 * 2. due_date: earliest YYYY-MM-DD first (null dates sorted after dated tasks)
 * 3. created_at: oldest timestamp first
 */
export function compareTasksAuto(a: TaskItem, b: TaskItem): number {
  const pDiff = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
  if (pDiff !== 0) return pDiff;

  const aDue = a.due_date;
  const bDue = b.due_date;
  if (aDue && bDue) {
    const dueCmp = aDue.localeCompare(bDue);
    if (dueCmp !== 0) return dueCmp;
  } else if (aDue && !bDue) {
    return -1;
  } else if (!aDue && bDue) {
    return 1;
  }

  return (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

/**
 * Manual order uses `list_order` (separate from sequential `sort_order`).
 */
export function compareTasksManual(a: TaskItem, b: TaskItem): number {
  const aOrder = Number.isFinite(a.list_order) ? a.list_order : 0;
  const bOrder = Number.isFinite(b.list_order) ? b.list_order : 0;
  if (aOrder !== bOrder) return aOrder - bOrder;
  return compareTasksAuto(a, b);
}

export function sortByTaskMode<T extends { task: TaskItem }>(
  entries: T[],
  mode: SortMode
): T[] {
  const copy = [...entries];
  if (mode === 'manual') {
    copy.sort((a, b) => compareTasksManual(a.task, b.task));
  } else {
    copy.sort((a, b) => compareTasksAuto(a.task, b.task));
  }
  return copy;
}

export function sortTasksList(tasks: TaskItem[], mode: SortMode): TaskItem[] {
  const copy = [...tasks];
  if (mode === 'manual') {
    copy.sort(compareTasksManual);
  } else {
    copy.sort(compareTasksAuto);
  }
  return copy;
}
