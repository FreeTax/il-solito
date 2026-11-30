import { describe, expect, it } from 'vitest';
import { validateTheme } from '../src/engine/core/validateTheme';
import type { ThemeDefinition } from '../src/engine/core/types';
import { marocchino } from './fixtures/marocchino';

const themes = import.meta.glob<{ default: ThemeDefinition }>('../src/themes/*/index.ts', { eager: true });

describe('themes', () => {
  it('finds at least the bar theme', () => {
    expect(Object.keys(themes).some((p) => p.includes('/bar/'))).toBe(true);
  });
  for (const [path, mod] of Object.entries(themes)) {
    it(`${path} is valid`, () => {
      expect(validateTheme(mod.default)).toEqual([]);
    });
  }
  it('adding the marocchino is data only: the theme stays valid', () => {
    const bar = Object.values(themes)[0].default;
    const extended: ThemeDefinition = {
      ...bar,
      recipes: [...bar.recipes, marocchino],
      shift: { ...bar.shift, recipePool: [...bar.shift.recipePool, 'marocchino'] },
    };
    expect(validateTheme(extended)).toEqual([]);
  });
  it('catches broken references', () => {
    const bar = Object.values(themes)[0].default;
    const broken: ThemeDefinition = { ...bar, recipes: [{ ...bar.recipes[0], container: 'mug' }] };
    expect(validateTheme(broken).join('\n')).toContain('unknown container "mug"');
  });
});
