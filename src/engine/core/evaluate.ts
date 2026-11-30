// Judges a prepared drink against a recipe: outcome (perfect / acceptable / wrong) and accuracy.

import type {
  EvaluationResult, PourSegment, PreparedDrink, RecipeDef, RecipeStep, StepBand, StepResult, WrongReason,
} from './types';

export interface EvaluateOptions {
  /** An error up to tolerance × acceptableFactor is still acceptable. */
  acceptableFactor: number;
}

export interface Alignment {
  /** For each recipe step, the index of the segment that fulfils it (null if none). */
  stepSegment: (number | null)[];
  /** Segments that fulfil no step. */
  unmatchedSegments: number[];
  /** Required steps whose ingredient is present but in the wrong place. */
  outOfOrder: boolean;
}

/** Ordered recipes: walk steps and segments together; optional steps that do not match are skipped. */
export function alignOrdered(steps: RecipeStep[], segments: PourSegment[]): Alignment {
  const stepSegment: (number | null)[] = [];
  const used = new Set<number>();
  let j = 0;
  let outOfOrder = false;
  for (const step of steps) {
    const seg = segments[j];
    if (seg && seg.ingredient === step.ingredient) {
      stepSegment.push(j);
      used.add(j);
      j++;
    } else {
      stepSegment.push(null);
      if (!step.optional && segments.some((s, k) => k >= j && s.ingredient === step.ingredient)) outOfOrder = true;
    }
  }
  const unmatchedSegments = segments.map((_, k) => k).filter((k) => !used.has(k));
  return { stepSegment, unmatchedSegments, outOfOrder };
}

function measureStep(step: RecipeStep, drink: PreparedDrink, segIndex: number | null): number | null {
  if (segIndex === null) return null;
  const seg = drink.segments[segIndex];
  return step.measure === 'level' ? seg.levelAfter : seg.amount;
}

/** Unordered recipes: total per ingredient; for 'level' steps, the final level of the drink. */
function measureUnordered(step: RecipeStep, drink: PreparedDrink): number | null {
  let total = 0;
  let found = false;
  for (const s of drink.segments) {
    if (s.ingredient !== step.ingredient) continue;
    total += s.amount;
    found = true;
  }
  if (!found) return null;
  return step.measure === 'level' ? drink.level : total;
}

export function judgeStep(
  step: RecipeStep,
  actual: number,
  acceptableFactor: number,
): { error: number; accuracy: number; band: StepBand } {
  const error = Math.abs(actual - step.target);
  const tol = step.tolerance;
  if (error <= tol) {
    const accuracy = tol > 0 ? 1 - 0.2 * (error / tol) : 1;
    return { error, accuracy, band: 'perfect' };
  }
  const acceptableLimit = tol * acceptableFactor;
  if (error <= acceptableLimit && acceptableLimit > tol) {
    const accuracy = 0.8 - 0.4 * ((error - tol) / (acceptableLimit - tol));
    return { error, accuracy, band: 'acceptable' };
  }
  return { error, accuracy: 0, band: 'out' };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function evaluateDrink(recipe: RecipeDef, drink: PreparedDrink, opts: EvaluateOptions): EvaluationResult {
  const reasons = new Set<WrongReason>();
  if (!drink.container) reasons.add('no_container');
  else if (drink.container !== recipe.container) reasons.add('wrong_container');
  if (drink.overflowed) reasons.add('overflow');

  const recipeIngredients = new Set(recipe.steps.map((s) => s.ingredient));
  const actuals: (number | null)[] = [];

  if (recipe.orderMatters) {
    const al = alignOrdered(recipe.steps, drink.segments);
    recipe.steps.forEach((step, i) => actuals.push(measureStep(step, drink, al.stepSegment[i])));
    if (al.outOfOrder) reasons.add('wrong_order');
    for (const k of al.unmatchedSegments) {
      reasons.add(recipeIngredients.has(drink.segments[k].ingredient) ? 'wrong_order' : 'extra_ingredient');
    }
  } else {
    recipe.steps.forEach((step) => actuals.push(measureUnordered(step, drink)));
    for (const s of drink.segments) if (!recipeIngredients.has(s.ingredient)) reasons.add('extra_ingredient');
  }

  const steps: StepResult[] = recipe.steps.map((step, i) => {
    const actual = actuals[i];
    if (actual === null) {
      if (!step.optional && !reasons.has('wrong_order')) reasons.add('missing_step');
      return { stepIndex: i, actual: null, error: 0, accuracy: 0, band: 'skipped' };
    }
    const j = judgeStep(step, actual, opts.acceptableFactor);
    if (j.band === 'out') reasons.add('out_of_range');
    return { stepIndex: i, actual: round3(actual), error: round3(j.error), accuracy: round3(j.accuracy), band: j.band };
  });

  if (drink.segments.length === 0 && recipe.steps.some((s) => !s.optional)) reasons.add('missing_step');

  const judged = steps.filter((s) => s.band !== 'skipped');
  if (reasons.size > 0) {
    return { outcome: 'wrong', accuracy: 0, reasons: [...reasons], steps };
  }
  const accuracy = judged.length ? judged.reduce((a, s) => a + s.accuracy, 0) / judged.length : 1;
  const outcome = judged.every((s) => s.band === 'perfect') ? 'perfect' : 'acceptable';
  return { outcome, accuracy: round3(accuracy), reasons: [], steps };
}
