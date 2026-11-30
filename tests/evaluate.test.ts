import { describe, expect, it } from 'vitest';
import { evaluateDrink, judgeStep } from '../src/engine/core/evaluate';
import { marocchino } from './fixtures/marocchino';
import { make, OPTS, recipe } from './helpers';

const ev = (id: string, d: ReturnType<typeof make>) => evaluateDrink(recipe(id), d, OPTS);

describe('caffè', () => {
  it('perfect at the target', () => {
    const r = ev('caffe', make('tazzina', ['espresso', 25]));
    expect(r.outcome).toBe('perfect');
    expect(r.accuracy).toBe(1);
  });
  it('perfect at the edge of the tolerance, with lower accuracy', () => {
    const r = ev('caffe', make('tazzina', ['espresso', 30]));
    expect(r.outcome).toBe('perfect');
    expect(r.accuracy).toBeCloseTo(0.8);
  });
  it('acceptable within twice the tolerance', () => {
    const r = ev('caffe', make('tazzina', ['espresso', 33]));
    expect(r.outcome).toBe('acceptable');
    expect(r.accuracy).toBeGreaterThan(0.4);
    expect(r.accuracy).toBeLessThan(0.8);
  });
  it('wrong when far too long', () => {
    const r = ev('caffe', make('tazzina', ['espresso', 40]));
    expect(r.outcome).toBe('wrong');
    expect(r.reasons).toContain('out_of_range');
    expect(r.accuracy).toBe(0);
  });
  it('wrong in the large cup', () => {
    expect(ev('caffe', make('tazza_grande', ['espresso', 25])).reasons).toContain('wrong_container');
  });
  it('wrong with no container or empty', () => {
    expect(ev('caffe', make(null)).reasons).toEqual(expect.arrayContaining(['no_container', 'missing_step']));
    expect(ev('caffe', make('tazzina')).reasons).toContain('missing_step');
  });
  it('wrong with an ingredient not in the recipe', () => {
    expect(ev('caffe', make('tazzina', ['espresso', 25], ['cocoa', 1])).reasons).toContain('extra_ingredient');
  });
  it('two pours of espresso in a row count as one', () => {
    expect(ev('caffe', make('tazzina', ['espresso', 12], ['espresso', 13])).outcome).toBe('perfect');
  });
  it('wrong when it overflowed', () => {
    const r = ev('caffe', make('tazzina', ['espresso', 120]));
    expect(r.reasons).toContain('overflow');
  });
});

describe('macchiato (order matters)', () => {
  it('perfect: espresso then a little milk', () => {
    expect(ev('macchiato', make('tazzina', ['espresso', 24], ['milk', 16])).outcome).toBe('perfect');
  });
  it('wrong when milk goes first', () => {
    const r = ev('macchiato', make('tazzina', ['milk', 15], ['espresso', 25]));
    expect(r.outcome).toBe('wrong');
    expect(r.reasons).toContain('wrong_order');
    expect(r.reasons).not.toContain('missing_step');
  });
  it('wrong without milk', () => {
    expect(ev('macchiato', make('tazzina', ['espresso', 25])).reasons).toEqual(['missing_step']);
  });
  it('wrong with cocoa on top', () => {
    expect(ev('macchiato', make('tazzina', ['espresso', 25], ['milk', 15], ['cocoa', 1])).reasons).toContain(
      'extra_ingredient',
    );
  });
  it('acceptable with too much milk', () => {
    expect(ev('macchiato', make('tazzina', ['espresso', 25], ['milk', 25])).outcome).toBe('acceptable');
  });
});

describe('cappuccino (order does not matter, milk up to the line, optional cocoa)', () => {
  it('perfect without cocoa', () => {
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['milk', 135])).outcome).toBe('perfect');
  });
  it('perfect with one or two pinches of cocoa', () => {
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['milk', 135], ['cocoa', 1])).outcome).toBe('perfect');
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['milk', 135], ['cocoa', 2])).outcome).toBe('perfect');
  });
  it('acceptable with too much cocoa, wrong with far too much', () => {
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['milk', 135], ['cocoa', 3])).outcome).toBe('acceptable');
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['milk', 135], ['cocoa', 5])).outcome).toBe('wrong');
  });
  it('milk is judged by the final level, not by the amount', () => {
    // 30 ml espresso + 130 ml milk = level 160: right on the line.
    const r = ev('cappuccino', make('tazza_grande', ['espresso', 30], ['milk', 130]));
    expect(r.steps[1].actual).toBe(160);
    expect(r.outcome).toBe('perfect');
  });
  it('order does not matter', () => {
    expect(ev('cappuccino', make('tazza_grande', ['milk', 135], ['espresso', 25])).outcome).not.toBe('wrong');
  });
  it('wrong in the small cup or with milk well below the line', () => {
    expect(ev('cappuccino', make('tazzina', ['espresso', 25], ['milk', 60])).reasons).toContain('wrong_container');
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['milk', 80])).reasons).toContain('out_of_range');
  });
});

