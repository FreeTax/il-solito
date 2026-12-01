import { describe, expect, it } from 'vitest';
import { buildSummary } from '../src/engine/core/summary';
import type { OrderRecord } from '../src/engine/core/types';
import { DAILY_KEY, markDailyStarted, saveDailyProgress } from '../src/services/dailyRecord';
import {
  decodeHistory, encodeHistory, HISTORY_KEY, HISTORY_VERSION, historyRecords, packDay, readHistory, readStreak, unpackDay,
} from '../src/services/history';
import { createStorage, type StorageBackend } from '../src/services/storage';
import theme from '../src/themes/bar';

const rec = (tipCents: number): OrderRecord => ({
  index: 0, items: ['caffe'], customerType: 'pensionato', outcome: 'perfect', accuracy: 1, tipCents, reaction: 'happy', timeMs: 1000, combo: 1,
});

function memoryBackend(init: Record<string, string> = {}): StorageBackend & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('history (compact, versioned)', () => {
  it('packs a day into a short array and back', () => {
    const s = { score: 82, tipsCents: 340, served: 11, customers: 12, errors: 1, maxCombo: 6, complete: true };
    expect(packDay(s)).toEqual([82, 340, 11, 12, 1, 6, 1]);
    expect(unpackDay(packDay(s))).toEqual(s);
    expect(unpackDay([])).toBeNull();
    expect(unpackDay([1, 2, 'x', 4, 5, 6, 7])).toBeNull();
    // Fields added later are appended: an entry with more numbers still reads.
    expect(unpackDay([...packDay(s), 3, 4])).toEqual(s);
  });
  it('stays small: a year of days is about 13 KB', () => {
    const days = new Map(Array.from({ length: 365 }, (_, i) => [
      new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10),
      { score: 88, tipsCents: 1240, served: 12, customers: 12, errors: 0, maxCombo: 12, complete: true },
    ]));
    const size = JSON.stringify(encodeHistory({ days })).length;
    expect(size).toBeLessThan(25_000);
  });
  it('drops unreadable entries, keeps the rest', () => {
    const h = decodeHistory({ v: 1, days: { '2026-12-01': [50, 100, 6, 12, 6, 2, 1], 'bad': [1], '2026-12-02': 'x', '2026-12-03': [] } });
    expect([...h!.days.keys()]).toEqual(['2026-12-01', '2026-12-03']);
    expect(h!.days.get('2026-12-03')).toBeNull();
    expect(decodeHistory('nonsense')).toBeNull();
    expect(decodeHistory({ days: {} })).toBeNull();
  });
  it('records the day as soon as the daily shift starts, then its stats', () => {
    const s = createStorage('ilsolito', null);
    markDailyStarted(s, '2026-12-01');
    expect(s.get<unknown>(HISTORY_KEY, null)).toEqual({ v: HISTORY_VERSION, days: { '2026-12-01': [] } });
    expect(readStreak(s, theme, '2026-12-01')).toMatchObject({ current: 1, playedToday: true });
    saveDailyProgress(s, buildSummary(theme, 'daily', '2026-12-01', 1, [rec(40)], false));
    saveDailyProgress(s, buildSummary(theme, 'daily', '2026-12-01', 1, [rec(40), rec(60)], true));
    expect(readHistory(s).days.get('2026-12-01')).toMatchObject({ tipsCents: 100, served: 2, customers: 12, complete: true });
  });
  it('aggregates records', () => {
    const s = createStorage('ilsolito', null);
    markDailyStarted(s, '2026-12-01');
    saveDailyProgress(s, buildSummary(theme, 'daily', '2026-12-01', 1, [rec(40)], true));
    markDailyStarted(s, '2026-12-02');
    saveDailyProgress(s, buildSummary(theme, 'daily', '2026-12-02', 2, [rec(40), rec(90)], true));
    markDailyStarted(s, '2026-12-03'); // started, nothing done yet
    expect(historyRecords(readHistory(s))).toEqual({
      daysPlayed: 3, avgScore: 13, bestScore: 17, bestTipsCents: 130, bestCombo: 1, totalTipsCents: 170,
    });
  });
});

describe('history migration from the single daily record', () => {
  it('seeds the history from the last saved daily (players from before the streak)', () => {
    const summary = buildSummary(theme, 'daily', '2026-11-30', 0, [rec(50), rec(70)], true);
    const backend = memoryBackend({ [`ilsolito:${DAILY_KEY}`]: JSON.stringify({ dateKey: '2026-11-30', status: 'done', summary }) });
    const s = createStorage('ilsolito', backend);
    const h = readHistory(s);
    expect([...h.days.keys()]).toEqual(['2026-11-30']);
    expect(h.days.get('2026-11-30')).toMatchObject({ tipsCents: 120, served: 2, complete: true });
    // Written once, under the namespace, with its version.
    expect(JSON.parse(backend.data.get('ilsolito:history')!)).toEqual({ v: 1, days: { '2026-11-30': [17, 120, 2, 12, 0, 1, 1] } });
    // The streak carries over: played yesterday, today not yet.
    expect(readStreak(createStorage('ilsolito', backend), theme, '2026-12-01')).toMatchObject({ current: 1, playedToday: false });
  });
  it('a daily started but with no summary still counts as played', () => {
    const backend = memoryBackend({ 'ilsolito:daily': JSON.stringify({ dateKey: '2026-12-01', status: 'started' }) });
    const h = readHistory(createStorage('ilsolito', backend));
    expect(h.days.get('2026-12-01')).toBeNull();
    expect(h.days.size).toBe(1);
  });
  it('an old summary without "customers" uses the order count; garbage gives an empty history', () => {
    const old = { mode: 'daily', dateKey: '2026-11-30', dayNumber: 0, orders: [rec(40)], totalTipsCents: 40, served: 1, errors: 0, score: 9, titleKey: 'title.stagista', complete: false };
    const s = createStorage('a', memoryBackend({ 'a:daily': JSON.stringify({ dateKey: '2026-11-30', status: 'started', summary: old }) }));
    expect(readHistory(s).days.get('2026-11-30')).toMatchObject({ customers: 1, maxCombo: 0, complete: false });
    const g = createStorage('b', memoryBackend({ 'b:daily': '{"dateKey":42}' }));
    expect(readHistory(g).days.size).toBe(0);
  });
  it('an existing history is never overwritten by the daily record', () => {
    const backend = memoryBackend({
      'ilsolito:history': JSON.stringify({ v: 1, days: { '2026-11-28': [], '2026-11-29': [] } }),
      'ilsolito:daily': JSON.stringify({ dateKey: '2026-11-29', status: 'started' }),
    });
    expect([...readHistory(createStorage('ilsolito', backend)).days.keys()]).toEqual(['2026-11-28', '2026-11-29']);
  });
});
