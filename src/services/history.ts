// Every daily shift the player has started, in a compact form (about 13 KB a year), under
// "<ns>:history". It feeds the streak (engine/core/streak.ts) and the «Il tuo bancone» scene.
//
// Stored value: { v: 1, days: { "2026-12-01": [score, tips, served, customers, errors, combo, complete, ...] } }
// An empty array means "started, no customer done yet". New fields are only ever appended, so an
// older entry simply lacks them. When the key does not exist yet (players from before the streak
// feature) the history is seeded from the last saved daily record ("<ns>:daily").

import { computeStreak, streakRules, type StreakState } from '../engine/core/streak';
import type { ShiftSummary, ThemeDefinition } from '../engine/core/types';
import type { DailyRecord } from './dailyRecord';
import type { KeyValueStore } from './storage';

export const HISTORY_KEY = 'history';
export const HISTORY_VERSION = 1;
/** The one-attempt-per-day record (DAILY_KEY in dailyRecord.ts, which imports this file). */
const DAILY_RECORD_KEY = 'daily';

/** What is kept of one daily shift. */
export interface DayStats {
  score: number;
  tipsCents: number;
  served: number;
  customers: number;
  errors: number;
  maxCombo: number;
  complete: boolean;
}

export interface History {
  /** Date key → stats of that day's daily shift (null: started, nothing to show yet). */
  days: Map<string, DayStats | null>;
}

interface StoredHistory {
  v: number;
  days: Record<string, number[]>;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function packDay(s: DayStats | null): number[] {
  if (!s) return [];
  return [s.score, s.tipsCents, s.served, s.customers, s.errors, s.maxCombo, s.complete ? 1 : 0];
}

export function unpackDay(a: unknown): DayStats | null {
  if (!Array.isArray(a) || a.length < 7 || !a.slice(0, 7).every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [score, tipsCents, served, customers, errors, maxCombo, complete] = a as number[];
  return { score, tipsCents, served, customers, errors, maxCombo, complete: complete === 1 };
}

export function statsOf(summary: ShiftSummary): DayStats {
  return {
    score: summary.score,
    tipsCents: summary.totalTipsCents,
    served: summary.served,
    customers: summary.customers ?? summary.orders.length,
    errors: summary.errors,
    maxCombo: summary.maxCombo ?? 0,
    complete: summary.complete,
  };
}

/** Parses the stored value; anything unreadable is dropped (a broken entry, not the whole history). */
export function decodeHistory(raw: unknown): History | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<StoredHistory>;
  if (typeof r.v !== 'number' || !r.days || typeof r.days !== 'object') return null;
  const days = new Map<string, DayStats | null>();
  for (const [key, value] of Object.entries(r.days)) {
    if (DATE.test(key) && Array.isArray(value)) days.set(key, unpackDay(value));
  }
  return { days };
}

export function encodeHistory(h: History): StoredHistory {
  const days: Record<string, number[]> = {};
  for (const key of [...h.days.keys()].sort()) days[key] = packDay(h.days.get(key) ?? null);
  return { v: HISTORY_VERSION, days };
}

/** The history, created (and saved) from the last daily record the first time. */
export function readHistory(storage: KeyValueStore): History {
  const stored = decodeHistory(storage.get<unknown>(HISTORY_KEY, null));
  if (stored) return stored;
  const h: History = { days: new Map() };
  const daily = storage.get<Partial<DailyRecord> | null>(DAILY_RECORD_KEY, null);
  if (daily && typeof daily.dateKey === 'string' && DATE.test(daily.dateKey) && (daily.status === 'started' || daily.status === 'done')) {
    h.days.set(daily.dateKey, daily.summary && Array.isArray(daily.summary.orders) ? statsOf(daily.summary) : null);
    storage.set(HISTORY_KEY, encodeHistory(h));
  }
  return h;
}

/** The daily shift of `dateKey` was started: the day counts for the streak from now on. */
export function recordDailyStart(storage: KeyValueStore, dateKey: string): void {
  const h = readHistory(storage);
  if (!h.days.has(dateKey)) h.days.set(dateKey, null);
  storage.set(HISTORY_KEY, encodeHistory(h));
}

/** After every customer and at the end of a daily shift. */
export function recordDailySummary(storage: KeyValueStore, summary: ShiftSummary): void {
  if (summary.mode !== 'daily') return;
  const h = readHistory(storage);
  h.days.set(summary.dateKey, statsOf(summary));
  storage.set(HISTORY_KEY, encodeHistory(h));
}

/** The streak on `today` (a Rome date key) from the saved history. */
export function readStreak(storage: KeyValueStore, theme: Pick<ThemeDefinition, 'streak'>, today: string): StreakState {
  return computeStreak(readHistory(storage).days.keys(), today, streakRules(theme.streak));
}

export interface HistoryRecords {
  daysPlayed: number;
  avgScore: number;
  bestScore: number;
  bestTipsCents: number;
  bestCombo: number;
  totalTipsCents: number;
}

/** Records for «Il tuo bancone» (days with no stats yet count as played, not in the averages). */
export function historyRecords(h: History): HistoryRecords {
  const stats = [...h.days.values()].filter((s): s is DayStats => s !== null);
  const max = (f: (s: DayStats) => number) => stats.reduce((m, s) => Math.max(m, f(s)), 0);
  return {
    daysPlayed: h.days.size,
    avgScore: stats.length ? Math.round(stats.reduce((a, s) => a + s.score, 0) / stats.length) : 0,
    bestScore: max((s) => s.score),
    bestTipsCents: max((s) => s.tipsCents),
    bestCombo: max((s) => s.maxCombo),
    totalTipsCents: stats.reduce((a, s) => a + s.tipsCents, 0),
  };
}
