import type { RecipeDef } from '../../engine/core/types';

// Amounts in ml (espresso, milk, water) or pieces/taps (cocoa, pastries).
// Drink names stay in Italian in every language.
export const recipes: RecipeDef[] = [
  {
    id: 'caffe', name: 'Caffè', descKey: 'recipe.caffe.desc', container: 'tazzina',
    orderMatters: true, difficulty: 1,
    steps: [{ ingredient: 'espresso', target: 25, tolerance: 5 }],
  },
  {
    id: 'ristretto', name: 'Ristretto', descKey: 'recipe.ristretto.desc', container: 'tazzina',
    orderMatters: true, difficulty: 2, // less espresso: stop early
    steps: [{ ingredient: 'espresso', target: 15, tolerance: 4 }],
  },
  {
    id: 'lungo', name: 'Caffè lungo', descKey: 'recipe.lungo.desc', container: 'tazzina',
    orderMatters: true, difficulty: 2, // more espresso, still in the small cup
    steps: [{ ingredient: 'espresso', target: 40, tolerance: 6 }],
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
  {
    id: 'americano', name: 'Caffè americano', descKey: 'recipe.americano.desc', container: 'tazza_grande',
    orderMatters: false, difficulty: 2,
    steps: [
      { ingredient: 'espresso', target: 25, tolerance: 5 },
      { ingredient: 'water', target: 150, tolerance: 14, measure: 'level' },
    ],
  },
  {
    id: 'marocchino', name: 'Marocchino', descKey: 'recipe.marocchino.desc', container: 'vetro',
    orderMatters: true, difficulty: 3,
    steps: [
      { ingredient: 'cocoa', target: 1, tolerance: 1 }, // cocoa on the bottom
      { ingredient: 'espresso', target: 25, tolerance: 5 },
      { ingredient: 'milk', target: 100, tolerance: 12, measure: 'level' },
      { ingredient: 'cocoa', target: 1, tolerance: 1, optional: true }, // a dusting on top, if you like
    ],
  },
  // Pastries: one piece from the display case on a plate. Ordered on their own or with a drink.
  ...([
    ['vuoto', 'Cornetto vuoto'],
    ['crema', 'Cornetto alla crema'],
    ['marmellata', 'Cornetto alla marmellata'],
    ['cioccolato', 'Cornetto al cioccolato'],
  ] as const).map(([k, name]): RecipeDef => ({
    id: `cornetto_${k}`, name, descKey: `recipe.cornetto_${k}.desc`, container: 'piattino',
    orderMatters: true, difficulty: 1,
    steps: [{ ingredient: `cornetto_${k}`, target: 1, tolerance: 0 }],
  })),
];

/** The drinks a customer orders; the pastries come as a second thing (shift.extraItem). */
export const drinkIds = ['caffe', 'ristretto', 'lungo', 'macchiato', 'cappuccino', 'americano', 'marocchino'];
export const pastryIds = ['cornetto_vuoto', 'cornetto_crema', 'cornetto_marmellata', 'cornetto_cioccolato'];
