import { describe, expect, it } from 'vitest';
import { comboMultiplier, computeTip, customerReaction, shiftScore, shiftTitle } from '../src/engine/core/scoring';
import theme from '../src/themes/bar';

const cfg = theme.scoring;

describe('tips', () => {
  it('no tip for a wrong drink', () => {
    expect(computeTip({ outcome: 'wrong', accuracy: 1, patienceLeft: 1, tipMul: 2, cfg })).toBe(0);
  });
  it('a fast perfect drink tips the most, rounded to 10 cents', () => {
    const fast = computeTip({ outcome: 'perfect', accuracy: 1, patienceLeft: 1, tipMul: 1, cfg });
    const slow = computeTip({ outcome: 'perfect', accuracy: 1, patienceLeft: 0.1, tipMul: 1, cfg });
    const meh = computeTip({ outcome: 'acceptable', accuracy: 0.6, patienceLeft: 1, tipMul: 1, cfg });
    expect(fast).toBe(50); // 30 × 1 × 1 × 1.5 = 45 cents → rounded to 50
    expect(fast).toBeGreaterThan(slow);
    expect(fast).toBeGreaterThan(meh);
    expect(fast % 10).toBe(0);
  });
});

describe('reactions', () => {
  it('happy, neutral, angry', () => {
    expect(customerReaction('perfect', 0.8, cfg)).toBe('happy');
    expect(customerReaction('perfect', 0.1, cfg)).toBe('neutral');
    expect(customerReaction('acceptable', 0.9, cfg)).toBe('neutral');
    expect(customerReaction('wrong', 1, cfg)).toBe('angry');
    expect(customerReaction('timeout', 0, cfg)).toBe('angry');
  });
});

describe('titles', () => {
  it('from Stagista to Re del bancone', () => {
    const all = (o: 'perfect' | 'acceptable' | 'wrong', a: number) => Array.from({ length: 10 }, () => ({ outcome: o, accuracy: a }));
    expect(shiftTitle(shiftScore(all('wrong', 0), 10), theme.titles).key).toBe('title.stagista');
    expect(shiftTitle(shiftScore(all('acceptable', 0.6), 10), theme.titles).key).toBe('title.garzone');
    expect(shiftTitle(shiftScore(all('perfect', 0.95), 10), theme.titles).key).toBe('title.re');
    expect(shiftScore(all('perfect', 1).slice(0, 5), 10)).toBe(50); // unfinished shift
  });
});

describe('combo', () => {
  it('the first customer of a streak gets no bonus, then +10% each up to +50%', () => {
    expect([0, 1, 2, 3, 6, 20].map((n) => comboMultiplier(n, cfg))).toEqual([1, 1, 1.1, 1.2, 1.5, 1.5]);
    expect(comboMultiplier(5, { ...cfg, combo: undefined })).toBe(1);
  });
  it('the combo and the number of items raise the tip', () => {
    const base = { outcome: 'perfect' as const, accuracy: 1, patienceLeft: 1, tipMul: 1, cfg };
    // Raw tip 45 cents: × 1.5 = 67.5 → 70 (the bonus applies before rounding).
    expect(computeTip(base)).toBe(50);
    expect(computeTip({ ...base, combo: 6 })).toBe(70);
    expect(computeTip({ ...base, items: 2 })).toBe(90); // 2 × 45
  });
});
