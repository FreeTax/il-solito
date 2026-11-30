import { addIngredient, emptyDrink, selectContainer } from '../src/engine/core/drink';
import type { PreparedDrink } from '../src/engine/core/types';
import theme from '../src/themes/bar';

/** Builds a drink: make('tazzina', ['espresso', 25], ['milk', 15], ['cocoa', 1]). */
export function make(container: string | null, ...adds: [string, number][]): PreparedDrink {
  const d = emptyDrink();
  if (container) selectContainer(d, container);
  const cap = theme.containers.find((c) => c.id === container)?.capacity ?? 0;
  for (const [ing, amount] of adds) {
    const def = theme.ingredients.find((i) => i.id === ing)!;
    const volume = def.unit === 'ml' ? amount : amount * (def.volumePerUnit ?? 0);
    addIngredient(d, ing, amount, volume, cap);
  }
  return d;
}

export const recipe = (id: string) => theme.recipes.find((r) => r.id === id)!;
export const OPTS = { acceptableFactor: theme.scoring.acceptableFactor };
