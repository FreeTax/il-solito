import { describe, expect, it } from 'vitest';
import { buildSummary } from '../src/engine/core/summary';
import { DAILY_KEY, hasPlayedDaily, markDailyStarted, readDaily, saveDailyProgress } from '../src/services/dailyRecord';
import { createStorage } from '../src/services/storage';
import theme from '../src/themes/bar';

describe('daily record (one attempt per Rome date)', () => {
  it('is playable until started, then locked for that date only', () => {
    const s = createStorage('ilsolito', null);
    expect(hasPlayedDaily(s, '2026-12-01')).toBe(false);
    markDailyStarted(s, '2026-12-01');
    expect(readDaily(s, '2026-12-01')).toEqual({ dateKey: '2026-12-01', status: 'started' });
    expect(hasPlayedDaily(s, '2026-12-02')).toBe(false);
  });
  it('progress keeps the lock and stores the summary; the last customer sets done', () => {
    const s = createStorage('ilsolito', null);
    markDailyStarted(s, '2026-12-01');
    saveDailyProgress(s, buildSummary(theme, 'daily', '2026-12-01', 1, [], false));
    expect(readDaily(s, '2026-12-01')?.status).toBe('started');
    saveDailyProgress(s, buildSummary(theme, 'daily', '2026-12-01', 1, [], true));
    const r = readDaily(s, '2026-12-01');
    expect(r?.status).toBe('done');
    expect(r?.summary?.dayNumber).toBe(1);
  });
  it('treats garbage in storage as not played', () => {
    const s = createStorage('ilsolito', null);
    s.set(DAILY_KEY, 'nonsense');
    expect(hasPlayedDaily(s, '2026-12-01')).toBe(false);
    s.set(DAILY_KEY, { dateKey: '2026-12-01', status: 'weird' });
    expect(hasPlayedDaily(s, '2026-12-01')).toBe(false);
  });
  it('summaries saved before M7 (one "recipe" per order) still load', () => {
    const s = createStorage('old', null);
    const old = { dateKey: '2026-12-01', status: 'done', summary: { mode: 'daily', dateKey: '2026-12-01', dayNumber: 1, orders: [
      { recipe: 'caffe', customerType: 'pensionato', outcome: 'perfect', accuracy: 1, tipCents: 40, reaction: 'happy', timeMs: 1 },
    ], totalTipsCents: 40, served: 1, errors: 0, score: 10, titleKey: 'title.stagista', complete: true } };
    s.set(DAILY_KEY, old);
    expect(readDaily(s, '2026-12-01')?.summary?.orders[0].items).toEqual(['caffe']);
  });
});
