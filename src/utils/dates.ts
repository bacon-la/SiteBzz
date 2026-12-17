/**
 * Local date utilities (avoiding UTC midnight shift issues for YYYY-MM-DD dates)
 */

export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayString(): string {
  return toLocalDateString(new Date());
}

export function addDaysToDateString(baseDateStr: string, offsetDays: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offsetDays);
  return toLocalDateString(dt);
}

export function parseLocalDate(dateStr: string): Date {
  if (typeof dateStr !== 'string') return new Date(NaN);
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date(NaN);
  }
  const [y, m, d] = parts;
  return new Date(y, m - 1, d);
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Unscheduled';
  const dt = parseLocalDate(dateStr);
  if (Number.isNaN(dt.getTime())) return 'Unscheduled';
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatAgendaDayHeader(dateStr: string): {
  weekday: string;
  monthDay: string;
  isToday: boolean;
  isTomorrow: boolean;
  isWeekend: boolean;
} {
  const dt = parseLocalDate(dateStr);
  const todayStr = getTodayString();
  const tomorrowStr = addDaysToDateString(todayStr, 1);
  const dayOfWeek = dt.getDay();

  return {
    weekday: dt.toLocaleDateString(undefined, { weekday: 'short' }),
    monthDay: dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    isToday: dateStr === todayStr,
    isTomorrow: dateStr === tomorrowStr,
    isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
  };
}

export function getRolling14Days(): string[] {
  const today = getTodayString();
  const days: string[] = [];
  for (let i = 0; i < 14; i++) {
    days.push(addDaysToDateString(today, i));
  }
  return days;
}

export function getDaysWaiting(statusUpdatedAtIso: string): number {
  const updated = new Date(statusUpdatedAtIso);
  if (Number.isNaN(updated.getTime())) return 0;
  const now = new Date();
  const diffMs = now.getTime() - updated.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function isoDaysAgo(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  return dt.toISOString();
}
