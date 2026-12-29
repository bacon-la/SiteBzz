import React from 'react';
import { Calendar, MapPin, Phone } from 'lucide-react';
import { LocationTag, TaskPriority } from '../types';
import { formatCompactMonthDay, getTodayString } from '../utils/dates';

export function nextLocationTag(current: LocationTag): LocationTag {
  if (current === null) return 'site';
  if (current === 'site') return 'office';
  return null;
}

interface LocationChipProps {
  locationTag: LocationTag;
  onCycle?: () => void;
  showEmptyTrigger?: boolean;
}

export const LocationChip: React.FC<LocationChipProps> = ({
  locationTag,
  onCycle,
  showEmptyTrigger = false,
}) => {
  if (locationTag === 'site') {
    const cls =
      'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold tracking-wide leading-none border border-[#f59e0b] bg-[#fef3c7] text-[#92400e] dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300';
    return onCycle ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCycle();
        }}
        title="Tap to switch location tag (Site → Office → None)"
        className={`${cls} transition-opacity hover:opacity-85`}
      >
        <MapPin className="h-3 w-3 shrink-0" />
        <span>SITE</span>
      </button>
    ) : (
      <span className={cls}>
        <MapPin className="h-3 w-3 shrink-0" />
        <span>SITE</span>
      </span>
    );
  }

  if (locationTag === 'office') {
    const cls =
      'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold tracking-wide leading-none border border-[#38bdf8] bg-[#e0f2fe] text-[#075985] dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-300';
    return onCycle ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCycle();
        }}
        title="Tap to switch location tag (Office → None → Site)"
        className={`${cls} transition-opacity hover:opacity-85`}
      >
        <Phone className="h-3 w-3 shrink-0" />
        <span>OFFICE</span>
      </button>
    ) : (
      <span className={cls}>
        <Phone className="h-3 w-3 shrink-0" />
        <span>OFFICE</span>
      </span>
    );
  }

  if (showEmptyTrigger && onCycle) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCycle();
        }}
        title="Tag as Site or Office"
        className="inline-flex items-center rounded border border-dashed border-[#d1dad5] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#42524a] hover:border-[#80ad95] hover:text-[#2e6c4a] dark:border-[#334155] dark:text-[#94a3b8] dark:hover:text-[#80ad95]"
      >
        +Loc
      </button>
    );
  }

  return null;
};

export const PriorityBadge: React.FC<{ priority: TaskPriority }> = ({ priority }) => {
  if (priority === 'high') {
    return (
      <span className="inline-flex items-center rounded bg-[#fee2e2] px-1.5 py-0.5 text-[11px] font-bold leading-none tracking-wide text-[#dc2626] dark:bg-red-500/20 dark:text-red-300">
        HIGH
      </span>
    );
  }
  if (priority === 'low') {
    return (
      <span className="inline-flex items-center rounded bg-[#e8eeea] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#42524a] dark:bg-slate-700/70 dark:text-slate-400">
        LOW
      </span>
    );
  }
  return null;
};

export const DueDateLabel: React.FC<{ dueDate: string | null }> = ({ dueDate }) => {
  if (!dueDate) return null;
  const today = getTodayString();
  const isOverdue = dueDate < today;
  const isToday = dueDate === today;
  const formatted = formatCompactMonthDay(dueDate);
  if (!formatted) return null;

  const colorClass = isOverdue
    ? 'font-bold text-[#b91c1c] dark:text-red-400'
    : isToday
    ? 'font-bold text-[#b45309] dark:text-amber-300'
    : 'font-medium text-[#42524a] dark:text-[#94a3b8]';

  return (
    <span
      className={`font-mono-tabular inline-flex items-center gap-0.5 text-[13px] ${colorClass}`}
      title={isOverdue ? `Overdue (${dueDate})` : isToday ? 'Due today' : `Due ${dueDate}`}
    >
      <Calendar className="h-3 w-3 shrink-0" />
      <span>{isToday ? `Today (${formatted})` : formatted}</span>
    </span>
  );
};
