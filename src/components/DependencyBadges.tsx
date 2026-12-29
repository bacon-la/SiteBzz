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
          className={`inline-flex items-center gap-1 rounded bg-[#80ad95]/20 font-semibold text-[#2e6c4a] dark:bg-[#80ad95]/25 dark:text-[#80ad95] ${
            compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-1.5 py-0.5 text-[12px]'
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
          className={`inline-flex items-center gap-1 rounded border border-[#d1dad5] bg-[#f2f5f3] font-semibold text-[#111a16] transition-colors hover:border-[#80ad95] dark:border-[#334155] dark:bg-slate-700/80 dark:text-slate-100 ${
            compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-1.5 py-0.5 text-[12px]'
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
          className={`inline-flex items-center gap-1 rounded border border-amber-500/60 bg-amber-100 font-bold text-amber-900 transition-colors hover:bg-amber-200 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300 ${
            compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-1.5 py-0.5 text-[12px]'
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
          className="absolute right-0 top-full z-40 mt-1 w-72 rounded-xl border border-[#d1dad5] bg-white p-2.5 text-xs shadow-xl dark:border-[#334155] dark:bg-[#1e293b]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[#111a16] dark:text-[#f8fafc]">
              Open Blockers ({evaluation.openBlockers.length})
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close blockers list"
              className="rounded p-0.5 text-[#42524a] hover:bg-[#f2f5f3] dark:text-[#94a3b8] dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="space-y-1">
            {evaluation.openBlockers.map((blocker) => (
              <li
                key={blocker.id}
                className="flex items-start gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-1.5 dark:border-[#334155] dark:bg-[#0f172a]"
              >
                <button
                  type="button"
                  onClick={() => markScheduleItemDone(blocker.id)}
                  aria-label={`Mark blocker "${blocker.title}" complete`}
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-[#d1dad5] bg-white text-transparent transition-colors hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-slate-500 dark:bg-[#1e293b]"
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
                  <span className="block truncate text-[13px] font-semibold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]">
                    {blocker.title}
                  </span>
                  <span className="font-mono-tabular block text-[12px] text-[#42524a] dark:text-[#94a3b8]">
                    {formatDurationLabel(blocker.duration_days)} ·{' '}
                    {blocker.start_date
                      ? `Starts ${formatShortDate(blocker.start_date)}`
                      : 'Planned'}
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
          className="absolute right-0 top-full z-40 mt-1 w-72 rounded-xl border border-amber-500/60 bg-white p-2.5 text-xs shadow-xl dark:bg-[#1e293b]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-amber-900 dark:text-amber-300">
              Schedule Conflict
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close conflict details"
              className="rounded p-0.5 text-[#42524a] hover:bg-[#f2f5f3] dark:text-[#94a3b8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="space-y-1 text-[12px] leading-snug text-[#42524a] dark:text-slate-300">
            {evaluation.conflictReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
          {evaluation.openBlockers.length > 0 && (
            <div className="mt-2 border-t border-[#d1dad5] pt-2 dark:border-[#334155]">
              <div className="space-y-1">
                {evaluation.openBlockers.map((blocker) => (
                  <div
                    key={blocker.id}
                    className="flex items-center gap-2 rounded-md bg-[#f2f5f3] px-2 py-1 dark:bg-[#0f172a]"
                  >
                    <button
                      type="button"
                      onClick={() => markScheduleItemDone(blocker.id)}
                      aria-label={`Mark blocker "${blocker.title}" complete`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 border-[#d1dad5] bg-white text-transparent transition-colors hover:border-[#80ad95] hover:bg-[#80ad95] hover:text-[#0c1d14] dark:border-slate-500 dark:bg-[#1e293b]"
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </button>
                    <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[#111a16] dark:text-slate-200">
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
