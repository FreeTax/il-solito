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
  it('the marocchino went in as data only: the M1 fixture is now a bar recipe', () => {
    const bar = Object.values(themes)[0].default;
    expect(bar.recipes.find((r) => r.id === 'marocchino')).toEqual(marocchino);
  });
  it('checks pick stations and pastries', () => {
    const bar = Object.values(themes)[0].default;
    const badPick: ThemeDefinition = {
      ...bar,
      stations: bar.stations.map((s) => (s.interaction.kind === 'pick' ? { ...s, interaction: { kind: 'pick', options: ['milk', 'nope'] } } : s)),
    };
    const out = validateTheme(badPick).join('\n');
    expect(out).toContain('"milk" must be counted in units');
    expect(out).toContain('unknown ingredient "nope"');
    const badExtra: ThemeDefinition = { ...bar, shift: { ...bar.shift, extraItem: { pool: ['brioche'], chance: { start: 0, end: 1 }, patienceBonus: 0 } } };
    expect(validateTheme(badExtra).join('\n')).toContain('unknown recipe "brioche"');
  });
  it('catches broken references', () => {
    const bar = Object.values(themes)[0].default;
    const broken: ThemeDefinition = { ...bar, recipes: [{ ...bar.recipes[0], container: 'mug' }] };
    expect(validateTheme(broken).join('\n')).toContain('unknown container "mug"');
  });
});
