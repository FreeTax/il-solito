import { describe, expect, it } from 'vitest';
import { bandCandidate } from '../src/engine/core/assign';
import { dailySeed } from '../src/engine/core/daily';
import { themeForShift, unlockedRecipes } from '../src/engine/core/progression';
import { mulberry32 } from '../src/engine/core/rng';
import { ARRIVE_MS, LEAVE_MS, ShiftController, generateShiftPlan } from '../src/engine/core/shift';
import { buildSummary, shareText } from '../src/engine/core/summary';
import type { CustomerOrder, ThemeDefinition } from '../src/engine/core/types';
import { validateTheme } from '../src/engine/core/validateTheme';
import theme from '../src/themes/bar';
import bubbletea from '../src/themes/bubbletea';
import { make } from './helpers';

const daily = themeForShift(theme, []);
const planFor = (dateKey: string, t: ThemeDefinition = daily) => generateShiftPlan(t, mulberry32(dailySeed(theme.id, theme.version, dateKey)));
const regularIds = new Set((theme.regulars ?? []).map((r) => r.id));
const run = (c: ShiftController, ms: number) => {
  for (let t = 0; t < ms; t += 16) c.tick(16);
};

describe('regulars in the plan', () => {
  it('the daily shift is the same on every device: same date → same regulars at the same places', () => {
    expect(planFor('2026-12-07')).toEqual(planFor('2026-12-07'));
    const who = (d: string) => planFor(d).filter((o) => o.visit !== undefined).map((o) => `${o.index}:${o.customerType}:${o.visit}`);
    expect(who('2026-12-07')).toEqual(who('2026-12-07'));
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map((d) => who(d).join());
    expect(new Set(days).size).toBeGreaterThan(1);
  });
  it('two regulars, three visits each, interleaved A B A B A B; the first visit is explicit', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const plan = generateShiftPlan(daily, mulberry32(seed));
      const regs = plan.filter((o) => o.visit !== undefined);
      expect(regs).toHaveLength(6);
      const [a, b] = [regs[0].customerType, regs[1].customerType];
      expect(a).not.toBe(b);
      expect(regs.map((o) => o.customerType)).toEqual([a, b, a, b, a, b]);
      expect(regs.map((o) => o.visit)).toEqual([0, 0, 1, 1, 2, 2]);
      for (const o of regs) expect(o.items).toEqual(theme.regulars!.find((r) => r.id === o.customerType)!.usual);
      // Generic customers keep their types.
      for (const o of plan) if (o.visit === undefined) expect(regularIds.has(o.customerType)).toBe(false);
    }
  });
  it('only regulars whose usual is on the menu: Marco (corretto) only once the corretto is unlocked', () => {
    const seen = (t: ThemeDefinition) => {
      const s = new Set<string>();
      for (let seed = 1; seed <= 300; seed++) for (const o of generateShiftPlan(t, mulberry32(seed))) if (o.visit !== undefined) s.add(o.customerType);
      return s;
    };
    expect(seen(daily).has('marco')).toBe(false);
    expect(seen(themeForShift(theme, unlockedRecipes(theme, 1e9))).has('marco')).toBe(true);
    expect(seen(daily).size).toBe(4);
  });
  it('the pinned daily plan of 2026-12-01 has its regulars in place (theme version 4)', () => {
    expect(theme.version).toBe(4);
    const regs = planFor('2026-12-01').filter((o) => o.visit !== undefined);
    expect(regs.map((o) => `${o.customerType}#${o.visit}`)).toMatchSnapshot();
  });
  it('a theme without regulars draws the same plan as before', () => {
    expect(generateShiftPlan(bubbletea, mulberry32(7)).some((o) => o.visit !== undefined)).toBe(false);
    expect(validateTheme(theme)).toEqual([]);
  });
});

/** Franco (ristretto) twice and a generic customer. */
function regularPlan(): CustomerOrder[] {
  return [
    { index: 0, customerType: 'franco', items: ['ristretto'], patienceSec: 30, arriveAtSec: 0.5, group: 0, visit: 0 },
    { index: 1, customerType: 'franco', items: ['ristretto'], patienceSec: 30, arriveAtSec: 1, group: 1, visit: 1 },
    { index: 2, customerType: 'pensionato', items: ['caffe'], patienceSec: 30, arriveAtSec: 1.2, group: 2 },
  ];
}
const ristretto = () => make('tazzina', ['espresso', 15]);

