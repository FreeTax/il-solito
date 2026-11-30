import { describe, expect, it } from 'vitest';
import { make } from './helpers';
import { mulberry32 } from '../src/engine/core/rng';
import { ARRIVE_MS, LEAVE_MS, ShiftController, difficultyWeight, generateShiftPlan } from '../src/engine/core/shift';
import theme from '../src/themes/bar';

describe('generateShiftPlan', () => {
  const plan = generateShiftPlan(theme, mulberry32(123));
  it('has the configured number of customers from the pool', () => {
    expect(plan).toHaveLength(theme.shift.customers);
    for (const o of plan) expect(theme.shift.recipePool).toContain(o.recipe);
  });
  it('patience shrinks during the shift (speed goes up)', () => {
    const base = (i: number) => plan[i].patienceSec / theme.customers.find((c) => c.id === plan[i].customerType)!.patienceMul;
    expect(base(0)).toBeCloseTo(theme.shift.patienceSec.start, 0);
    expect(base(plan.length - 1)).toBeCloseTo(theme.shift.patienceSec.end, 0);
  });
  it('easy recipes are favoured early, hard ones late', () => {
    expect(difficultyWeight(1, 0)).toBeGreaterThan(difficultyWeight(3, 0));
    expect(difficultyWeight(3, 1)).toBeGreaterThan(difficultyWeight(1, 1));
  });
});

function run(c: ShiftController, ms: number) {
  for (let t = 0; t < ms; t += 16) c.tick(16);
}

describe('ShiftController', () => {
  it('goes gap → arriving → ordering, serves, and moves to the next customer', () => {
    const plan = generateShiftPlan(theme, mulberry32(5)).slice(0, 2);
    const seen: string[] = [];
    const c = new ShiftController(theme, plan, {
      onArrive: () => seen.push('arrive'),
      onOrder: () => seen.push('order'),
      onServed: () => seen.push('served'),
      onLeft: () => seen.push('left'),
      onEnd: () => seen.push('end'),
    });
    run(c, plan[0].arrivalDelaySec * 1000 + ARRIVE_MS + 50);
    expect(c.phase).toBe('ordering');
    const recipeId = c.currentOrder!.recipe;
    const drink =
      recipeId === 'caffe' ? make('tazzina', ['espresso', 25])
      : recipeId === 'macchiato' ? make('tazzina', ['espresso', 25], ['milk', 15])
      : make('tazza_grande', ['espresso', 25], ['milk', 135]);
    const res = c.serve(drink)!;
    expect(res.record.outcome).toBe('perfect');
    expect(res.record.tipCents).toBeGreaterThan(0);
    expect(c.serve(drink)).toBeNull(); // already leaving
    run(c, LEAVE_MS + 50);
    expect(c.index).toBe(1);
    run(c, 60_000);
    expect(c.phase).toBe('done');
    expect(seen.slice(0, 4)).toEqual(['arrive', 'order', 'served', 'left']);
    expect(seen.at(-1)).toBe('end');
    expect(c.records).toHaveLength(2);
    expect(c.records[1].outcome).toBe('timeout');
  });
  it('a customer who runs out of patience leaves angry with no tip', () => {
    const plan = generateShiftPlan(theme, mulberry32(9)).slice(0, 1);
    const c = new ShiftController(theme, plan);
    run(c, plan[0].arrivalDelaySec * 1000 + ARRIVE_MS + plan[0].patienceSec * 1000 + 100);
    expect(c.records[0]).toMatchObject({ outcome: 'timeout', tipCents: 0, reaction: 'angry' });
  });
});
