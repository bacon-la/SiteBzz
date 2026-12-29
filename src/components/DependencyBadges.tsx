import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Lock, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DependencyEvaluation, ScheduleItem } from '../types';
import { formatDurationLabel, formatShortDate } from '../utils/dates';

interface DependencyBadgesProps {
  evaluation: DependencyEvaluation;
  onOpenScheduleItem?: (item: ScheduleItem) => void;
  compact?: boolean;
}

export const DependencyBadges: React.FC<DependencyBadgesProps> = ({
  evaluation,
  onOpenScheduleItem,
  compact = false,
}) => {
  const { markScheduleItemDone } = useStore();
  const [openPopover, setOpenPopover] = useState<'blockers' | 'conflict' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openPopover]);

  useEffect(() => {
    if (!evaluation.isBlocked && openPopover === 'blockers') {
      setOpenPopover(null);
    }
    if (!evaluation.hasConflict && openPopover === 'conflict') {
      setOpenPopover(null);
    }
  }, [evaluation.isBlocked, evaluation.hasConflict, openPopover]);

  if (!evaluation.hasDependencies) return null;

  return (
    <div ref={containerRef} className="relative inline-flex flex-wrap items-center gap-1.5">
      {evaluation.isReady && (
        <span
          className={`inline-flex items-center gap-1 rounded-md bg-emerald-500/15 font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          }`}
        >
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          <span>Ready</span>
        </span>
      )}

      {evaluation.isBlocked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpenPopover((prev) => (prev === 'blockers' ? null : 'blockers'));
          }}
          className={`inline-flex items-center gap-1 rounded-md bg-slate-200/80 font-medium text-slate-700 transition-colors hover:bg-slate-300/80 dark:bg-slate-700/80 dark:text-slate-200 dark:hover:bg-slate-600/80 ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          }`}
          title="Tap to check off open schedule blockers"
        >
          <Lock className="h-3 w-3 shrink-0" />
          <span>Blocked ({evaluation.openBlockers.length})</span>
        </button>
      )}

      {evaluation.hasConflict && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpenPopover((prev) => (prev === 'conflict' ? null : 'conflict'));
          }}
          className={`inline-flex items-center gap-1 rounded-md bg-amber-500/20 font-semibold text-amber-800 transition-colors hover:bg-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-500/30 ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          }`}
          title="Date conflict with predecessor — tap for details"
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          <span>Conflict</span>
        </button>
      )}

      {openPopover === 'blockers' && evaluation.openBlockers.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xl dark:border-[#334155] dark:bg-[#1e293b]"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-[#f8fafc]">
              Open Schedule Blockers ({evaluation.openBlockers.length})
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close blockers list"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mb-2 text-[11px] text-slate-500 dark:text-[#94a3b8]">
            Check off a predecessor to mark it complete and recalculate readiness.
          </p>
          <ul className="space-y-1.5">
            {evaluation.openBlockers.map((blocker) => (
              <li
                key={blocker.id}
                className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2 dark:border-[#334155]/70 dark:bg-[#0f172a]"
              >
                <button
                  type="button"
                  onClick={() => markScheduleItemDone(blocker.id)}
                  aria-label={`Mark blocker "${blocker.title}" complete`}
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-slate-300 bg-white text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a] hover:text-white dark:border-slate-500 dark:bg-[#1e293b] dark:hover:border-[#36784a] dark:hover:bg-[#36784a]"
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onOpenScheduleItem?.(blocker);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate font-semibold text-slate-900 hover:text-[#36784a] dark:text-[#f8fafc] dark:hover:text-emerald-400">
                    {blocker.title}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-[#94a3b8]">
                    <span className="font-mono-tabular">
                      {formatDurationLabel(blocker.duration_days)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {blocker.start_date
                        ? `Starts ${formatShortDate(blocker.start_date)}`
                        : 'Planned'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {openPopover === 'conflict' && evaluation.conflictReasons.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-amber-500/40 bg-white p-3 text-xs shadow-2xl dark:bg-[#1e293b]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-800 dark:text-amber-300">
              Schedule Conflict
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close conflict details"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {evaluation.conflictReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
          {evaluation.openBlockers.length > 0 && (
            <div className="mt-2.5 border-t border-slate-200 pt-2 dark:border-[#334155]">
              <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
                Mark blocker done to clear
              </span>
              <div className="space-y-1">
                {evaluation.openBlockers.map((blocker) => (
                  <div
                    key={blocker.id}
                    className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1.5 dark:bg-[#0f172a]"
                  >
                    <button
                      type="button"
                      onClick={() => markScheduleItemDone(blocker.id)}
                      aria-label={`Mark blocker "${blocker.title}" complete`}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-slate-300 bg-white text-transparent transition-colors hover:border-[#36784a] hover:bg-[#36784a] hover:text-white dark:border-slate-500 dark:bg-[#1e293b]"
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </button>
                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-slate-800 dark:text-slate-200">
                      {blocker.title}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