describe('regulars at the counter', () => {
  it('one person, one place: the second visit waits until the first has left', () => {
    const c = new ShiftController(daily, regularPlan());
    run(c, 1500 + ARRIVE_MS);
    expect(c.seated.map((s) => s.order.index).sort()).toEqual([0, 2]);
    expect(c.queue.map((o) => o.index)).toEqual([1]);
    c.serve(ristretto());
    run(c, LEAVE_MS + ARRIVE_MS + 100);
    expect(c.seated.map((s) => s.order.index).sort()).toEqual([1, 2]);
  });
  it('«il solito!»: hidden from the target band, remembered ×1.5', () => {
    const base = new ShiftController(daily, [{ ...regularPlan()[0], visit: 0 }]);
    run(base, 500 + ARRIVE_MS + 100);
    const first = base.serve(ristretto())!.record!;
    expect(first).toMatchObject({ outcome: 'perfect' });
    expect(first.usual).toBeUndefined();

    const c = new ShiftController(daily, [{ ...regularPlan()[1], arriveAtSec: 0.5 }]);
    run(c, 500 + ARRIVE_MS + 100);
    const cust = c.ordering[0];
    expect(cust.usual).toBe(true);
    expect(c.candidates()[0].hidden).toBe(true);
    expect(bandCandidate(make('tazzina'), c.candidates())).toBeNull();
    const rec = c.serve(ristretto())!.record!;
    expect(rec).toMatchObject({ outcome: 'perfect', usual: true, remembered: true });
    expect(rec.peeked).toBeUndefined();
    // Same patience left, same everything: 1.5 × the explicit visit's tip (rounded to 10 cents).
    expect(Math.abs(rec.tipCents - first.tipCents * 1.5)).toBeLessThanOrEqual(10);
  });
  it('a peek shows the order, halves the tip and does not count', () => {
    const c = new ShiftController(daily, [{ ...regularPlan()[1], arriveAtSec: 0.5 }]);
    run(c, 500 + ARRIVE_MS + 100);
    const cust = c.ordering[0];
    expect(c.peek(cust)).toBe(true);
    expect(c.peek(cust)).toBe(false); // once
    expect(c.candidates()[0].hidden).toBe(false);
    expect(bandCandidate(make('tazzina'), c.candidates())?.recipe.id).toBe('ristretto');
    const rec = c.serve(ristretto())!.record!;
    expect(rec).toMatchObject({ usual: true, peeked: true });
    expect(rec.remembered).toBeUndefined();
    const explicit = new ShiftController(daily, [{ ...regularPlan()[0] }]);
    run(explicit, 500 + ARRIVE_MS + 100);
    const tip = explicit.serve(ristretto())!.record!.tipCents;
    expect(Math.abs(rec.tipCents - tip / 2)).toBeLessThanOrEqual(10);
  });
  it('a wrong usual is not remembered; peeking a normal customer does nothing', () => {
    const c = new ShiftController(daily, [{ ...regularPlan()[1], arriveAtSec: 0.5 }, { ...regularPlan()[2], arriveAtSec: 0.5 }]);
    run(c, 500 + ARRIVE_MS + 100);
    const generic = c.ordering.find((x) => !x.usual)!;
    expect(c.peek(generic)).toBe(false);
    const rec = c.serve(make('tazzina', ['espresso', 40]))!; // a lungo: wrong for both
    expect(rec.record).toMatchObject({ outcome: 'wrong' });
    expect(rec.record!.remembered).toBeUndefined();
  });
});

describe('regulars on the receipt and in the shared text', () => {
  const rec = (over: object) => ({
    items: ['caffe'], customerType: 'franco', outcome: 'perfect' as const, accuracy: 1, tipCents: 50, reaction: 'happy' as const, timeMs: 1, ...over,
  });
  it('«Soliti ricordati N/M» counts the usual visits of the plan', () => {
    const records = [rec({ index: 0 }), rec({ index: 1, usual: true, remembered: true }), rec({ index: 2, usual: true, peeked: true })];
    const s = buildSummary(theme, 'daily', '2026-12-03', 3, records, true, 4);
    expect(s.regulars).toEqual({ remembered: 1, total: 4 });
    expect(buildSummary(theme, 'free', '2026-12-03', 0, [rec({})], true).regulars).toBeUndefined();
    const txt = shareText(theme, { ...s, streak: 3 }, { freeMode: 'Turno libero', tips: 'Mance', title: 'Barista', money: '€ 1,50' });
    expect(txt.split('\n').at(-1)).toBe('🔥 3 · 🔁 1/4');
    const free = shareText(theme, { ...s, mode: 'free' }, { freeMode: 'Turno libero', tips: 'Mance', title: 'Barista', money: '€ 1,50' });
    expect(free.split('\n').at(-1)).toBe('🔁 1/4');
  });
});
