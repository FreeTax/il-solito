// Recipes unlocked by the tips earned in total (theme.progression), and the theme a shift is
// played with: the free shift adds the unlocked recipes; the daily shift never changes.
// Pure: the tips total comes from the caller (services/progress.ts keeps it on the device).

import type { Id, ProgressionStep, RecipeDef, ThemeDefinition } from './types';

/** Progression steps in unlock order. */
export function progressionSteps(theme: Pick<ThemeDefinition, 'progression'>): ProgressionStep[] {
  return [...(theme.progression ?? [])].sort((a, b) => a.tipsCents - b.tipsCents);
}

/** Recipes unlocked with `tipsCents` earned in total. */
export function unlockedRecipes(theme: Pick<ThemeDefinition, 'progression'>, tipsCents: number): Id[] {
  return progressionSteps(theme).filter((s) => tipsCents >= s.tipsCents).map((s) => s.recipe);
}

/** Recipes unlocked by going from `before` to `after` tips. */
export function newlyUnlocked(theme: Pick<ThemeDefinition, 'progression'>, before: number, after: number): Id[] {
  return progressionSteps(theme).filter((s) => before < s.tipsCents && after >= s.tipsCents).map((s) => s.recipe);
}

/** The next step to unlock, or null when everything is unlocked. */
export function nextUnlock(theme: Pick<ThemeDefinition, 'progression'>, tipsCents: number): ProgressionStep | null {
  return progressionSteps(theme).find((s) => tipsCents < s.tipsCents) ?? null;
}

/**
 * The theme for one shift. `unlocked` = progression recipes the player has (empty for the daily
 * shift). Locked recipes stay out of the pool, and whatever only they use is taken off the counter:
 * stations, pick options and shelf containers. Things no recipe uses (a "trap" cup) stay.
 */
export function themeForShift(theme: ThemeDefinition, unlocked: readonly Id[]): ThemeDefinition {
  const progression = new Set((theme.progression ?? []).map((s) => s.recipe));
  if (progression.size === 0) return theme;
  const have = new Set(unlocked);
  const locked = theme.recipes.filter((r) => progression.has(r.id) && !have.has(r.id));
  if (locked.length === 0 && unlocked.every((id) => theme.shift.recipePool.includes(id))) return theme;
  const lockedIds = new Set(locked.map((r) => r.id));
  const open = theme.recipes.filter((r) => !lockedIds.has(r.id));
  const uses = (rs: RecipeDef[]) => ({
    ingredients: new Set(rs.flatMap((r) => r.steps.map((s) => s.ingredient))),
    containers: new Set(rs.map((r) => r.container)),
  });
  const lockedUse = uses(locked);
  const openUse = uses(open);
  const hiddenIngredient = (id: Id) => lockedUse.ingredients.has(id) && !openUse.ingredients.has(id);
  const hiddenContainer = (id: Id) => lockedUse.containers.has(id) && !openUse.containers.has(id);

  const stations = theme.stations.flatMap((st) => {
    const it = st.interaction;
    if (it.kind === 'select') return [{ ...st, interaction: { ...it, options: it.options.filter((o) => !hiddenContainer(o)) } }];
    if (it.kind === 'pick') {
      const options = it.options.filter((o) => !hiddenIngredient(o));
      return options.length ? [{ ...st, interaction: { ...it, options } }] : [];
    }
    return hiddenIngredient(it.ingredient) ? [] : [st];
  });
  const pool = [...theme.shift.recipePool, ...unlocked.filter((id) => progression.has(id) && !theme.shift.recipePool.includes(id))];
  // The progression is settled for this shift: the copy has none (its pool already holds the unlocked recipes).
  return { ...theme, stations, shift: { ...theme.shift, recipePool: pool }, progression: undefined };
}

/** Tip multiplier of one item for its recipe's difficulty (theme.scoring.difficultyTipStep). */
export function difficultyTipMul(recipe: Pick<RecipeDef, 'difficulty'>, step = 0): number {
  return 1 + step * (recipe.difficulty - 1);
}
