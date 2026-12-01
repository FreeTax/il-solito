// The "bar" theme: an Italian coffee bar. Pure data + art + texts; the engine never imports it directly.

import type { ThemeDefinition } from '../../engine/core/types';
import { customerArt, customers, regulars } from './customers';
import en from './i18n/en.json';
import it from './i18n/it.json';
import { drinkIds, pastryIds, progression, recipes } from './recipes';
import { sounds } from './sounds';
import { containers, ingredients, stations } from './stations';

const artFiles = import.meta.glob<string>('./art/*.svg', { eager: true, query: '?url', import: 'default' });
const art: Record<string, string> = {};
for (const [path, url] of Object.entries(artFiles)) art[path.replace(/^.*\/(.+)\.svg$/, '$1')] = url;

const barTheme: ThemeDefinition = {
  id: 'bar',
  version: 4, // 2: M7 rush hour (12 customers, 3 seats, groups); 3: M8 menu; 4: regulars
  title: 'Il Solito',
  storageNamespace: 'ilsolito',
  dailyEpoch: '2026-12-01',
  shareEmoji: '☕',
  palette: {
    background: 0x3b2a22,
    wall: 0xf3dfc1,
    wallStripe: 0xecd3b0,
    counter: 0x8a5a3c,
    counterTop: 0xb07a50,
    floor: 0x5a3b2a,
    panel: 0xfff4e3,
    panelDark: 0xe7cfa9,
    accent: 0xd9643a,
    good: 0x6a9a4b,
    bad: 0xc8453a,
    text: 0x3b2a22,
    textLight: 0xfff8ee,
    paper: 0xfffdf7,
  },
  art,
  backdropArt: 'backdrop',
  containers,
  ingredients,
  stations,
  recipes,
  customers,
  regulars,
  customerArt,
  shift: {
    customers: 12,
    recipePool: drinkIds,
    seats: 3,
    // Rush hour: the second half of the shift comes in groups of 2-3.
    rush: { from: 0.5, groupSize: { min: 2, max: 3 } },
    patienceSec: { start: 32, end: 22 },
    arrivalGapSec: { start: 7, end: 9 },
    // "Un cappuccino e un cornetto": a pastry with the drink, more and more often.
    extraItem: { pool: pastryIds, chance: { start: 0.15, end: 0.4 }, patienceBonus: 0.5 },
    // Two regulars, three visits each (A B A B A B): remembered ×1.5, peeked ×0.5.
    regulars: { count: 2, visits: 3, rememberedTipMul: 1.5, peekTipMul: 0.5 },
  },
  scoring: {
    acceptableFactor: 2, baseTipCents: 30, tipRoundCents: 10, happyMinPatience: 0.25,
    combo: { step: 0.1, max: 0.5 },
    // Harder drinks tip more: difficulty 1, 2, 3 → ×1, ×1.25, ×1.5.
    difficultyTipStep: 0.25,
  },
  titles: [
    { minScore: 0, key: 'title.stagista' },
    { minScore: 25, key: 'title.garzone' },
    { minScore: 50, key: 'title.barista' },
    { minScore: 75, key: 'title.provetto' },
    { minScore: 90, key: 'title.re' },
  ],
  sounds,
  i18n: { it, en },
  // The freeze is the «caffè sospeso» (texts in i18n: streak.freeze, streak.milestone.<n>).
  streak: { freezeEvery: 7, maxFreezes: 2, milestones: [7, 30, 100] },
  // Phase-2 drinks, unlocked by the tips earned in total (free shift only).
  progression,
};

export default barTheme;
