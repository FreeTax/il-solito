// Translations without a library. UI texts live in services/locales/*.json, theme texts in
// theme.i18n; both are merged (the theme wins on a clash). Missing keys fall back to Italian,
// then to the key itself (with a console warning in dev).
// Drink names are never translated: they come from recipe.name; only the short description is.

import type { Lang, RecipeDef } from '../engine/core/types';
import type { KeyValueStore } from './storage';
import en from './locales/en.json';
import it from './locales/it.json';

export const LANGS: readonly Lang[] = ['it', 'en'];
export const UI_LOCALES: Record<Lang, Record<string, string>> = { it, en };

/** Storage key of the language chosen by hand (absent = follow the browser). */
export const LANG_KEY = 'lang';

export type TParams = Record<string, string | number>;

export interface I18n {
  readonly lang: Lang;
  t(key: string, params?: TParams): string;
  /** Whether a key has a text (in the current language or the Italian fallback). */
  has(key: string): boolean;
  /** Saves the choice and notifies listeners (scenes restart to redraw their texts). */
  setLang(lang: Lang): void;
  onChange(listener: (lang: Lang) => void): () => void;
  /** Euro amount from cents, e.g. 340 → "3,40 €" (it) / "€3.40" (en). */
  money(cents: number): string;
  /** Italian drink name + translated short description. */
  drink(recipe: Pick<RecipeDef, 'name' | 'descKey'>): { name: string; desc: string };
}

/** Browser languages → game language: any "it*" → it, anything else → en. */
export function detectLang(languages: readonly string[] | undefined): Lang {
  const first = languages?.find((l) => typeof l === 'string' && l.length > 0);
  return first?.toLowerCase().startsWith('it') ? 'it' : 'en';
}

function browserLanguages(): readonly string[] {
  const nav = globalThis.navigator;
  if (!nav) return [];
  return nav.languages?.length ? nav.languages : nav.language ? [nav.language] : [];
}

export function interpolate(text: string, params?: TParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

export interface I18nOptions {
  storage: KeyValueStore;
  /** Theme texts (theme.i18n). */
  theme?: Partial<Record<Lang, Record<string, string>>>;
  /** Defaults to navigator.languages. */
  languages?: readonly string[];
  warn?: (msg: string) => void;
}

export function createI18n(opts: I18nOptions): I18n {
  const tables: Record<Lang, Record<string, string>> = {
    it: { ...UI_LOCALES.it, ...opts.theme?.it },
    en: { ...UI_LOCALES.en, ...opts.theme?.en },
  };
  const saved = opts.storage.get<string | null>(LANG_KEY, null);
  let lang: Lang = LANGS.includes(saved as Lang) ? (saved as Lang) : detectLang(opts.languages ?? browserLanguages());
  const listeners = new Set<(lang: Lang) => void>();
  const warned = new Set<string>();
  let moneyFmt = new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' });

  const t = (key: string, params?: TParams): string => {
    const text = tables[lang][key] ?? tables.it[key];
    if (text === undefined) {
      if (opts.warn && !warned.has(key)) {
        warned.add(key);
        opts.warn(`i18n: missing key "${key}"`);
      }
      return key;
    }
    return interpolate(text, params);
  };

  return {
    get lang() {
      return lang;
    },
    t,
    has: (key) => tables[lang][key] !== undefined || tables.it[key] !== undefined,
    setLang(next: Lang) {
      opts.storage.set(LANG_KEY, next);
      if (next === lang) return;
      lang = next;
      moneyFmt = new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' });
      for (const l of listeners) l(lang);
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    money: (cents) => moneyFmt.format(cents / 100),
    drink: (recipe) => ({ name: recipe.name, desc: t(recipe.descKey) }),
  };
}
