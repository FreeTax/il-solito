// Checks that a theme's data is consistent. Run by the tests for every theme and at boot in dev.

import type { ThemeDefinition } from './types';

export function validateTheme(theme: ThemeDefinition): string[] {
  const problems: string[] = [];
  const art = new Set(Object.keys(theme.art));
  const containers = new Set(theme.containers.map((c) => c.id));
  const ingredients = new Map(theme.ingredients.map((i) => [i.id, i]));
  const recipes = new Set(theme.recipes.map((r) => r.id));
  const needArt = (key: string, where: string) => {
    if (!art.has(key)) problems.push(`${where}: missing art "${key}"`);
  };
  const keys = (lang: 'it' | 'en') => theme.i18n[lang] ?? {};
  const needText = (key: string, where: string) => {
    for (const lang of ['it', 'en'] as const) {
      if (!(key in keys(lang))) problems.push(`${where}: missing ${lang} text "${key}"`);
    }
  };

  const unique = (ids: string[], what: string) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) problems.push(`duplicate ${what} id "${id}"`);
      seen.add(id);
    }
  };
  unique(theme.containers.map((c) => c.id), 'container');
  unique(theme.ingredients.map((c) => c.id), 'ingredient');
  unique(theme.stations.map((c) => c.id), 'station');
  unique(theme.recipes.map((c) => c.id), 'recipe');
  unique([...theme.customers, ...(theme.regulars ?? [])].map((c) => c.id), 'customer');

  for (const c of theme.containers) {
    needArt(c.art, `container ${c.id}`);
    needText(c.nameKey, `container ${c.id}`);
    if (c.capacity <= 0) problems.push(`container ${c.id}: capacity must be > 0`);
  }
  for (const i of theme.ingredients) {
    needArt(i.icon, `ingredient ${i.id}`);
    needText(i.nameKey, `ingredient ${i.id}`);
    if (i.layer === 'item' && i.unit !== 'unit') problems.push(`ingredient ${i.id}: an "item" must be counted in units`);
  }
  const pourable = new Set<string>();
  let selectStations = 0;
  for (const s of theme.stations) {
    needArt(s.art, `station ${s.id}`);
    needText(s.nameKey, `station ${s.id}`);
    if (s.sound && !(s.sound in theme.sounds)) problems.push(`station ${s.id}: unknown sound "${s.sound}"`);
    const it = s.interaction;
    if (s.span !== undefined && (s.span < 1 || s.span > 3)) problems.push(`station ${s.id}: span must be 1 to 3`);
    if (it.kind === 'select') {
      selectStations++;
      for (const o of it.options) if (!containers.has(o)) problems.push(`station ${s.id}: unknown container "${o}"`);
    } else if (it.kind === 'pick') {
      if (it.options.length === 0) problems.push(`station ${s.id}: nothing to pick`);
      for (const o of it.options) {
        const ing = ingredients.get(o);
        if (!ing) problems.push(`station ${s.id}: unknown ingredient "${o}"`);
        else if (ing.unit !== 'unit') problems.push(`station ${s.id}: "${o}" must be counted in units to be picked`);
        pourable.add(o);
      }
    } else {
      if (!ingredients.has(it.ingredient)) problems.push(`station ${s.id}: unknown ingredient "${it.ingredient}"`);
      pourable.add(it.ingredient);
    }
  }
  if (selectStations !== 1) problems.push('there must be exactly one "select" station (the container shelf)');

  for (const r of theme.recipes) {
    if (!containers.has(r.container)) problems.push(`recipe ${r.id}: unknown container "${r.container}"`);
    needText(r.descKey, `recipe ${r.id}`);
    if (r.steps.length === 0) problems.push(`recipe ${r.id}: no steps`);
    if (!r.steps.some((s) => !s.optional)) problems.push(`recipe ${r.id}: needs at least one required step`);
    const seen = new Set<string>();
    for (const s of r.steps) {
      if (!ingredients.has(s.ingredient)) problems.push(`recipe ${r.id}: unknown ingredient "${s.ingredient}"`);
      else if (!pourable.has(s.ingredient)) problems.push(`recipe ${r.id}: no station gives "${s.ingredient}"`);
      if (s.tolerance < 0) problems.push(`recipe ${r.id}: negative tolerance`);
      if (!r.orderMatters && seen.has(s.ingredient)) {
        problems.push(`recipe ${r.id}: "${s.ingredient}" repeated in a recipe where order does not matter`);
      }
      seen.add(s.ingredient);
    }
  }
  for (const id of theme.shift.recipePool) if (!recipes.has(id)) problems.push(`shift pool: unknown recipe "${id}"`);
  for (const id of theme.shift.extraItem?.pool ?? []) {
    if (!recipes.has(id)) problems.push(`shift extra items: unknown recipe "${id}"`);
  }
  const unlockable = new Set<string>();
  for (const step of theme.progression ?? []) {
    if (!recipes.has(step.recipe)) problems.push(`progression: unknown recipe "${step.recipe}"`);
    if (theme.shift.recipePool.includes(step.recipe)) problems.push(`progression: "${step.recipe}" is already in the shift pool`);
    if (!(step.tipsCents > 0)) problems.push(`progression: "${step.recipe}" needs a threshold above 0`);
    if (unlockable.has(step.recipe)) problems.push(`progression: "${step.recipe}" listed twice`);
    unlockable.add(step.recipe);
  }
  if ((theme.shift.seats ?? 1) < 1) problems.push('shift: needs at least one seat');
  if (theme.shift.customers < 1) problems.push('shift: needs at least one customer');

  needArt(theme.customerArt.body, 'customer art');
  needArt(theme.customerArt.head, 'customer art');
  for (const f of Object.values(theme.customerArt.faces)) needArt(f, 'customer faces');
  for (const c of theme.customers) {
    needText(c.nameKey, `customer ${c.id}`);
    for (const p of c.look.parts) needArt(p.art, `customer ${c.id}`);
    for (const id of Object.keys(c.recipeWeights ?? {})) {
      if (!recipes.has(id)) problems.push(`customer ${c.id}: unknown recipe "${id}"`);
    }
  }
  for (const r of theme.regulars ?? []) {
    needText(r.nameKey, `regular ${r.id}`);
    for (const p of r.look.parts) needArt(p.art, `regular ${r.id}`);
    if (r.usual.length === 0) problems.push(`regular ${r.id}: no usual`);
    for (const id of r.usual) if (!recipes.has(id)) problems.push(`regular ${r.id}: unknown recipe "${id}"`);
  }
  const rc = theme.shift.regulars;
  if (rc) {
    if (!(rc.count >= 1) || !(rc.visits >= 1)) problems.push('shift regulars: count and visits must be at least 1');
    if (rc.count * rc.visits > theme.shift.customers) problems.push('shift regulars: more visits than customers');
    if (!(theme.regulars ?? []).length) problems.push('shift regulars: the theme has no regulars');
  }
  for (const t of theme.titles) {
    needText(t.key, 'titles');
    needText(`${t.key}.sub`, 'titles');
  }
  if (theme.backdropArt) needArt(theme.backdropArt, 'backdrop');
  const st = theme.streak;
  if (st) {
    if (st.freezeEvery !== undefined && !(st.freezeEvery >= 1)) problems.push('streak: freezeEvery must be at least 1');
    if (st.maxFreezes !== undefined && !(st.maxFreezes >= 0)) problems.push('streak: maxFreezes must be 0 or more');
    const ms = st.milestones ?? [];
    if (ms.some((m, i) => !(m >= 1) || (i > 0 && m <= ms[i - 1]))) problems.push('streak: milestones must be positive and ascending');
  }

  const it = Object.keys(keys('it')).sort();
  const en = new Set(Object.keys(keys('en')));
  for (const k of it) if (!en.has(k)) problems.push(`i18n: "${k}" missing in en`);
  for (const k of en) if (!(k in keys('it'))) problems.push(`i18n: "${k}" missing in it`);
  return problems;
}
