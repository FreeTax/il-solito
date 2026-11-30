// The daily shift: its seed comes from the calendar date in Europe/Rome, so every
// player gets the same customers on the same day without a server.

import { fnv1a32 } from './rng';

const ROME_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 'YYYY-MM-DD' of the given instant in Europe/Rome. */
export function romeDateKey(now: Date = new Date()): string {
  const parts: Record<string, string> = {};
  for (const p of ROME_DATE.formatToParts(now)) parts[p.type] = p.value;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function dailySeed(themeId: string, themeVersion: number, dateKey: string): number {
  return fnv1a32(`${themeId}|v${themeVersion}|${dateKey}`);
}

function dayIndex(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Day #1 is the epoch date; days before it give numbers ≤ 0. */
export function dayNumber(dateKey: string, epochKey: string): number {
  return dayIndex(dateKey) - dayIndex(epochKey) + 1;
}

/** Milliseconds until the next midnight in Europe/Rome (for the "come back tomorrow" countdown). */
export function msUntilRomeMidnight(now: Date = new Date()): number {
  const today = romeDateKey(now);
  // Binary search for the first instant whose Rome date differs from today (≤ 26h ahead, DST-safe).
  let lo = now.getTime();
  let hi = lo + 26 * 3_600_000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (romeDateKey(new Date(mid)) === today) lo = mid;
    else hi = mid;
  }
  return hi - now.getTime();
}
