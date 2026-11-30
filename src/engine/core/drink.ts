// The drink being prepared: which container, what went in and in what order.

import type { Id, PreparedDrink } from './types';

export function emptyDrink(): PreparedDrink {
  return { container: null, segments: [], level: 0, overflowed: false };
}

/** Choosing a container only works while it is still empty (otherwise trash it first). */
export function selectContainer(drink: PreparedDrink, containerId: Id): boolean {
  if (drink.segments.length > 0 || drink.overflowed) return false;
  drink.container = containerId;
  return true;
}

/**
 * Adds an ingredient. `amount` is in the ingredient's unit (ml or taps); `volume` is how much
 * it raises the level in ml. Consecutive additions of the same ingredient merge into one segment.
 * Returns the ml that spilled over the rim (0 if none).
 */
export function addIngredient(
  drink: PreparedDrink,
  ingredient: Id,
  amount: number,
  volume: number,
  capacity: number,
): number {
  if (!drink.container || amount <= 0) return 0;
  const room = Math.max(0, capacity - drink.level);
  const kept = Math.min(volume, room);
  const spilled = volume - kept;
  drink.level += kept;
  const last = drink.segments[drink.segments.length - 1];
  if (last && last.ingredient === ingredient) {
    last.amount += amount;
    last.levelAfter = drink.level;
  } else {
    drink.segments.push({ ingredient, amount, levelAfter: drink.level });
  }
  if (spilled > 0.0001) drink.overflowed = true;
  return spilled;
}

/** Total quantity of one ingredient in the drink. */
export function amountOf(drink: PreparedDrink, ingredient: Id): number {
  let sum = 0;
  for (const s of drink.segments) if (s.ingredient === ingredient) sum += s.amount;
  return sum;
}

export function isEmpty(drink: PreparedDrink): boolean {
  return drink.container === null && drink.segments.length === 0;
}
