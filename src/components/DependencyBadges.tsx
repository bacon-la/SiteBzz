import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DependencyEvaluation, WorkItem } from '../types';
import { formatShortDate } from '../utils/dates';

interface DependencyBadgesProps {
  evaluation: DependencyEvaluation;
  onSelectBlocker?: (item: WorkItem) => void;
  compact?: boolean;
}

export const DependencyBadges: React.FC<DependencyBadgesProps> = ({
  evaluation,
  onSelectBlocker,
  compact = false,
}) => {
  const { markItemDone } = useStore();
  const [expanded, setExpanded] = useState(false);

  if (!evaluation.hasDependencies) {
    return null;
  }

  return (
    <div className="mt-2" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-2">
        {evaluation.isReady ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
            title="All dependencies are complete"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Ready</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:bg-slate-700/80 dark:text-amber-300 dark:hover:bg-slate-700"
            aria-expanded={expanded}
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span className="tabular-nums">Blocked ({evaluation.openBlockers.length})</span>
            {expanded ? (
              <ChevronUp className="h-3 w-3 shrink-0 opacity-75" />
            ) : (
              <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
            )}
          </button>
        )}

        {evaluation.hasConflict && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md bg-yellow-400/20 px-2 py-0.5 text-xs font-semibold text-yellow-800 transition-colors hover:bg-yellow-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:bg-yellow-400/20 dark:text-yellow-300 dark:hover:bg-yellow-400/30"
            title={evaluation.conflictReasons.join(' ')}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />
            {!compact && <span>Conflict</span>}
          </button>
        )}
      </div>

      {expanded && evaluation.isBlocked && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-[#334155] dark:bg-[#0f172a]/70">
          {evaluation.hasConflict && (
            <div className="mb-2 space-y-1 border-b border-slate-200 pb-2 text-yellow-800 dark:border-[#334155] dark:text-yellow-300">
              {evaluation.conflictReasons.map((reason, idx) => (
                <div key={idx} className="flex items-start gap-1.5 leading-snug">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />
                  <span>{reason}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#94a3b8]">
            <span>Open blockers ({evaluation.openBlockers.length})</span>
            <span className="font-normal opacity-80">Check off to unblock</span>
          </div>
          <ul className="space-y-1">
            {evaluation.openBlockers.map((blocker) => (
              <li
                key={blocker.id}
                className="flex items-center gap-1.5 rounded-md transition-colors hover:bg-slate-200/60 dark:hover:bg-[#1e293b]"
              >
                <button
                  type="button"
                  onClick={() => markItemDone(blocker.id)}
                  aria-label={`Mark blocker "${blocker.title}" complete`}
                  title="Mark blocker complete"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded border-2 border-slate-300 bg-transparent text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a]/15 hover:text-[#36784a] dark:border-slate-500 dark:hover:border-[#36784a]">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectBlocker?.(blocker)}
                  className="flex min-h-[36px] min-w-0 flex-1 items-center justify-between gap-2 py-1 pr-2 text-left"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-[#f8fafc]">
                    {blocker.title}
                  </span>
                  <span className="font-mono-tabular shrink-0 text-[11px] text-slate-500 dark:text-[#94a3b8]">
                    {blocker.scheduled_date
                      ? formatShortDate(blocker.scheduled_date)
                      : blocker.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