describe('marocchino (extra recipe, no engine change)', () => {
  const evm = (d: ReturnType<typeof make>) => evaluateDrink(marocchino, d, OPTS);
  it('perfect with cocoa at the bottom, with or without cocoa on top', () => {
    expect(evm(make('vetro', ['cocoa', 1], ['espresso', 25], ['milk', 75])).outcome).toBe('perfect');
    expect(evm(make('vetro', ['cocoa', 1], ['espresso', 25], ['milk', 75], ['cocoa', 1])).outcome).toBe('perfect');
  });
  it('wrong without the cocoa at the bottom', () => {
    expect(evm(make('vetro', ['espresso', 25], ['milk', 75], ['cocoa', 1])).outcome).toBe('wrong');
  });
  it('wrong when milk comes before espresso', () => {
    expect(evm(make('vetro', ['cocoa', 1], ['milk', 75], ['espresso', 25])).reasons).toContain('wrong_order');
  });
});

describe('judgeStep', () => {
  it('accuracy drops linearly through the bands', () => {
    const step = { ingredient: 'x', target: 100, tolerance: 10 };
    expect(judgeStep(step, 100, 2).accuracy).toBe(1);
    expect(judgeStep(step, 110, 2).accuracy).toBeCloseTo(0.8);
    expect(judgeStep(step, 120, 2).accuracy).toBeCloseTo(0.4);
    expect(judgeStep(step, 121, 2).band).toBe('out');
  });
  it('zero tolerance is perfect only when exact', () => {
    const step = { ingredient: 'x', target: 1, tolerance: 0 };
    expect(judgeStep(step, 1, 2).band).toBe('perfect');
    expect(judgeStep(step, 2, 2).band).toBe('out');
  });
});

describe('M8 menu', () => {
  const ev = (id: string, d: ReturnType<typeof make>) => evaluateDrink(recipe(id), d, OPTS);
  it('ristretto, caffè and lungo differ only in how much espresso', () => {
    expect(ev('ristretto', make('tazzina', ['espresso', 15])).outcome).toBe('perfect');
    expect(ev('ristretto', make('tazzina', ['espresso', 25])).outcome).toBe('wrong');
    expect(ev('lungo', make('tazzina', ['espresso', 40])).outcome).toBe('perfect');
    expect(ev('lungo', make('tazzina', ['espresso', 25])).outcome).toBe('wrong');
    expect(ev('caffe', make('tazzina', ['espresso', 40])).outcome).toBe('wrong');
  });
  it('caffè americano: espresso and hot water up to the line, in any order', () => {
    expect(ev('americano', make('tazza_grande', ['espresso', 25], ['water', 125])).outcome).toBe('perfect');
    expect(ev('americano', make('tazza_grande', ['water', 125], ['espresso', 25])).outcome).toBe('perfect');
    expect(ev('americano', make('tazza_grande', ['espresso', 25], ['milk', 125])).reasons).toContain('extra_ingredient');
    // The same cup with milk instead is a cappuccino, not an americano.
    expect(ev('cappuccino', make('tazza_grande', ['espresso', 25], ['water', 135])).outcome).toBe('wrong');
  });
  it('a cornetto: exactly one piece of the right kind on the saucer', () => {
    expect(ev('cornetto_crema', make('piattino', ['cornetto_crema', 1]))).toMatchObject({ outcome: 'perfect', accuracy: 1 });
    expect(ev('cornetto_crema', make('piattino', ['cornetto_crema', 2])).reasons).toContain('out_of_range');
    expect(ev('cornetto_crema', make('piattino', ['cornetto_vuoto', 1])).outcome).toBe('wrong');
    expect(ev('cornetto_crema', make('tazzina', ['cornetto_crema', 1])).reasons).toContain('wrong_container');
  });
  it('a picked piece adds no volume: the saucer never overflows from pastries', () => {
    const d = make('piattino', ['cornetto_vuoto', 1], ['cornetto_crema', 1]);
    expect(d.level).toBe(0);
    expect(d.overflowed).toBe(false);
    expect(d.segments.map((s) => s.ingredient)).toEqual(['cornetto_vuoto', 'cornetto_crema']);
  });
});
