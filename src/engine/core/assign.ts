// Who gets the drink when the player presses Serve, and which order the target band follows.
// Pure functions: the shift controller and the scene pass in the waiting orders.

import { evaluateDrink, type EvaluateOptions } from './evaluate';
import type { EvaluationResult, Id, PreparedDrink, RecipeDef } from './types';

/** One item still to serve to one seated customer. */
export interface ServeCandidate {
  /** Who ordered it (the caller's key, e.g. the order index). */
  customer: number;
  /** Position of the item in the customer's order. */
  item: number;
  recipe: RecipeDef;
  /** 0..1 patience left of that customer. */
  patienceLeft: number;
  /** The order is not shown (a regular's «il solito!»): served normally, but no target band for it. */
  hidden?: boolean;
}

export interface ServeChoice {
  candidate: ServeCandidate;
  evaluation: EvaluationResult;
}

const RANK: Record<EvaluationResult['outcome'], number> = { perfect: 0, acceptable: 1, wrong: 2 };

function drinkIngredients(drink: PreparedDrink): Set<Id> {
  return new Set(drink.segments.map((s) => s.ingredient));
}

/**
 * How much a drink looks like a recipe, to guess who a badly made drink was meant for:
 * 2 points for the right container, plus the overlap (0..1) of the ingredient sets.
 */
export function closeness(recipe: RecipeDef, drink: PreparedDrink): number {
  const a = new Set(recipe.steps.map((s) => s.ingredient));
  const b = drinkIngredients(drink);
  let both = 0;
  for (const id of b) if (a.has(id)) both++;
  const union = a.size + b.size - both;
  return (drink.container === recipe.container ? 2 : 0) + (union > 0 ? both / union : 0);
}

/**
 * Picks the recipient of a drink:
 * 1. among the items the drink is good for (perfect or acceptable), the best outcome wins,
 *    then the customer with the least patience left;
 * 2. if it is good for nobody, it goes (as a wrong drink) to the closest order, then least patience.
 * Ties after that keep the candidates' order. Returns null when nobody is waiting.
 */
export function chooseRecipient(
  drink: PreparedDrink,
  candidates: readonly ServeCandidate[],
  opts: EvaluateOptions,
): ServeChoice | null {
  if (candidates.length === 0) return null;
  const scored = candidates.map((candidate) => ({
    candidate,
    evaluation: evaluateDrink(candidate.recipe, drink, opts),
    close: closeness(candidate.recipe, drink),
  }));
  const good = scored.filter((s) => s.evaluation.outcome !== 'wrong');
  const pool = good.length > 0 ? good : scored;
  let best = pool[0];
  for (const s of pool.slice(1)) {
    const a = good.length > 0 ? RANK[s.evaluation.outcome] - RANK[best.evaluation.outcome] : best.close - s.close;
    if (a < 0 || (a === 0 && s.candidate.patienceLeft < best.candidate.patienceLeft)) best = s;
  }
  return { candidate: best.candidate, evaluation: best.evaluation };
}

/**
 * The order the target band is drawn for: items in the drink's container whose recipe uses
 * every ingredient already in it. The focused customer comes first, then the least patience.
 */
export function bandCandidate(
  drink: PreparedDrink,
  candidates: readonly ServeCandidate[],
  focusedCustomer: number | null = null,
): ServeCandidate | null {
  if (!drink.container) return null;
  const inside = drinkIngredients(drink);
  const fits = candidates.filter((c) => {
    if (c.hidden || c.recipe.container !== drink.container) return false;
    const uses = new Set(c.recipe.steps.map((s) => s.ingredient));
    for (const id of inside) if (!uses.has(id)) return false;
    return true;
  });
  if (fits.length === 0) return null;
  const focused = fits.filter((c) => c.customer === focusedCustomer);
  const pool = focused.length > 0 ? focused : fits;
  return pool.reduce((best, c) => (c.patienceLeft < best.patienceLeft ? c : best));
}
