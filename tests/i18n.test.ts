import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createI18n, detectLang, LANG_KEY, LANGS, UI_LOCALES } from '../src/services/i18n';
import { createStorage } from '../src/services/storage';
import theme from '../src/themes/bar';

const memStorage = () => createStorage('test', null);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('i18n', () => {
  it('UI locales: it and en have the same keys', () => {
    expect(Object.keys(UI_LOCALES.en).sort()).toEqual(Object.keys(UI_LOCALES.it).sort());
  });
  it('theme texts: it and en have the same keys', () => {
    expect(Object.keys(theme.i18n.en).sort()).toEqual(Object.keys(theme.i18n.it).sort());
  });
  it('no empty translations', () => {
    for (const lang of LANGS) {
      for (const [k, v] of Object.entries({ ...UI_LOCALES[lang], ...theme.i18n[lang] })) expect(v.trim(), `${lang} ${k}`).not.toBe('');
    }
  });
  it('every literal t("key") in the source exists in Italian', () => {
    const src = fileURLToPath(new URL('../src', import.meta.url));
    const known = { ...UI_LOCALES.it, ...theme.i18n.it };
    const missing: string[] = [];
    for (const file of sourceFiles(src)) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([^'$]+)'/g)) {
        if (!(m[1] in known)) missing.push(`${file}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
    for (const lang of LANGS) expect(known).toHaveProperty(`lang.${lang}`);
  });

  it('detects the language from the browser', () => {
    expect(detectLang(['it-IT', 'en'])).toBe('it');
    expect(detectLang(['IT'])).toBe('it');
    expect(detectLang(['en-GB', 'it'])).toBe('en');
    expect(detectLang(['de-DE'])).toBe('en');
    expect(detectLang([])).toBe('en');
    expect(detectLang(undefined)).toBe('en');
  });
  it('a saved choice wins over the browser and survives a restart', () => {
    const storage = memStorage();
    const a = createI18n({ storage, languages: ['it-IT'] });
    expect(a.lang).toBe('it');
    a.setLang('en');
    expect(storage.get(LANG_KEY, null)).toBe('en');
    expect(createI18n({ storage, languages: ['it-IT'] }).lang).toBe('en');
  });
  it('ignores an invalid saved language', () => {
    const storage = memStorage();
    storage.set(LANG_KEY, 'fr');
    expect(createI18n({ storage, languages: ['it'] }).lang).toBe('it');
  });
  it('translates, interpolates and falls back', () => {
    const warnings: string[] = [];
    const i = createI18n({
      storage: memStorage(),
      languages: ['en'],
      theme: { it: { only: 'solo it' }, en: {} },
      warn: (m) => warnings.push(m),
    });
    expect(i.t('menu.free')).toBe('Free shift');
    expect(i.t('menu.daily.sub', { n: 3 })).toContain('#3');
    expect(i.t('menu.daily.countdown', { time: '01:02:03' })).toBe('The next shift opens in 01:02:03');
    expect(i.t('only')).toBe('solo it'); // falls back to Italian
    expect(i.t('nope.missing')).toBe('nope.missing');
    expect(warnings).toEqual(['i18n: missing key "nope.missing"']);
  });
  it('notifies listeners when the language changes', () => {
    const i = createI18n({ storage: memStorage(), languages: ['it'] });
    const seen: string[] = [];
    i.onChange((l) => seen.push(l));
    i.setLang('it'); // no change
    i.setLang('en');
    expect(seen).toEqual(['en']);
    expect(i.t('menu.free')).toBe('Free shift');
  });
  it('drink names stay Italian, the description is translated', () => {
    const cappuccino = theme.recipes.find((r) => r.id === 'cappuccino')!;
    const en = createI18n({ storage: memStorage(), languages: ['en'], theme: theme.i18n });
    const it = createI18n({ storage: memStorage(), languages: ['it'], theme: theme.i18n });
    expect(en.drink(cappuccino).name).toBe('Cappuccino');
    expect(it.drink(cappuccino).name).toBe('Cappuccino');
    expect(en.drink(cappuccino).desc).toBe(theme.i18n.en['recipe.cappuccino.desc']);
    expect(it.drink(cappuccino).desc).toBe(theme.i18n.it['recipe.cappuccino.desc']);
  });
  it('formats euros per language', () => {
    const norm = (s: string) => s.replace(/\s/g, ' ');
    expect(norm(createI18n({ storage: memStorage(), languages: ['it'] }).money(340))).toBe('3,40 €');
    expect(createI18n({ storage: memStorage(), languages: ['en'] }).money(340)).toBe('€3.40');
  });
});
