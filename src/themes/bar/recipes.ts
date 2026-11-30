import type { RecipeDef } from '../../engine/core/types';

// Amounts in ml (espresso, milk) or taps (cocoa). Drink names stay in Italian in every language.
export const recipes: RecipeDef[] = [
  {
    id: 'caffe', name: 'Caffè', descKey: 'recipe.caffe.desc', container: 'tazzina',
    orderMatters: true, difficulty: 1,
    steps: [{ ingredient: 'espresso', target: 25, tolerance: 5 }],
  },
  {
    id: 'macchiato', name: 'Macchiato', descKey: 'recipe.macchiato.desc', container: 'tazzina',
    orderMatters: true, difficulty: 2, // espresso first, then a splash of milk
    steps: [
      { ingredient: 'espresso', target: 25, tolerance: 5 },
      { ingredient: 'milk', target: 15, tolerance: 6 },
    ],
  },
  {
    id: 'cappuccino', name: 'Cappuccino', descKey: 'recipe.cappuccino.desc', container: 'tazza_grande',
    orderMatters: false, difficulty: 3,
    steps: [
      { ingredient: 'espresso', target: 25, tolerance: 5 },
      { ingredient: 'milk', target: 160, tolerance: 12, measure: 'level' }, // "up to the line"
      { ingredient: 'cocoa', target: 1, tolerance: 1, optional: true },
    ],
  },
];
