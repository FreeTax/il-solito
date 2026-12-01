import { describe, expect, it } from 'vitest';
import { make, recipe } from './helpers';
import { mulberry32 } from '../src/engine/core/rng';
import {
  ARRIVE_MS, IDLE_LEAD_MS, LEAVE_MS, ShiftController, difficultyWeight, generateShiftPlan, seatOrder, type SeatedCustomer,
} from '../src/engine/core/shift';
import type { CustomerOrder, PreparedDrink, ThemeDefinition } from '../src/engine/core/types';
import theme from '../src/themes/bar';

const perfectDrink = (id: string): PreparedDrink =>
  id === 'caffe' ? make('tazzina', ['espresso', 25])
  : id === 'macchiato' ? make('tazzina', ['espresso', 25], ['milk', 15])
  : make('tazza_grande', ['espresso', 25], ['milk', 135]);

function run(c: ShiftController, ms: number) {
  for (let t = 0; t < ms; t += 16) c.tick(16);
}

/** A hand-made plan: [customer type, items, patience, arrival]. */
function planOf(...rows: [string, string[], number, number][]): CustomerOrder[] {
  return rows.map(([customerType, items, patienceSec, arriveAtSec], index) => ({
    index, customerType, items, patienceSec, arriveAtSec, group: index,
  }));
}

describe('generateShiftPlan', () => {
  const plan = generateShiftPlan(theme, mulberry32(123));
  it('has the configured number of customers: a drink each, sometimes a pastry too', () => {
    expect(plan).toHaveLength(12);
    for (const o of plan) {
      expect(theme.shift.recipePool).toContain(o.items[0]);
      expect(o.items.length).toBeLessThanOrEqual(2);
      if (o.items[1]) expect(theme.shift.extraItem!.pool).toContain(o.items[1]);
    }
  });
  it('double orders get more patience and come more often late in the shift', () => {
    let early = 0;
    let late = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const p = generateShiftPlan(theme, mulberry32(seed));
      const generic = (o: (typeof p)[number]) => o.visit === undefined && o.items.length > 1;
      early += p.slice(0, 4).filter(generic).length;
      late += p.slice(-4).filter(generic).length;
      for (const o of p) {
        if (o.visit !== undefined) continue; // regulars order their usual (tested in regulars.test.ts)
        const type = theme.customers.find((c) => c.id === o.customerType)!;
        const base = o.patienceSec / type.patienceMul;
        const p01 = o.index / (p.length - 1);
        const expected = theme.shift.patienceSec.start + (theme.shift.patienceSec.end - theme.shift.patienceSec.start) * p01;
        expect(base / expected).toBeCloseTo(o.items.length > 1 ? 1.5 : 1, 1);
      }
    }
    expect(late).toBeGreaterThan(early * 1.5);
    expect(early).toBeGreaterThan(0);
  });
  it('patience shrinks during the shift (speed goes up)', () => {
    const people = [...theme.customers, ...(theme.regulars ?? [])];
    const base = (i: number) =>
      plan[i].patienceSec / people.find((c) => c.id === plan[i].customerType)!.patienceMul / (1 + 0.5 * (plan[i].items.length - 1));
    expect(base(0)).toBeCloseTo(theme.shift.patienceSec.start, 0);
    expect(base(plan.length - 1)).toBeCloseTo(theme.shift.patienceSec.end, 0);
  });
  it('arrival times only grow, and customers come in groups only in the rush', () => {
    for (const seed of [1, 2, 3, 4, 5, 99, 2026]) {
      const p = generateShiftPlan(theme, mulberry32(seed));
      for (let i = 1; i < p.length; i++) expect(p[i].arriveAtSec).toBeGreaterThan(p[i - 1].arriveAtSec);
      const sizes = new Map<number, number>();
      for (const o of p) sizes.set(o.group, (sizes.get(o.group) ?? 0) + 1);
      for (const o of p) {
        const progress = o.index / (p.length - 1);
        const size = sizes.get(o.group)!;
        if (progress < theme.shift.rush!.from) expect(size).toBe(1);
        expect(size).toBeLessThanOrEqual(theme.shift.rush!.groupSize.max);
      }
      // The rush has at least one real group.
      expect(Math.max(...sizes.values())).toBeGreaterThanOrEqual(2);
      // No twins inside a group.
      for (const g of new Set(p.map((o) => o.group))) {
        const types = p.filter((o) => o.group === g).map((o) => o.customerType);
        expect(new Set(types).size).toBe(types.length);
      }
    }
  });
  it('without seats and rush (old themes) every customer comes alone', () => {
    const solo: ThemeDefinition = { ...theme, shift: { ...theme.shift, seats: undefined, rush: undefined } };
    const p = generateShiftPlan(solo, mulberry32(7));
    expect(new Set(p.map((o) => o.group)).size).toBe(p.length);
  });
  it('easy recipes are favoured early, hard ones late', () => {
    expect(difficultyWeight(1, 0)).toBeGreaterThan(difficultyWeight(3, 0));
    expect(difficultyWeight(3, 1)).toBeGreaterThan(difficultyWeight(1, 1));
  });
  it('seats fill from the middle', () => {
    expect(seatOrder(3)).toEqual([1, 0, 2]);
    expect(seatOrder(1)).toEqual([0]);
    expect(seatOrder(4)).toEqual([1, 2, 0, 3]);
  });
});

