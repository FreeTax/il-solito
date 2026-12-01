import { describe, expect, it } from 'vitest';
import {
  addDays, computeStreak, daysBetween, milestoneReached, monthInfo, shiftMonth, streakAt, streakRules, weekdayMon0,
} from '../src/engine/core/streak';
import { validateTheme } from '../src/engine/core/validateTheme';
import theme from '../src/themes/bar';

/** Consecutive date keys from `from`, `n` days long. */
const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe('streak: calendar arithmetic', () => {
  it('adds days across months, years and DST changes (no hours involved)', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28'); // spring forward in Rome
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2027-10-30', 2)).toBe('2027-11-01'); // fall back on the 31st
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2);
  });
  it('weekdays and month grids (Monday first)', () => {
    expect(weekdayMon0('2026-11-30')).toBe(0); // Monday
    expect(weekdayMon0('2026-12-06')).toBe(6); // Sunday
    expect(monthInfo(2026, 12)).toEqual({ first: '2026-12-01', offset: 1, days: 31 });
    expect(monthInfo(2028, 2).days).toBe(29);
    expect(shiftMonth('2026-12-15', 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth('2026-01-15', -1)).toEqual({ year: 2025, month: 12 });
  });
});

describe('streak: rules', () => {
  it('counts consecutive days; today not played yet keeps it alive', () => {
    const s = computeStreak(run('2026-12-01', 5), '2026-12-06');
    expect(s).toMatchObject({ current: 5, best: 5, playedToday: false, freezes: 0 });
    expect(computeStreak(run('2026-12-01', 6), '2026-12-06')).toMatchObject({ current: 6, playedToday: true });
  });
  it('a missed day without a freeze resets it', () => {
    const s = computeStreak([...run('2026-12-01', 3), '2026-12-05'], '2026-12-05');
    expect(s).toMatchObject({ current: 1, best: 3 });
    expect(s.marks.get('2026-12-04')).toBe('missed');
    expect(computeStreak(run('2026-12-01', 3), '2026-12-05').current).toBe(0); // yesterday and the day before: gone
  });
  it('earns a freeze every 7 days, keeps at most 2, and uses one per missed day', () => {
    expect(computeStreak(run('2026-12-01', 7), '2026-12-07').freezes).toBe(1);
    expect(computeStreak(run('2026-12-01', 14), '2026-12-14').freezes).toBe(2);
    expect(computeStreak(run('2026-12-01', 21), '2026-12-21').freezes).toBe(2); // capped
    // 7 days, skip the 8th, play the 9th: the freeze covers the gap, the streak does not grow on it.
    const s = computeStreak([...run('2026-12-01', 7), '2026-12-09'], '2026-12-09');
    expect(s).toMatchObject({ current: 8, freezes: 0 });
    expect(s.marks.get('2026-12-08')).toBe('frozen');
    // Two missed days with one freeze: the second one breaks it.
    const t = computeStreak([...run('2026-12-01', 7), '2026-12-10'], '2026-12-10');
    expect(t).toMatchObject({ current: 1, best: 7, freezes: 0 });
    expect([t.marks.get('2026-12-08'), t.marks.get('2026-12-09')]).toEqual(['frozen', 'missed']);
  });
  it('two freezes cover two missed days in a row', () => {
    const s = computeStreak([...run('2026-12-01', 14), '2026-12-17'], '2026-12-17');
    expect(s).toMatchObject({ current: 15, freezes: 0 });
  });
  it('uses the theme rules', () => {
    const rules = streakRules({ freezeEvery: 3, maxFreezes: 1 });
    expect(rules.milestones).toEqual([7, 30, 100]);
    expect(computeStreak(run('2026-12-01', 3), '2026-12-03', rules).freezes).toBe(1);
    expect(computeStreak(run('2026-12-01', 6), '2026-12-06', rules).freezes).toBe(1);
    expect(computeStreak(run('2026-12-01', 7), '2026-12-07', streakRules({ maxFreezes: 0 })).freezes).toBe(0);
  });
  it('milestones are reached by the best streak', () => {
    expect(computeStreak(run('2026-12-01', 30), '2026-12-30').milestones).toEqual([7, 30]);
    expect(milestoneReached(7)).toBe(7);
    expect(milestoneReached(8)).toBeNull();
    expect(computeStreak(run('2026-01-01', 100), '2026-04-10').milestones).toEqual([7, 30, 100]);
  });
  it('ignores future days and garbage', () => {
    const s = computeStreak(['2026-12-01', '2026-12-02', '2027-01-01', 'nonsense'], '2026-12-02');
    expect(s).toMatchObject({ current: 2, best: 2 });
    expect(computeStreak([], '2026-12-02')).toMatchObject({ current: 0, best: 0, freezes: 0, playedToday: false });
  });
});

describe('streak: Rome midnight and DST', () => {
  const played = ['2026-11-30']; // played on Monday 30/11 (Rome)
  it('just before Rome midnight is still the same day; just after, the next one', () => {
    // 22:59 UTC = 23:59 in Rome (winter, UTC+1): still the 30th, streak 1, played today.
    expect(streakAt(played, new Date('2026-11-30T22:59:00Z'))).toMatchObject({ current: 1, playedToday: true });
    // 23:01 UTC = 00:01 on the 1st in Rome: not played yet today, but alive.
    expect(streakAt(played, new Date('2026-11-30T23:01:00Z'))).toMatchObject({ current: 1, playedToday: false });
    // A UTC device would still say the 30th; the Rome day decides.
    expect(streakAt(['2026-12-01'], new Date('2026-11-30T23:30:00Z')).playedToday).toBe(true);
  });
  it('a day played at 23:59 and the next at 00:01 (Rome) are consecutive', () => {
    const late = '2026-07-14'; // summer, UTC+2: 21:59Z = 23:59 in Rome
    const early = '2026-07-15'; // 22:01Z = 00:01 in Rome
    expect(streakAt([late, early], new Date('2026-07-14T22:01:00Z'))).toMatchObject({ current: 2, playedToday: true });
  });
  it('survives the spring-forward night (23-hour day) and the fall-back night (25-hour day)', () => {
    const spring = run('2027-03-26', 4); // 26, 27, 28 (DST starts), 29
    expect(streakAt(spring, new Date('2027-03-29T21:00:00Z'))).toMatchObject({ current: 4, playedToday: true });
    const fall = run('2027-10-29', 4); // 29, 30, 31 (DST ends), 1/11
    expect(streakAt(fall, new Date('2027-11-01T22:30:00Z'))).toMatchObject({ current: 4, playedToday: true });
    // 22:30Z on 31/10 is 23:30 in Rome (UTC+1 again): still the 31st.
    expect(streakAt(fall.slice(0, 3), new Date('2027-10-31T22:30:00Z')).playedToday).toBe(true);
    expect(streakAt(fall.slice(0, 3), new Date('2027-10-31T23:30:00Z')).playedToday).toBe(false);
  });
});

describe('streak: theme', () => {
  it('the bar names its freeze and milestones in both languages', () => {
    expect(validateTheme(theme)).toEqual([]);
    for (const lang of ['it', 'en'] as const) {
      expect(theme.i18n[lang]['streak.freeze']).toBe('Caffè sospeso');
      for (const m of streakRules(theme.streak).milestones) expect(theme.i18n[lang][`streak.milestone.${m}`]).toBeTruthy();
    }
  });
  it('rejects broken rules', () => {
    expect(validateTheme({ ...theme, streak: { freezeEvery: 0, milestones: [30, 7] } })).toEqual([
      'streak: freezeEvery must be at least 1',
      'streak: milestones must be positive and ascending',
    ]);
  });
});
