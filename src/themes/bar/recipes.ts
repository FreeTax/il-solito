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
  // Phase 2: unlocked by tips (theme.progression), only in the free shift.
  {
    id: 'orzo', name: "Caffè d'orzo", descKey: 'recipe.orzo.desc', container: 'tazzina',
    orderMatters: true, difficulty: 1,
    steps: [{ ingredient: 'orzo', target: 40, tolerance: 6 }],
  },
  {
    id: 'latte_macchiato', name: 'Latte macchiato', descKey: 'recipe.latte_macchiato.desc', container: 'vetro',
    orderMatters: true, difficulty: 2, // the milk first, then the espresso "stains" it
    steps: [
      { ingredient: 'milk', target: 80, tolerance: 10, measure: 'level' },
      { ingredient: 'espresso', target: 25, tolerance: 5 },
    ],
  },
  {
    id: 'spremuta', name: "Spremuta d'arancia", descKey: 'recipe.spremuta.desc', container: 'vetro',
    orderMatters: true, difficulty: 2, // four half oranges up to the line
    steps: [{ ingredient: 'arancia', target: 100, tolerance: 12, measure: 'level' }],
  },
  {
    id: 'corretto', name: 'Caffè corretto', descKey: 'recipe.corretto.desc', container: 'tazzina',
    orderMatters: true, difficulty: 2,
    steps: [
      { ingredient: 'espresso', target: 25, tolerance: 5 },
      { ingredient: 'grappa', target: 1, tolerance: 0.5 },
    ],
  },
  {
    id: 'shakerato', name: 'Shakerato', descKey: 'recipe.shakerato.desc', container: 'coppa',
    orderMatters: false, difficulty: 3,
    steps: [
      { ingredient: 'ghiaccio', target: 3, tolerance: 0.5 },
      { ingredient: 'espresso', target: 40, tolerance: 6 },
      { ingredient: 'shake', target: 1.5, tolerance: 0.4 },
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
/**
 * Unlocked by the tips earned in total: fast at first, then slower (gaps of 5, 10, 15, 25, 35 €).
 * A good shift earns about 5-10 €: the first drink comes after one shift, the last after 15 or so.
 */
export const progression = [
  { recipe: 'orzo', tipsCents: 500 },
  { recipe: 'latte_macchiato', tipsCents: 1500 },
  { recipe: 'spremuta', tipsCents: 3000 },
  { recipe: 'corretto', tipsCents: 5500 },
  { recipe: 'shakerato', tipsCents: 9000 },
];
export const pastryIds = ['cornetto_vuoto', 'cornetto_crema', 'cornetto_marmellata', 'cornetto_cioccolato'];
