import { describe, expect, it } from 'vitest';
import { targetBand } from '../src/engine/core/targets';
import { marocchino } from './fixtures/marocchino';
import { make, recipe } from './helpers';

const isLevel = (id: string) => id !== 'cocoa';
const band = (r: Parameters<typeof targetBand>[0], d: ReturnType<typeof make>, pouring: string | null) =>
  targetBand(r, d, pouring, isLevel, 2);

describe('targetBand', () => {
  it('shows the espresso band in an empty small cup', () => {
    const b = band(recipe('caffe'), make('tazzina'), null)!;
    expect(b).toMatchObject({ ingredient: 'espresso', perfectMin: 20, perfectMax: 30, min: 15, max: 35 });
  });
  it('macchiato: after the espresso the milk band sits on top of the actual level', () => {
    const b = band(recipe('macchiato'), make('tazzina', ['espresso', 27]), null)!;
    expect(b.ingredient).toBe('milk');
    expect(b.perfectMin).toBe(27 + 9);
    expect(b.perfectMax).toBe(27 + 21);
  });
  it('while pouring milk the band stays on the milk step', () => {
    const b = band(recipe('macchiato'), make('tazzina', ['espresso', 25], ['milk', 5]), 'milk')!;
    expect(b.perfectMin).toBe(25 + 9);
  });
  it('cappuccino milk band is the line, whatever the espresso', () => {
    const b = band(recipe('cappuccino'), make('tazza_grande', ['espresso', 31]), 'milk')!;
    expect(b).toMatchObject({ perfectMin: 148, perfectMax: 172 });
  });
  it('no band in the wrong container or for cocoa', () => {
    expect(band(recipe('caffe'), make('tazza_grande'), null)).toBeNull();
    expect(band(recipe('cappuccino'), make('tazza_grande', ['espresso', 25], ['milk', 135]), 'cocoa')).toBeNull();
  });
  it('keeps showing the last band when nothing is left to pour', () => {
    expect(band(recipe('caffe'), make('tazzina', ['espresso', 25]), null)?.ingredient).toBe('espresso');
  });
  it('marocchino: cocoa first means no band yet, then espresso', () => {
    expect(band(marocchino, make('vetro'), null)).toBeNull();
    expect(band(marocchino, make('vetro', ['cocoa', 1]), null)?.ingredient).toBe('espresso');
  });
});
