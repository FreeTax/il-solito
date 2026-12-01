// The daily streak: how many days in a row the player has started the daily shift.
// Pure functions on Rome date keys ('YYYY-MM-DD', see daily.ts): no clock, no storage.
//
// Rules (the numbers come from the theme, see StreakRules):
// - a day counts as soon as its daily shift is started;
// - every `freezeEvery` days of streak the player earns a freeze (a "skip day" token, the theme
//   gives it a name), keeping at most `maxFreezes`;
// - a missed day uses a freeze if there is one (the streak survives but does not grow),
//   otherwise the streak goes back to 0;
// - today is never "missed": until midnight in Rome the streak is still alive.

import { romeDateKey } from './daily';
import type { StreakRules } from './types';

export const DEFAULT_STREAK_RULES: StreakRules = { freezeEvery: 7, maxFreezes: 2, milestones: [7, 30, 100] };

/** The theme's rules with the defaults filled in. */
export function streakRules(partial?: Partial<StreakRules>): StreakRules {
  return { ...DEFAULT_STREAK_RULES, ...partial };
}

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 of a date key (calendar arithmetic: no time zone, no DST). */
export function dayIndex(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function dateKeyOfIndex(index: number): string {
  return new Date(index * DAY_MS).toISOString().slice(0, 10);
}

/** The date key `n` calendar days after (or before, n < 0) `dateKey`. */
export function addDays(dateKey: string, n: number): string {
  return dateKeyOfIndex(dayIndex(dateKey) + n);
}

/** Calendar days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return dayIndex(b) - dayIndex(a);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayMon0(dateKey: string): number {
  return (dayIndex(dateKey) + 3) % 7; // 1970-01-01 was a Thursday
}

export type DayMark = 'played' | 'frozen' | 'missed';

export interface StreakState {
  /** Days in a row up to today (today included if played; a missed today does not break it yet). */
  current: number;
  /** Longest streak ever. */
  best: number;
  /** Freezes in reserve now. */
  freezes: number;
  playedToday: boolean;
  /** Days between the first played day and yesterday that were not played. */
  marks: Map<string, DayMark>;
  /** Milestones reached by the best streak (prestige only). */
  milestones: number[];
}

/**
 * Replays every day from the first played one to `today` and returns the streak.
 * Days after `today` (a clock set back) are ignored.
 */
export function computeStreak(played: Iterable<string>, today: string, rules: StreakRules = DEFAULT_STREAK_RULES): StreakState {
  const days = new Set<number>();
  const end = dayIndex(today);
  for (const key of played) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const i = dayIndex(key);
    if (Number.isFinite(i) && i <= end) days.add(i);
  }
  const marks = new Map<string, DayMark>();
  let current = 0;
  let best = 0;
  let freezes = 0;
  const every = Math.max(1, Math.floor(rules.freezeEvery));
  const cap = Math.max(0, Math.floor(rules.maxFreezes));
  if (days.size > 0) {
    for (let d = Math.min(...days); d <= end; d++) {
      const key = dateKeyOfIndex(d);
      if (days.has(d)) {
        current++;
        if (current % every === 0) freezes = Math.min(cap, freezes + 1);
        best = Math.max(best, current);
        marks.set(key, 'played');
      } else if (d < end) {
        if (freezes > 0) {
          freezes--;
          marks.set(key, 'frozen');
        } else {
          current = 0;
          marks.set(key, 'missed');
        }
      }
    }
  }
  return {
    current,
    best,
    freezes,
    playedToday: days.has(end),
    marks,
    milestones: rules.milestones.filter((m) => best >= m),
  };
}

/** The streak right now, on the Rome calendar. */
export function streakAt(played: Iterable<string>, now: Date, rules?: StreakRules): StreakState {
  return computeStreak(played, romeDateKey(now), rules);
}

/** The milestone a streak of exactly `n` days has just reached, if any. */
export function milestoneReached(n: number, rules: StreakRules = DEFAULT_STREAK_RULES): number | null {
  return rules.milestones.includes(n) ? n : null;
}

/** A month of the calendar: its first day's date key, weekday of day 1 (Mon = 0) and length. */
export function monthInfo(year: number, month1: number): { first: string; offset: number; days: number } {
  const first = `${year}-${String(month1).padStart(2, '0')}-01`;
  const next = month1 === 12 ? `${year + 1}-01-01` : `${year}-${String(month1 + 1).padStart(2, '0')}-01`;
  return { first, offset: weekdayMon0(first), days: daysBetween(first, next) };
}

/** Year and month (1..12) `delta` months after the month of `dateKey`. */
export function shiftMonth(dateKey: string, delta: number): { year: number; month: number } {
  const [y, m] = dateKey.split('-').map(Number);
  const k = y * 12 + (m - 1) + delta;
  return { year: Math.floor(k / 12), month: (k % 12) + 1 };
}
