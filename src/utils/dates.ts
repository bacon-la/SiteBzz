/**
 * Local date & business-day (Mon–Fri) scheduling utilities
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

export function parseLocalDate(dateStr: string): Date {
  if (typeof dateStr !== 'string') return new Date(NaN);
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date(NaN);
  }
  const [y, m, d] = parts;
  return new Date(y, m - 1, d);
}

export function addDaysToDateString(baseDateStr: string, offsetDays: number): string {
  const dt = parseLocalDate(baseDateStr);
  if (Number.isNaN(dt.getTime())) return getTodayString();
  dt.setDate(dt.getDate() + offsetDays);
  return toLocalDateString(dt);
}

/**
 * Returns the next upcoming Monday strictly after baseDateStr.
 * (If baseDateStr is Monday, returns next week's Monday, i.e. +7 days.)
 */
export function getNextMondayString(baseDateStr: string = getTodayString()): string {
  const dt = parseLocalDate(baseDateStr);
  if (Number.isNaN(dt.getTime())) return getTodayString();
  const dow = dt.getDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const daysUntilMonday = dow === 1 ? 7 : (8 - dow) % 7 || 7;
  dt.setDate(dt.getDate() + daysUntilMonday);
  return toLocalDateString(dt);
}

export function addBusinessDaysToDateString(baseDateStr: string, businessDaysToAdd: number): string {
  const dt = parseLocalDate(baseDateStr);
  if (Number.isNaN(dt.getTime())) return getTodayString();
  let remaining = Math.max(0, Math.floor(businessDaysToAdd));
  while (remaining > 0) {
    dt.setDate(dt.getDate() + 1);
    const dow = dt.getDay();
    if (dow !== 0 && dow !== 6) {
      remaining--;
    }
  }
  return toLocalDateString(dt);
}

/**
 * Returns the list of YYYY-MM-DD dates spanned by a scheduled item across business days (Mon–Fri).
 * Partial durations (e.g., 0.5d) round up to 1 calendar day; 1.5d -> 2 business days; 10d -> 10 Mon–Fri days.
 */
export function getBusinessSpanDays(startDateStr: string | null, durationDays: number): string[] {
  if (!startDateStr) return [];
  const startDt = parseLocalDate(startDateStr);
  if (Number.isNaN(startDt.getTime())) return [];

  const totalDays = Math.max(
    1,
    Math.ceil(Number.isFinite(durationDays) && durationDays > 0 ? durationDays : 1)
  );
  const dates: string[] = [toLocalDateString(startDt)];

  const cursor = new Date(startDt.getTime());
  while (dates.length < totalDays) {
    cursor.setDate(cursor.getDate() + 1);
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) {
      dates.push(toLocalDateString(cursor));
    }
  }
  return dates;
}

export function getEstimatedEndDate(
  startDateStr: string | null,
  durationDays: number
): string | null {
  const span = getBusinessSpanDays(startDateStr, durationDays);
  if (span.length === 0) return null;
  return span[span.length - 1];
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

export function formatCompactMonthDay(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const dt = parseLocalDate(dateStr);
  if (Number.isNaN(dt.getTime())) return '';
  return `${dt.getMonth() + 1}/${dt.getDate()}`;
}

export function formatWeekdayMonthDay(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const dt = parseLocalDate(dateStr);
  if (Number.isNaN(dt.getTime())) return '';
  const weekday = dt.toLocaleDateString(undefined, { weekday: 'short' });
  return `${weekday} ${dt.getMonth() + 1}/${dt.getDate()}`;
}

export function formatDurationLabel(durationDays: number): string {
  const val = Number.isFinite(durationDays) && durationDays > 0 ? durationDays : 1;
  const rounded = Math.round(val * 10) / 10;
  if (rounded >= 5 && rounded % 5 === 0) {
    return `${rounded / 5}wk`;
  }
  return `${rounded}d`;
}

export function formatDurationDetailed(durationDays: number): string {
  const val = Number.isFinite(durationDays) && durationDays > 0 ? durationDays : 1;
  const rounded = Math.round(val * 10) / 10;
  const dayUnit = rounded === 1 ? 'bus. day' : 'bus. days';
  if (rounded >= 5 && rounded % 5 === 0) {
    const wks = rounded / 5;
    return `${wks} wk / ${rounded} ${dayUnit}`;
  }
  return `${rounded} ${dayUnit}`;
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
