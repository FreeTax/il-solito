// The target band drawn on the container: the level range (in ml) where the current pour should stop.

import { alignOrdered } from './evaluate';
import type { Id, PreparedDrink, RecipeDef, RecipeStep } from './types';

export interface TargetBand {
  stepIndex: number;
  ingredient: Id;
  /** Acceptable range of the container level, in ml. */
  min: number;
  max: number;
  /** Perfect range of the container level, in ml. */
  perfectMin: number;
  perfectMax: number;
}

function band(step: RecipeStep, stepIndex: number, base: number, factor: number, mlPerUnit: number): TargetBand {
  // Amount steps of a unit ingredient (pieces of orange, drops of liqueur) are counted in units.
  const k = step.measure === 'level' ? 1 : mlPerUnit;
  const centre = step.measure === 'level' ? step.target : base + step.target * k;
  const tol = step.tolerance * k;
  return {
    stepIndex,
    ingredient: step.ingredient,
    min: Math.max(0, centre - tol * factor),
    max: centre + tol * factor,
    perfectMin: Math.max(0, centre - tol),
    perfectMax: centre + tol,
  };
}

/**
 * Which band to show. `pouring` is the ingredient being poured right now (null when idle:
 * then the next step to do is shown). `isLevelIngredient` says whether an ingredient
 * changes the level (taps that add no volume get no band); a number is the ml one unit adds.
 */
export function targetBand(
  recipe: RecipeDef,
  drink: PreparedDrink,
  pouring: Id | null,
  levelOf: (id: Id) => boolean | number,
  acceptableFactor: number,
): TargetBand | null {
  const mlPerUnit = (id: Id) => {
    const v = levelOf(id);
    return v === true ? 1 : v === false ? 0 : v;
  };
  const isLevelIngredient = (id: Id) => mlPerUnit(id) > 0;
  if (!drink.container || drink.container !== recipe.container || drink.overflowed) return null;
  const segs = drink.segments;
  const last = segs[segs.length - 1];

  let stepIndex = -1;
  let base = drink.level;

  if (recipe.orderMatters) {
    const al = alignOrdered(recipe.steps, segs);
    const lastMatched = al.stepSegment.reduce<number>((acc, seg, i) => (seg !== null ? i : acc), -1);
    if (pouring && last && last.ingredient === pouring) {
      // Still pouring into the step matched by the last segment.
      const i = al.stepSegment.indexOf(segs.length - 1);
      if (i >= 0) {
        stepIndex = i;
        base = last.levelAfter - levelDelta(segs, segs.length - 1);
      }
    }
    if (stepIndex < 0) {
      for (let i = lastMatched + 1; i < recipe.steps.length; i++) {
        const s = recipe.steps[i];
        if (pouring ? s.ingredient === pouring : isLevelIngredient(s.ingredient)) {
          stepIndex = i;
          break;
        }
        if (!s.optional && !pouring) break;
      }
    }
    if (stepIndex < 0 && !pouring && last) {
      // Nothing left to pour: keep showing the band of the last pour.
      const i = al.stepSegment.indexOf(segs.length - 1);
      if (i >= 0) {
        stepIndex = i;
        base = last.levelAfter - levelDelta(segs, segs.length - 1);
      }
    }
  } else {
    const present = new Set(segs.map((s) => s.ingredient));
    stepIndex = recipe.steps.findIndex((s) =>
      pouring ? s.ingredient === pouring : !present.has(s.ingredient) && !s.optional && isLevelIngredient(s.ingredient),
    );
    if (stepIndex < 0 && !pouring && last) stepIndex = recipe.steps.findIndex((s) => s.ingredient === last.ingredient);
    if (stepIndex >= 0) {
      // Amount steps count everything already poured of this ingredient.
      const ing = recipe.steps[stepIndex].ingredient;
      let poured = 0;
      for (let k = 0; k < segs.length; k++) if (segs[k].ingredient === ing) poured += levelDelta(segs, k);
      base = drink.level - poured;
    }
  }

  if (stepIndex < 0) return null;
  const step = recipe.steps[stepIndex];
  if (!isLevelIngredient(step.ingredient)) return null;
  return band(step, stepIndex, base, acceptableFactor, mlPerUnit(step.ingredient));
}

function levelDelta(segs: PreparedDrink['segments'], k: number): number {
  return segs[k].levelAfter - (k > 0 ? segs[k - 1].levelAfter : 0);
}

/** A timer-like gauge for a 'process' step (e.g. seconds of shaking): how much is done vs the target. */
export interface ProcessGauge {
  ingredient: Id;
  value: number;
  /** Range drawn on the gauge (0..max). */
  max: number;
  min: number;
  perfectMin: number;
  perfectMax: number;
  acceptMax: number;
}

/**
 * The gauge of `ingredient` for a recipe: null if the recipe has no step with it. The value is the
 * total of that ingredient in the drink (process steps are not split by order).
 */
export function processGauge(recipe: RecipeDef, drink: PreparedDrink, ingredient: Id, acceptableFactor: number): ProcessGauge | null {
  const step = recipe.steps.find((s) => s.ingredient === ingredient);
  if (!step) return null;
  let value = 0;
  for (const s of drink.segments) if (s.ingredient === ingredient) value += s.amount;
  const tol = step.tolerance;
  return {
    ingredient,
    value,
    max: step.target + tol * acceptableFactor * 1.6,
    min: Math.max(0, step.target - tol * acceptableFactor),
    perfectMin: Math.max(0, step.target - tol),
    perfectMax: step.target + tol,
    acceptMax: step.target + tol * acceptableFactor,
  };
}
