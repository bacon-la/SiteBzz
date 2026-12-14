import { DependencyEvaluation, WorkItem } from '../types';
import { formatShortDate } from './dates';

/**
 * Evaluates dependency readiness, open blocker count, and schedule date conflicts.
 * Never mutates or auto-shifts dates—only computes clear warning states.
 */
export function evaluateItemDependencies(
  item: WorkItem,
  allItems: WorkItem[]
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

  const itemMap = new Map<string, WorkItem>();
  for (const candidate of allItems) {
    itemMap.set(candidate.id, candidate);
  }

  const resolvedDeps: WorkItem[] = [];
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

  const openBlockers = resolvedDeps.filter((dep) => dep.status !== 'Done');
  const completedBlockers = resolvedDeps.filter((dep) => dep.status === 'Done');
  const isBlocked = openBlockers.length > 0;
  const isReady = !isBlocked;

  const conflictReasons: string[] = [];

  if (item.scheduled_date && openBlockers.length > 0) {
    for (const blocker of openBlockers) {
      if (!blocker.scheduled_date) {
        conflictReasons.push(
          `Scheduled ${formatShortDate(item.scheduled_date)}, while blocker "${blocker.title}" is still unscheduled.`
        );
      } else if (item.scheduled_date < blocker.scheduled_date) {
        conflictReasons.push(
          `Scheduled ${formatShortDate(item.scheduled_date)}, earlier than blocker "${blocker.title}" (${formatShortDate(blocker.scheduled_date)}).`
        );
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
