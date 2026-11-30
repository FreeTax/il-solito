import { describe, expect, it } from 'vitest';
import { dailySeed, dayNumber, msUntilRomeMidnight, romeDateKey } from '../src/engine/core/daily';
import { mulberry32 } from '../src/engine/core/rng';
import { generateShiftPlan } from '../src/engine/core/shift';
import theme from '../src/themes/bar';

const planFor = (dateKey: string) =>
  generateShiftPlan(theme, mulberry32(dailySeed(theme.id, theme.version, dateKey)));

describe('Rome date', () => {
  it('uses the Rome calendar day, not UTC', () => {
    expect(romeDateKey(new Date('2026-11-30T22:59:59Z'))).toBe('2026-11-30'); // 23:59:59 in Rome
    expect(romeDateKey(new Date('2026-11-30T23:00:00Z'))).toBe('2026-12-01'); // 00:00 in Rome
  });
  it('handles summer time (UTC+2)', () => {
    expect(romeDateKey(new Date('2026-07-14T21:59:00Z'))).toBe('2026-07-14');
    expect(romeDateKey(new Date('2026-07-14T22:00:00Z'))).toBe('2026-07-15');
  });
  it('the same instant gives the same day on devices in any time zone', () => {
    // romeDateKey only depends on the instant; Date objects carry no zone.
    const instant = Date.UTC(2026, 11, 24, 23, 30);
    expect(romeDateKey(new Date(instant))).toBe('2026-12-25');
  });
  it('day numbers start at the epoch', () => {
    expect(dayNumber('2026-12-01', '2026-12-01')).toBe(1);
    expect(dayNumber('2027-01-01', '2026-12-01')).toBe(32);
    expect(dayNumber('2027-03-29', '2027-03-27')).toBe(3); // across a DST change
  });
  it('counts down to Rome midnight', () => {
    expect(msUntilRomeMidnight(new Date('2026-11-30T22:00:00Z'))).toBeCloseTo(3_600_000, -4);
    // DST day: clocks jump forward, so midnight comes after 21.5 h, not 22.5 h.
    expect(msUntilRomeMidnight(new Date("2026-03-29T00:30:00Z"))).toBeCloseTo((21 * 60 + 30) * 60_000, -4);
  });
});

describe('daily shift determinism', () => {
  it('same date → same sequence', () => {
    expect(planFor('2026-12-01')).toEqual(planFor('2026-12-01'));
  });
  it('different dates → different sequences', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d) => JSON.stringify(planFor(d)));
    expect(new Set(days).size).toBe(days.length);
  });
  it('the first daily shift is pinned (a change here changes every player\'s day)', () => {
    expect(planFor('2026-12-01').map((o) => `${o.customerType}:${o.recipe}`)).toMatchSnapshot();
  });
});
