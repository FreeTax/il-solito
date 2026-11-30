// Example theme: a tiny bubble-tea stand. It shows that a new game is only a folder of data:
// no engine file changes. Try it with:  VITE_THEME=bubbletea npm run dev
// To stay small it reuses the customer figures of the bar theme (any SVG can be used instead).

import type { ThemeDefinition } from '../../engine/core/types';
import en from './i18n/en.json';
import it from './i18n/it.json';

const toArt = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/(.+)\.svg$/, '$1'), url]));
const own = import.meta.glob<string>('./art/*.svg', { eager: true, query: '?url', import: 'default' });
const people = import.meta.glob<string>('../bar/art/{cust_,face_,hair_,acc_}*.svg', { eager: true, query: '?url', import: 'default' });

const theme: ThemeDefinition = {
  id: 'bubbletea',
  version: 2, // 2: plan with arrival times (engine M7)
  title: 'Bubble Bar',
  storageNamespace: 'bubblebar',
  dailyEpoch: '2026-12-01',
  shareEmoji: '🧋',
  palette: {
    background: 0x3a2e4a, wall: 0xf7e9ff, wallStripe: 0xefdcfa, counter: 0x8f6bb3, counterTop: 0xb796d6,
    floor: 0x5b4775, panel: 0xfff8fd, panelDark: 0xe9d6f5, accent: 0xc46a8a, good: 0x5fa88a, bad: 0xd0545b,
    text: 0x3a2e4a, textLight: 0xfff8fd, paper: 0xfffdfe,
  },
  art: { ...toArt(people), ...toArt(own) },
  containers: [
    { id: 'grande', nameKey: 'container.grande', capacity: 500, art: 'bicchiere', displayHeight: 430,
      fillArea: { x: 36 / 240, y: 62 / 360, w: 168 / 240, h: 272 / 360, bottomScale: 0.786 } },
    { id: 'piccolo', nameKey: 'container.piccolo', capacity: 350, art: 'bicchiere', displayHeight: 330,
      fillArea: { x: 36 / 240, y: 62 / 360, w: 168 / 240, h: 272 / 360, bottomScale: 0.786 } },
  ],
  ingredients: [
    { id: 'te', nameKey: 'ingredient.te', icon: 'icon_te', color: 0xc98a4b, unit: 'ml' },
    { id: 'latte', nameKey: 'ingredient.latte', icon: 'icon_latte', color: 0xfaf3ea, unit: 'ml' },
    { id: 'perle', nameKey: 'ingredient.perle', icon: 'icon_perle', color: 0x3a2e4a, unit: 'unit', volumePerUnit: 25 },
  ],
  stations: [
    { id: 'teiera', nameKey: 'station.teiera', art: 'teiera', sound: 'steam', interaction: { kind: 'hold', ingredient: 'te', flowRate: 110, rampMs: 250, dripMl: 6 } },
    { id: 'latte', nameKey: 'station.latte', art: 'latte', sound: 'steam', interaction: { kind: 'hold', ingredient: 'latte', flowRate: 90, rampMs: 250, dripMl: 5 } },
    { id: 'perle', nameKey: 'station.perle', art: 'perle', sound: 'shake', interaction: { kind: 'tap', ingredient: 'perle', amountPerTap: 1 } },
    { id: 'bicchieri', nameKey: 'station.bicchieri', art: 'bicchiere', sound: 'select', interaction: { kind: 'select', options: ['grande', 'piccolo'] } },
  ],
  recipes: [
    { id: 'milktea', name: 'Milk Tea', descKey: 'recipe.milktea.desc', container: 'grande', orderMatters: true, difficulty: 2,
      steps: [
        { ingredient: 'perle', target: 2, tolerance: 1 },
        { ingredient: 'te', target: 300, tolerance: 30, measure: 'level' },
        { ingredient: 'latte', target: 420, tolerance: 30, measure: 'level' },
      ] },
    { id: 'icetea', name: 'Ice Tea', descKey: 'recipe.icetea.desc', container: 'piccolo', orderMatters: true, difficulty: 1,
      steps: [{ ingredient: 'te', target: 260, tolerance: 30, measure: 'level' }] },
  ],
  customers: [
    { id: 'pensionato', nameKey: 'customer.pensionato', patienceMul: 1.2, tipMul: 1,
      look: { skin: 0xf2c9a5, hair: 0xd9d4cc, outfit: 0x7fb3d8, parts: [{ art: 'hair_sides', tint: 'hair' }, { art: 'acc_glasses' }] } },
    { id: 'studentessa', nameKey: 'customer.studentessa', patienceMul: 0.9, tipMul: 1.2,
      look: { skin: 0xc68a63, hair: 0x2a1c16, outfit: 0xc46a8a, parts: [{ art: 'hair_bun', tint: 'hair' }] } },
  ],
  customerArt: {
    body: 'cust_body', head: 'cust_head', width: 360, height: 440,
    faces: { waiting: 'face_waiting', happy: 'face_happy', neutral: 'face_neutral', angry: 'face_angry', shocked: 'face_shocked' },
  },
  shift: { customers: 6, recipePool: ['milktea', 'icetea'], patienceSec: { start: 28, end: 16 }, arrivalGapSec: { start: 9, end: 6 } },
  scoring: { acceptableFactor: 2, baseTipCents: 40, tipRoundCents: 10, happyMinPatience: 0.25 },
  titles: [
    { minScore: 0, key: 'title.novizio' },
    { minScore: 50, key: 'title.mixologo' },
    { minScore: 85, key: 'title.maestro' },
  ],
  sounds: {
    steam: { synth: 'steam', loop: true }, shake: { synth: 'shake' }, select: { synth: 'clink' }, serve: { synth: 'clink' },
    trash: { synth: 'trash' }, overflow: { synth: 'splash' }, arrive: { synth: 'bell' }, happy: { synth: 'happy' },
    neutral: { synth: 'neutral' }, angry: { synth: 'angry' }, coin: { synth: 'coin' }, click: { synth: 'click' },
  },
  i18n: { it, en },
};

export default theme;
