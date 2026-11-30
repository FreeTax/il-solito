import type { RecipeDef } from '../../src/engine/core/types';

// An extra recipe that the phase-1 game does not serve: it proves new recipes need no engine change
// (glass container, cocoa used twice, ordered steps, an optional final step).
export const marocchino: RecipeDef = {
  id: 'marocchino', name: 'Marocchino', descKey: 'recipe.marocchino.desc', container: 'vetro',
  orderMatters: true, difficulty: 3,
  steps: [
    { ingredient: 'cocoa', target: 1, tolerance: 1 },
    { ingredient: 'espresso', target: 25, tolerance: 5 },
    { ingredient: 'milk', target: 100, tolerance: 12, measure: 'level' },
    { ingredient: 'cocoa', target: 1, tolerance: 1, optional: true },
  ],
};
