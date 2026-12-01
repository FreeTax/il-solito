import { describe, expect, it } from 'vitest';
import { dailySeed } from '../src/engine/core/daily';
import { evaluateDrink } from '../src/engine/core/evaluate';
import { difficultyTipMul, newlyUnlocked, nextUnlock, themeForShift, unlockedRecipes } from '../src/engine/core/progression';
import { mulberry32 } from '../src/engine/core/rng';
import { computeTip } from '../src/engine/core/scoring';
import { generateShiftPlan } from '../src/engine/core/shift';
import { targetBand } from '../src/engine/core/targets';
import { validateTheme } from '../src/engine/core/validateTheme';
import { GameEvents } from '../src/engine/core/events';
import { connectGameEvents } from '../src/services/gameHooks';
import { addTips, PROGRESS_KEY, readProgress } from '../src/services/progress';
import type { Services } from '../src/services';
import { createStorage } from '../src/services/storage';
import theme from '../src/themes/bar';
import bubbletea from '../src/themes/bubbletea';
import { make, OPTS, recipe } from './helpers';

const LATE = ['orzo', 'latte_macchiato', 'spremuta', 'corretto', 'shakerato'];
/** Locked recipes stay in the theme (old receipts name them) without their stations: only those may complain. */
const problemsBesides = (t: Parameters<typeof validateTheme>[0], locked: string[]) =>
  validateTheme(t).filter((p) => !locked.some((id) => p.startsWith(`recipe ${id}:`)));

describe('unlock thresholds (total tips, never spent)', () => {
  it('fast at first, then slower', () => {
    const steps = theme.progression!;
    expect(steps.map((s) => s.recipe)).toEqual(LATE);
    const gaps = steps.map((s, i) => s.tipsCents - (i ? steps[i - 1].tipsCents : 0));
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
  });
  it('unlocks at the threshold, not a cent before', () => {
    expect(unlockedRecipes(theme, 0)).toEqual([]);
    expect(unlockedRecipes(theme, 499)).toEqual([]);
    expect(unlockedRecipes(theme, 500)).toEqual(['orzo']);
    expect(unlockedRecipes(theme, 3000)).toEqual(['orzo', 'latte_macchiato', 'spremuta']);
    expect(unlockedRecipes(theme, 1e9)).toEqual(LATE);
    expect(nextUnlock(theme, 1600)).toEqual({ recipe: 'spremuta', tipsCents: 3000 });
    expect(nextUnlock(theme, 9000)).toBeNull();
  });
  it('reports what a shift unlocked (one shift can unlock two)', () => {
    expect(newlyUnlocked(theme, 300, 500)).toEqual(['orzo']);
    expect(newlyUnlocked(theme, 500, 600)).toEqual([]);
    expect(newlyUnlocked(theme, 1000, 3100)).toEqual(['latte_macchiato', 'spremuta']);
  });
  it('the M8 menu is always there; the phase-2 drinks are not in the base pool', () => {
    for (const id of LATE) expect(theme.shift.recipePool).not.toContain(id);
    expect(theme.shift.recipePool).toEqual(['caffe', 'ristretto', 'lungo', 'macchiato', 'cappuccino', 'americano', 'marocchino']);
  });
});

describe('the theme of a shift', () => {
  it('daily (nothing unlocked): no phase-2 stations, options or containers', () => {
    const t = themeForShift(theme, []);
    const ids = t.stations.map((s) => s.id);
    expect(ids).not.toContain('orzo');
    expect(ids).not.toContain('shaker');
    expect(ids).not.toContain('retrobanco');
    const shelf = t.stations.find((s) => s.interaction.kind === 'select')!;
    expect(shelf.interaction.kind === 'select' && shelf.interaction.options).toEqual(['tazzina', 'tazza_grande', 'vetro', 'piattino']);
    expect(t.shift.recipePool).toEqual(theme.shift.recipePool);
    expect(problemsBesides(t, LATE)).toEqual([]);
  });
  it('the daily plan does not depend on what the player unlocked', () => {
    const seed = dailySeed(theme.id, theme.version, '2026-12-05');
    expect(generateShiftPlan(themeForShift(theme, []), mulberry32(seed))).toEqual(generateShiftPlan(theme, mulberry32(seed)));
  });
  it('free shift: unlocked drinks join the pool with just what they need', () => {
    const t = themeForShift(theme, ['orzo', 'spremuta']);
    expect(t.shift.recipePool).toContain('orzo');
    expect(t.shift.recipePool).toContain('spremuta');
    expect(t.shift.recipePool).not.toContain('shakerato');
    const ids = t.stations.map((s) => s.id);
    expect(ids).toContain('orzo');
    expect(ids).not.toContain('shaker');
    const back = t.stations.find((s) => s.id === 'retrobanco')!;
    expect(back.interaction.kind === 'pick' && back.interaction.options).toEqual(['arancia']);
    const plans = Array.from({ length: 40 }, (_, i) => generateShiftPlan(t, mulberry32(i)).flatMap((o) => o.items));
    const seen = new Set(plans.flat());
    expect(seen.has('orzo') || seen.has('spremuta')).toBe(true);
    expect(seen.has('shakerato')).toBe(false);
    expect(problemsBesides(t, ['latte_macchiato', 'corretto', 'shakerato'])).toEqual([]);
    expect(validateTheme(themeForShift(theme, LATE))).toEqual([]);
  });
  it('a theme without progression is left alone', () => {
    expect(themeForShift(bubbletea, [])).toBe(bubbletea);
  });
});

