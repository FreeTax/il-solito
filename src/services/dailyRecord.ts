// One attempt per Rome date at the daily shift. A single storage key ("<ns>:daily") is
// overwritten every day, so there is nothing to clean up.
// The record is written as 'started' when the shift begins (a reload does not give a second
// try); GameScene updates the summary after every customer and sets 'done' at the end.

import type { ShiftSummary } from '../engine/core/types';
import type { KeyValueStore } from './storage';

export const DAILY_KEY = 'daily';

export interface DailyRecord {
  dateKey: string;
  status: 'started' | 'done';
  summary?: ShiftSummary;
}

function isRecord(v: unknown): v is DailyRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as Partial<DailyRecord>;
  return typeof r.dateKey === 'string' && (r.status === 'started' || r.status === 'done');
}

/** Today's record, or null if the daily shift of `dateKey` has not been started yet. */
export function readDaily(storage: KeyValueStore, dateKey: string): DailyRecord | null {
  const r = storage.get<unknown>(DAILY_KEY, null);
  return isRecord(r) && r.dateKey === dateKey ? r : null;
}

export function hasPlayedDaily(storage: KeyValueStore, dateKey: string): boolean {
  return readDaily(storage, dateKey) !== null;
}

/** Call right before starting the daily shift. */
export function markDailyStarted(storage: KeyValueStore, dateKey: string): void {
  storage.set<DailyRecord>(DAILY_KEY, { dateKey, status: 'started' });
}

/** Call after every customer (complete = false) and at the end of the shift (complete = true). */
export function saveDailyProgress(storage: KeyValueStore, summary: ShiftSummary): void {
  storage.set<DailyRecord>(DAILY_KEY, {
    dateKey: summary.dateKey,
    status: summary.complete ? 'done' : 'started',
    summary,
  });
}
