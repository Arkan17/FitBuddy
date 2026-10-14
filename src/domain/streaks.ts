/** Local calendar dates as YYYY-MM-DD. */
export type ISODate = string;

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  const [y, m, d] = date.split('-').map(Number);
  return toISODate(new Date(y, m - 1, d + days));
}

export interface StreakResult {
  /** Active days in the current run. Grace days are not counted as active. */
  days: number;
  graceDaysUsed: number;
}

/**
 * A forgiving streak: life happens, so a limited number of missed days per
 * 7-day stretch are bridged instead of resetting progress to zero. Today never
 * breaks the streak — the day isn't over yet.
 */
export function computeStreak(
  activeDates: Iterable<ISODate>,
  today: ISODate,
  graceDaysPerWeek = 1,
): StreakResult {
  const active = new Set(activeDates);
  let cursor = active.has(today) ? today : addDays(today, -1);
  let days = 0;
  let graceDaysUsed = 0;
  let graceLeft = graceDaysPerWeek;
  let walked = 0;

  // Walk backwards until we hit a gap we cannot bridge.
  for (;;) {
    if (walked > 0 && walked % 7 === 0) graceLeft = graceDaysPerWeek;
    if (active.has(cursor)) {
      days += 1;
    } else if (graceLeft > 0 && active.has(addDays(cursor, -1))) {
      // Only bridge a gap if there is activity on the other side of it.
      graceLeft -= 1;
      graceDaysUsed += 1;
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
    walked += 1;
  }
  return { days, graceDaysUsed };
}

/** Which of the last 7 days (oldest first, ending today) had any activity. */
export function lastSevenDays(activeDates: Iterable<ISODate>, today: ISODate): { date: ISODate; active: boolean }[] {
  const active = new Set(activeDates);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, active: active.has(date) };
  });
}

export function consistencyMessage(activeInLastSeven: number, streakDays: number): string {
  if (activeInLastSeven === 0) return 'Every journey starts with one day. Today is a great one to begin.';
  if (streakDays >= 7) return `${streakDays} days of showing up. That consistency is what builds results.`;
  if (activeInLastSeven >= 4) return `You showed up ${activeInLastSeven} of the last 7 days. Lovely rhythm.`;
  return `${activeInLastSeven} of the last 7 days. Small steps still count. Keep going.`;
}