describe('phase-2 recipes', () => {
  it('latte macchiato: milk first, then espresso', () => {
    expect(evaluateDrink(recipe('latte_macchiato'), make('vetro', ['milk', 80], ['espresso', 25]), OPTS).outcome).toBe('perfect');
    expect(evaluateDrink(recipe('latte_macchiato'), make('vetro', ['espresso', 25], ['milk', 55]), OPTS).outcome).toBe('wrong');
  });
  it('spremuta: four orange halves, counted in ml to the line', () => {
    expect(evaluateDrink(recipe('spremuta'), make('vetro', ['arancia', 4]), OPTS).outcome).toBe('perfect');
    expect(evaluateDrink(recipe('spremuta'), make('vetro', ['arancia', 3]), OPTS).outcome).toBe('wrong');
  });
  it('corretto: one drop of grappa (two is still okay)', () => {
    expect(evaluateDrink(recipe('corretto'), make('tazzina', ['espresso', 25], ['grappa', 1]), OPTS).outcome).toBe('perfect');
    expect(evaluateDrink(recipe('corretto'), make('tazzina', ['espresso', 25], ['grappa', 2]), OPTS).outcome).toBe('acceptable');
    expect(evaluateDrink(recipe('corretto'), make('tazzina', ['espresso', 25]), OPTS).outcome).toBe('wrong');
  });
  it('shakerato: ice, espresso and about a second and a half of shaking, in any order', () => {
    const r = recipe('shakerato');
    expect(evaluateDrink(r, make('coppa', ['ghiaccio', 3], ['espresso', 40], ['shake', 1.5]), OPTS).outcome).toBe('perfect');
    expect(evaluateDrink(r, make('coppa', ['espresso', 40], ['ghiaccio', 3], ['shake', 1.2]), OPTS).outcome).toBe('perfect');
    expect(evaluateDrink(r, make('coppa', ['ghiaccio', 3], ['espresso', 40], ['shake', 2.1]), OPTS).outcome).toBe('acceptable');
    expect(evaluateDrink(r, make('coppa', ['ghiaccio', 3], ['espresso', 40]), OPTS).outcome).toBe('wrong'); // not shaken
    // Shaking adds no volume.
    expect(make('coppa', ['ghiaccio', 3], ['espresso', 40], ['shake', 1.5]).level).toBe(58);
  });
  it('orzo', () => {
    expect(evaluateDrink(recipe('orzo'), make('tazzina', ['orzo', 40]), OPTS).outcome).toBe('perfect');
    expect(evaluateDrink(recipe('orzo'), make('tazzina', ['espresso', 40]), OPTS).outcome).toBe('wrong');
  });
  it('target band of a unit step with volume is in ml (one drop of grappa = 5 ml)', () => {
    const d = make('tazzina', ['espresso', 25]);
    const ml = (id: string) => (id === 'grappa' ? 5 : id === 'espresso' ? 1 : 0);
    const b = targetBand(recipe('corretto'), d, 'grappa', ml, 2)!;
    expect([b.perfectMin, b.perfectMax]).toEqual([27.5, 32.5]);
  });
});

describe('tips scale with difficulty', () => {
  const cfg = theme.scoring;
  it('×1, ×1.25, ×1.5 for difficulty 1, 2, 3', () => {
    expect([1, 2, 3].map((d) => difficultyTipMul({ difficulty: d as 1 | 2 | 3 }, cfg.difficultyTipStep))).toEqual([1, 1.25, 1.5]);
    const base = { outcome: 'perfect' as const, accuracy: 1, patienceLeft: 1, tipMul: 1, cfg };
    expect(computeTip({ ...base, weight: 1.5 })).toBeGreaterThan(computeTip({ ...base, weight: 1 }));
    expect(computeTip({ ...base, items: 2 })).toBe(computeTip({ ...base, weight: 2 }));
    expect(difficultyTipMul({ difficulty: 3 })).toBe(1); // a theme without the bonus
  });
});

describe('progress storage (only the counter)', () => {
  it('adds up tips from every shift, ignores garbage', () => {
    const s = createStorage('ilsolito', null);
    expect(readProgress(s)).toEqual({ tipsCents: 0 });
    addTips(s, 120);
    addTips(s, 0);
    addTips(s, 80);
    expect(s.get(PROGRESS_KEY, null)).toEqual({ v: 1, tipsCents: 200 });
    s.set(PROGRESS_KEY, { v: 1, tipsCents: 'lots' });
    expect(readProgress(s).tipsCents).toBe(0);
  });
  it('the game hooks count the tips of free and daily shifts', () => {
    const bus = new GameEvents();
    const storage = createStorage('t', null);
    connectGameEvents(theme, { storage, audio: { play() {}, start() {}, stop() {}, stopAll() {} }, analytics: { track() {} } } as unknown as Services, bus);
    const order = { index: 0, customerType: 'pensionato', items: ['caffe'], patienceSec: 30, arriveAtSec: 0, group: 0 };
    const record = { index: 0, items: ['caffe'], customerType: 'pensionato', outcome: 'perfect' as const, accuracy: 1, tipCents: 70, reaction: 'happy' as const, timeMs: 1 };
    bus.emit('order:done', { order, record });
    bus.emit('order:done', { order, record: { ...record, tipCents: 0, outcome: 'timeout' } });
    bus.emit('order:done', { order, record });
    expect(readProgress(storage).tipsCents).toBe(140);
  });
});