describe('ShiftController', () => {
  it('runs a customer: arrive → order → served → leave → end', () => {
    const plan = planOf(['pensionato', ['caffe'], 30, 0.5]);
    const seen: string[] = [];
    const c = new ShiftController(theme, plan, {
      onArrive: () => seen.push('arrive'),
      onOrder: () => seen.push('order'),
      onItemServed: () => seen.push('item'),
      onDone: () => seen.push('done'),
      onLeft: () => seen.push('left'),
      onEnd: () => seen.push('end'),
    });
    run(c, 500 + ARRIVE_MS + 50);
    expect(c.ordering).toHaveLength(1);
    expect(c.ordering[0].seat).toBe(1); // middle seat
    const res = c.serve(perfectDrink('caffe'))!;
    expect(res.record).toMatchObject({ outcome: 'perfect', index: 0, items: ['caffe'], combo: 1 });
    expect(res.record!.tipCents).toBeGreaterThan(0);
    expect(c.serve(perfectDrink('caffe'))).toBeNull(); // nobody waiting any more
    run(c, LEAVE_MS + 50);
    expect(seen).toEqual(['arrive', 'order', 'item', 'done', 'left', 'end']);
    expect(c.done).toBe(true);
  });

  it('a customer who runs out of patience leaves angry with no tip', () => {
    const plan = planOf(['pensionato', ['caffe'], 5, 0.5]);
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 5000 + 100);
    expect(c.records[0]).toMatchObject({ outcome: 'timeout', tipCents: 0, reaction: 'angry' });
  });

  it('a full counter makes a queue outside, and waiting outside costs no patience', () => {
    const plan = planOf(
      ['pensionato', ['caffe'], 10, 0.5], ['impiegato', ['caffe'], 10, 0.6], ['studentessa', ['caffe'], 10, 0.7],
      ['turista', ['caffe'], 10, 0.8],
    );
    const queues: number[] = [];
    const c = new ShiftController(theme, plan, { onQueue: (q) => queues.push(q.length) });
    run(c, 1000);
    expect(c.seated.map((s) => s.order.index)).toEqual([1, 0, 2]); // by seat: left, middle, right
    expect(c.queue.map((o) => o.index)).toEqual([3]);
    // 8 s later the three at the counter are impatient; the one outside has not started yet.
    run(c, 8000);
    expect(c.queue).toHaveLength(1);
    // Serve the middle one: the seat frees after they walk away and the queue moves in.
    const served = c.serve(perfectDrink('caffe'))!;
    run(c, LEAVE_MS + 50);
    const newcomer = c.seated.find((s) => s.order.index === 3)!;
    expect(newcomer.seat).toBe(served.customer.seat);
    expect(c.queue).toHaveLength(0);
    run(c, ARRIVE_MS + 50);
    expect(c.patienceLeft(newcomer)).toBeGreaterThan(0.9);
    expect(Math.max(...queues)).toBe(1);
    expect(queues.at(-1)).toBe(0);
  });

  it('Serve gives the drink to who ordered it; on a tie to the least patient', () => {
    const plan = planOf(
      ['pensionato', ['caffe'], 40, 0.5], ['impiegato', ['cappuccino'], 40, 0.5], ['studentessa', ['caffe'], 20, 0.5],
    );
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 2000);
    const cap = c.serve(perfectDrink('cappuccino'))!;
    expect(cap.customer.order.index).toBe(1);
    const caffe = c.serve(perfectDrink('caffe'))!;
    expect(caffe.customer.order.index).toBe(2); // 20 s of patience: less left than the 40 s one
  });

  it('a drink that is right for someone never goes to a more impatient customer it is wrong for', () => {
    const plan = planOf(['pensionato', ['macchiato'], 10, 0.5], ['impiegato', ['caffe'], 40, 0.5]);
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 100);
    // Espresso only: wrong for the macchiato (missing milk), perfect for the caffè.
    const res = c.serve(perfectDrink('caffe'))!;
    expect(res.customer.order.index).toBe(1);
    expect(res.evaluation.outcome).toBe('perfect');
  });

  it('a wrong drink goes to the closest order and that customer leaves angry; the combo resets', () => {
    const plan = planOf(['pensionato', ['caffe'], 40, 0.5], ['impiegato', ['cappuccino'], 40, 0.5], ['signora', ['caffe'], 40, 0.5]);
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 100);
    c.serve(perfectDrink('caffe'));
    expect(c.combo).toBe(1);
    // A large cup with too little milk: wrong, meant for the cappuccino.
    const bad = c.serve(make('tazza_grande', ['espresso', 25], ['milk', 30]))!;
    expect(bad.customer.order.index).toBe(1);
    expect(bad.record).toMatchObject({ outcome: 'wrong', tipCents: 0, reaction: 'angry', combo: 0 });
    expect(c.combo).toBe(0);
    expect(c.maxCombo).toBe(1);
  });

  it('orders with more items: the customer waits for all of them', () => {
    const plan = planOf(['turista', ['cappuccino', 'caffe'], 40, 0.5]);
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 100);
    const first = c.serve(perfectDrink('caffe'))!;
    expect(first.item).toBe(1);
    expect(first.record).toBeNull();
    expect(c.ordering).toHaveLength(1);
    const second = c.serve(perfectDrink('cappuccino'))!;
    expect(second.record).toMatchObject({ outcome: 'perfect', items: ['cappuccino', 'caffe'] });
    // Two items tip about twice as much as one.
    const single = new ShiftController(theme, planOf(['turista', ['caffe'], 40, 0.5]));
    run(single, 500 + ARRIVE_MS + 100);
    const one = single.serve(perfectDrink('caffe'))!.record!.tipCents;
    expect(second.record!.tipCents).toBeGreaterThanOrEqual(one * 2 - 10);
  });

  it('combo: customers in a row without mistakes raise the tip', () => {
    const plan = planOf(['impiegato', ['caffe'], 40, 0.5], ['impiegato', ['caffe'], 40, 0.5], ['impiegato', ['caffe'], 40, 0.5]);
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 100);
    const tips = [0, 1, 2].map(() => c.serve(perfectDrink('caffe'))!.record!);
    expect(tips.map((r) => r.combo)).toEqual([1, 2, 3]);
    expect(tips[2].tipCents).toBeGreaterThan(tips[0].tipCents);
    expect(c.maxCombo).toBe(3);
  });

  it('records are sorted by customer, whatever the order they finish in', () => {
    const plan = planOf(['pensionato', ['caffe'], 40, 0.5], ['impiegato', ['cappuccino'], 40, 0.5]);
    const c = new ShiftController(theme, plan);
    run(c, 500 + ARRIVE_MS + 100);
    c.serve(perfectDrink('cappuccino'));
    c.serve(perfectDrink('caffe'));
    expect(c.records.map((r) => r.index)).toEqual([0, 1]);
  });

  it('with nobody in the bar the next customer walks in soon (no waiting for nobody)', () => {
    const plan = planOf(['pensionato', ['caffe'], 40, 0.5], ['impiegato', ['caffe'], 40, 60]);
    let arrivedAt = 0;
    const c = new ShiftController(theme, plan, {
      onArrive: (s: SeatedCustomer) => {
        if (s.order.index === 1) arrivedAt = c.clockMs;
      },
    });
    run(c, 500 + ARRIVE_MS + 100);
    c.serve(perfectDrink('caffe'));
    const before = c.clockMs;
    run(c, LEAVE_MS + IDLE_LEAD_MS + 200);
    // The clock jumped, the plan did not change.
    expect(arrivedAt).toBeGreaterThanOrEqual(60_000);
    expect(arrivedAt).toBeLessThan(60_020);
    expect(c.clockMs - before).toBeGreaterThan(50_000);
  });

  it('a whole generated shift ends with one record per customer', () => {
    const plan = generateShiftPlan(theme, mulberry32(42));
    const c = new ShiftController(theme, plan);
    // Serve whatever the most urgent customer wants, as soon as they order.
    for (let t = 0; t < 600_000 && !c.done; t += 16) {
      c.tick(16);
      const next = c.candidates().sort((a, b) => a.patienceLeft - b.patienceLeft)[0];
      if (next && t % 1600 === 0) c.serve(perfectDrink(next.recipe.id));
    }
    expect(c.done).toBe(true);
    expect(c.records.map((r) => r.index)).toEqual(plan.map((o) => o.index));
    expect(recipe('caffe')).toBeTruthy();
  });
});
