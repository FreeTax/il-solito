import type { ContainerDef, IngredientDef, StationDef } from '../../engine/core/types';

export const containers: ContainerDef[] = [
  {
    id: 'tazzina', nameKey: 'container.tazzina', capacity: 70, art: 'tazzina', displayHeight: 300,
    fillArea: { x: 60 / 260, y: 50 / 230, w: 130 / 260, h: 125 / 230, bottomScale: 0.8 },
  },
  {
    id: 'tazza_grande', nameKey: 'container.tazza_grande', capacity: 200, art: 'tazza_grande', displayHeight: 370,
    fillArea: { x: 60 / 340, y: 55 / 330, w: 200 / 340, h: 215 / 330, bottomScale: 0.75 },
  },
  {
    id: 'vetro', nameKey: 'container.vetro', capacity: 120, art: 'vetro', displayHeight: 370,
    fillArea: { x: 35 / 220, y: 30 / 330, w: 150 / 220, h: 270 / 330, bottomScale: 0.853 },
  },
  {
    // Pastries sit on it; a liquid poured on it spills almost at once.
    id: 'piattino', nameKey: 'container.piattino', capacity: 25, art: 'piattino', displayHeight: 170,
    fillArea: { x: 40 / 300, y: 20 / 150, w: 220 / 300, h: 95 / 150 },
  },
];

export const ingredients: IngredientDef[] = [
  { id: 'espresso', nameKey: 'ingredient.espresso', icon: 'icon_espresso', color: 0x5a3320, unit: 'ml', layer: 'liquid' },
  { id: 'milk', nameKey: 'ingredient.milk', icon: 'icon_milk', color: 0xf6ead4, unit: 'ml', layer: 'foam' },
  { id: 'cocoa', nameKey: 'ingredient.cocoa', icon: 'icon_cocoa', color: 0x7a4a32, unit: 'unit', volumePerUnit: 0, layer: 'topping' },
  { id: 'water', nameKey: 'ingredient.water', icon: 'icon_water', color: 0xb58d66, unit: 'ml', layer: 'liquid' },
  // Pastries from the display case: whole pieces drawn on the plate (layer 'item').
  ...(['vuoto', 'crema', 'marmellata', 'cioccolato'] as const).map((k): IngredientDef => ({
    id: `cornetto_${k}`, nameKey: `ingredient.cornetto_${k}`, icon: `cornetto_${k}`, color: 0xe3a14a,
    unit: 'unit', volumePerUnit: 0, layer: 'item',
  })),
];

// Order on screen: rows of three cells (the display case takes two), the shelf ("select") below.
export const stations: StationDef[] = [
  {
    id: 'macchina', nameKey: 'station.macchina', art: 'macchina', sound: 'espresso',
    interaction: { kind: 'hold', ingredient: 'espresso', flowRate: 22, rampMs: 220, dripMl: 1.5 },
  },
  {
    id: 'lattiera', nameKey: 'station.lattiera', art: 'lattiera', sound: 'steam',
    interaction: { kind: 'hold', ingredient: 'milk', flowRate: 60, rampMs: 260, dripMl: 3 },
  },
  {
    id: 'acqua', nameKey: 'station.acqua', art: 'acqua', sound: 'steam',
    interaction: { kind: 'hold', ingredient: 'water', flowRate: 70, rampMs: 260, dripMl: 3 },
  },
  {
    id: 'cacao', nameKey: 'station.cacao', art: 'cacao', sound: 'shake',
    interaction: { kind: 'tap', ingredient: 'cocoa', amountPerTap: 1 },
  },
  {
    id: 'vetrina', nameKey: 'station.vetrina', art: 'vetrina', sound: 'select', span: 2,
    interaction: { kind: 'pick', options: ['cornetto_vuoto', 'cornetto_crema', 'cornetto_marmellata', 'cornetto_cioccolato'] },
  },
  {
    id: 'scaffale', nameKey: 'station.scaffale', art: 'tazzina', sound: 'select',
    interaction: { kind: 'select', options: ['tazzina', 'tazza_grande', 'vetro', 'piattino'] },
  },
];
