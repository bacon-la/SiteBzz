import {
  DependencyEvaluation,
  ScheduleItem,
  ScheduleQueueSummary,
  TaskItem,
} from '../types';
import { formatShortDate, getEstimatedEndDate } from './dates';

/**
 * Evaluates schedule_item predecessor readiness and business-day schedule conflicts.
 * Never mutates or auto-shifts dates—only computes clear warning flags.
 */
export function evaluateScheduleDependencies(
  item: ScheduleItem,
  allScheduleItems: ScheduleItem[]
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

  const itemMap = new Map<string, ScheduleItem>();
  for (const candidate of allScheduleItems) {
    itemMap.set(candidate.id, candidate);
  }

  const resolvedDeps: ScheduleItem[] = [];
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
      if (blocker.stage !== 'scheduled' || !blocker.start_date) {
        conflictReasons.push(
          `Starts ${formatShortDate(item.start_date)}, while predecessor "${blocker.title}" is still unscheduled.`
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
            `Starts ${formatShortDate(item.start_date)}, before predecessor "${blocker.title}" finishes (${formatShortDate(blockerEnd)}).`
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
 * Summarizes the ordered child task queue for a given schedule_item.
 */
export function getScheduleTaskQueue(
  scheduleItemId: string,
  allTasks: TaskItem[]
): ScheduleQueueSummary {
  const allChildTasks = allTasks
    .filter((t) => t.schedule_item_id === scheduleItemId)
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
