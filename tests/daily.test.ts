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
    expect(planFor('2026-12-01').map((o) => `${o.customerType}:${o.items.join('+')}@${o.arriveAtSec}`)).toMatchSnapshot();
  });
});

describe('Rome midnight and DST (M4)', () => {
  it('autumn DST change: the day lasts 25 h', () => {
    // 2026-10-25: Rome goes from UTC+2 to UTC+1 at 03:00 local.
    expect(romeDateKey(new Date('2026-10-24T21:59:59Z'))).toBe('2026-10-24'); // 23:59:59 CEST
    expect(romeDateKey(new Date('2026-10-24T22:00:00Z'))).toBe('2026-10-25'); // 00:00 CEST
    expect(romeDateKey(new Date('2026-10-25T22:59:59Z'))).toBe('2026-10-25'); // 23:59:59 CET
    expect(msUntilRomeMidnight(new Date('2026-10-24T22:00:00Z'))).toBeCloseTo(25 * 3_600_000, -4);
  });
  it('spring DST change: the day lasts 23 h', () => {
    expect(msUntilRomeMidnight(new Date('2026-03-28T23:00:00Z'))).toBeCloseTo(23 * 3_600_000, -4);
  });
  it('one second before midnight the countdown is about one second', () => {
    const ms = msUntilRomeMidnight(new Date('2026-11-30T22:59:59Z'));
    expect(ms).toBeGreaterThan(0);
    expect(ms).toBeLessThanOrEqual(2000);
  });
  it('devices in different time zones get the same date and the same shift', () => {
    const saved = process.env.TZ;
    const instant = new Date('2026-12-01T06:00:00Z');
    const results: string[] = [];
    try {
      for (const tz of ['Europe/Rome', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
        process.env.TZ = tz;
        const key = romeDateKey(new Date(instant.getTime()));
        results.push(`${key}|${JSON.stringify(planFor(key))}`);
      }
    } finally {
      if (saved === undefined) delete process.env.TZ;
      else process.env.TZ = saved;
    }
    expect(new Set(results).size).toBe(1);
    expect(results[0].startsWith('2026-12-01|')).toBe(true);
  });
  it('the seed includes theme id and version', () => {
    expect(dailySeed('bar', 1, '2026-12-01')).not.toBe(dailySeed('bar', 2, '2026-12-01'));
    expect(dailySeed('bar', 1, '2026-12-01')).not.toBe(dailySeed('gelateria', 1, '2026-12-01'));
  });
});
