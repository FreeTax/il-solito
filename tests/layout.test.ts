import { describe, expect, it } from 'vitest';
import { GAME_H, GAME_W, stationsLayout } from '../src/engine/ui/layout';
import { themeForShift, unlockedRecipes } from '../src/engine/core/progression';
import type { ThemeDefinition } from '../src/engine/core/types';
import bar from '../src/themes/bar';
import bubbletea from '../src/themes/bubbletea';

function checkInside(theme: ThemeDefinition) {
  const l = stationsLayout(theme);
  for (const p of l.places) {
    expect(p.x - p.w / 2).toBeGreaterThanOrEqual(0);
    expect(p.x + p.w / 2).toBeLessThanOrEqual(GAME_W);
    expect(p.y - p.h / 2).toBeGreaterThan(l.stationsTop);
    expect(p.y + p.h / 2).toBeLessThan(l.shelfY - l.shelfH / 2);
  }
  expect(l.shelfY + l.shelfH / 2).toBeLessThanOrEqual(GAME_H);
  return l;
}

describe('stations layout ("everything on one screen")', () => {
  it('the bar: two rows of three cells, the display case takes two', () => {
    const l = checkInside(themeForShift(bar, [])); // the daily shift: nothing unlocked
    expect(l.places.map((p) => p.station.id)).toEqual(['macchina', 'lattiera', 'acqua', 'cacao', 'vetrina']);
    const rows = new Set(l.places.map((p) => p.y));
    expect(rows.size).toBe(2);
    const vetrina = l.places.find((p) => p.station.id === 'vetrina')!;
    const cacao = l.places.find((p) => p.station.id === 'cacao')!;
    expect(vetrina.w).toBeGreaterThan(cacao.w * 2);
    expect(vetrina.y).toBe(cacao.y);
    // No overlaps in a row.
    for (const a of l.places) for (const b of l.places) {
      if (a === b || a.y !== b.y) continue;
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual((a.w + b.w) / 2);
    }
    // The work spot keeps room for the tallest container under the spout.
    const tallest = Math.max(...bar.containers.map((c) => c.displayHeight));
    expect(l.cupBottomY - tallest).toBeGreaterThan(880);
  });
  it('a theme with three stations keeps the single big row', () => {
    const l = checkInside(bubbletea);
    expect(new Set(l.places.map((p) => p.y))).toEqual(new Set([1500]));
    expect(l.places.every((p) => p.h === 230)).toBe(true);
  });
  it('the bar with every drink unlocked: a third row, still on one screen', () => {
    const all = themeForShift(bar, unlockedRecipes(bar, 1e9));
    const l = checkInside(all);
    expect(new Set(l.places.map((p) => p.y)).size).toBe(3);
    expect(l.places.slice(-3).map((p) => p.station.id)).toEqual(['orzo', 'shaker', 'retrobanco']);
    // The work spot still has room for the shrunk containers under the spouts.
    expect(l.cupBottomY - 862).toBeGreaterThan(280);
    expect(l.actionY).toBeGreaterThan(900);
  });
});
