import { describe, expect, it } from 'vitest';
import { addIngredient, amountOf, emptyDrink, selectContainer } from '../src/engine/core/drink';
import { make } from './helpers';

describe('drink', () => {
  it('nothing goes in without a container', () => {
    const d = emptyDrink();
    expect(addIngredient(d, 'espresso', 10, 10, 90)).toBe(0);
    expect(d.segments).toHaveLength(0);
  });
  it('merges consecutive pours and tracks the level', () => {
    const d = make('tazzina', ['espresso', 10], ['espresso', 15], ['milk', 5]);
    expect(d.segments).toEqual([
      { ingredient: 'espresso', amount: 25, levelAfter: 25 },
      { ingredient: 'milk', amount: 5, levelAfter: 30 },
    ]);
    expect(amountOf(d, 'espresso')).toBe(25);
  });
  it('cocoa does not raise the level', () => {
    expect(make('tazza_grande', ['espresso', 25], ['cocoa', 2]).level).toBe(25);
  });
  it('overflows past the capacity and reports the spill', () => {
    const d = make('tazzina', ['espresso', 80]);
    expect(addIngredient(d, 'milk', 20, 20, 90)).toBe(10);
    expect(d.overflowed).toBe(true);
    expect(d.level).toBe(90);
  });
  it('the container can change only while empty', () => {
    const d = make('tazzina');
    expect(selectContainer(d, 'vetro')).toBe(true);
    addIngredient(d, 'espresso', 5, 5, 120);
    expect(selectContainer(d, 'tazzina')).toBe(false);
    expect(d.container).toBe('vetro');
  });
});
