import {
  DependencyEvaluation,
  ScopeItem,
  ScopeQueueSummary,
  TaskItem,
} from '../types';
import { formatShortDate, getEstimatedEndDate } from './dates';

/**
 * Formats a scope item title with "(in progress)" suffix when active.
 */
export function formatScopeTitleWithStatus(item: ScopeItem): string {
  return item.status === 'in_progress' ? `${item.title} (in progress)` : item.title;
}

/**
 * Returns all downstream non-done scope items whose depends_on includes `scopeId`.
 */
export function getBlockingScopeItems(
  scopeId: string,
  allScopeItems: ScopeItem[]
): ScopeItem[] {
  return allScopeItems
    .filter(
      (candidate) =>
        candidate.id !== scopeId &&
        candidate.status !== 'done' &&
        Array.isArray(candidate.depends_on) &&
        candidate.depends_on.includes(scopeId)
    )
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Evaluates scope_item predecessor readiness and business-day schedule conflicts.
 * An `in_progress` predecessor is still not done, so downstream items remain Blocked (N).
 * Never mutates or auto-shifts dates—only computes clear warning flags.
 */
export function evaluateScopeDependencies(
  item: ScopeItem,
  allScopeItems: ScopeItem[]
): DependencyEvaluation {
  const depIds = Array.isArray(item.depends_on) ? item.depends_on : [];
  if (depIds.length === 0) {
    return {
      hasDependencies: false,
      openBlockers: [],
      completedBlockers: [],
      isReady: true,
      isBlocked: false,
      hasConflict: false,
      conflictReasons: [],
    };
  }

  const itemMap = new Map<string, ScopeItem>();
  for (const candidate of allScopeItems) {
    itemMap.set(candidate.id, candidate);
  }

  const resolvedDeps: ScopeItem[] = [];
  for (const depId of depIds) {
    if (depId === item.id) continue;
    const found = itemMap.get(depId);
    if (found) {
      resolvedDeps.push(found);
    }
  }

  if (resolvedDeps.length === 0) {
    return {
      hasDependencies: false,
      openBlockers: [],
      completedBlockers: [],
      isReady: true,
      isBlocked: false,
      hasConflict: false,
      conflictReasons: [],
    };
  }

  const openBlockers = resolvedDeps.filter((dep) => dep.status !== 'done');
  const completedBlockers = resolvedDeps.filter((dep) => dep.status === 'done');
  const isBlocked = openBlockers.length > 0;
  const isReady = !isBlocked;

  const conflictReasons: string[] = [];

  if (item.stage === 'scheduled' && item.start_date && openBlockers.length > 0) {
    for (const blocker of openBlockers) {
      const label = formatScopeTitleWithStatus(blocker);
      if (blocker.stage !== 'scheduled' || !blocker.start_date) {
        conflictReasons.push(
          `Starts ${formatShortDate(item.start_date)}, while predecessor "${label}" is still unscheduled.`
        );
      } else {
        const blockerEnd =
          getEstimatedEndDate(blocker.start_date, blocker.duration_days) ??
          blocker.start_date;
        const startsBeforeFinish =
          item.start_date < blockerEnd ||
          (blocker.duration_days >= 1 && item.start_date <= blockerEnd);

        if (startsBeforeFinish) {
          conflictReasons.push(
            `Starts ${formatShortDate(item.start_date)}, before predecessor "${label}" finishes (${formatShortDate(blockerEnd)}).`
          );
        }
      }
    }
  }

  return {
    hasDependencies: true,
    openBlockers,
    completedBlockers,
    isReady,
    isBlocked,
    hasConflict: conflictReasons.length > 0,
    conflictReasons,
  };
}

/**
 * Summarizes the ordered child task queue for a given scope_item.
 */
export function getScopeTaskQueue(
  scopeItemId: string,
  allTasks: TaskItem[]
): ScopeQueueSummary {
  const allChildTasks = allTasks
    .filter((t) => t.scope_item_id === scopeItemId)
    .sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return (a.created_at ?? '').localeCompare(b.created_at ?? '');
    });

  const openTasks = allChildTasks.filter((t) => t.status === 'open');
  const doneTasks = allChildTasks.filter((t) => t.status === 'done');
  const radarTasks = allChildTasks.filter((t) => t.status === 'radar');

  const activeTask = openTasks[0] ?? null;
  const nextTask = openTasks[1] ?? null;
  const remainingAfterActiveCount = Math.max(0, openTasks.length - 1);
  const allPrepDone = openTasks.length === 0 && doneTasks.length > 0;

  return {
    allChildTasks,
    openTasks,
    doneTasks,
    radarTasks,
    activeTask,
    nextTask,
    remainingAfterActiveCount,
    allPrepDone,
  };
}
