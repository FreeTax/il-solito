// On-screen text. Every string comes from the theme's it/en text files through t(key);
// the i18n service can later replace this module (same t() signature).

import type { Lang, ThemeDefinition } from '../core/types';

let strings: Record<string, string> = {};
let fallback: Record<string, string> = {};
let lang: Lang = 'it';

export function detectLang(languages: readonly string[] = globalThis.navigator?.languages ?? []): Lang {
  // The first preferred language decides; no information → Italian.
  return languages.length === 0 || languages[0].toLowerCase().startsWith('it') ? 'it' : 'en';
}

export function initText(theme: ThemeDefinition, language: Lang = detectLang()): void {
  lang = language;
  strings = theme.i18n[language] ?? {};
  fallback = theme.i18n.it ?? {};
}

export function getLang(): Lang {
  return lang;
}

/** Looks up a text key; `{name}` placeholders are filled from params. Unknown keys show the key. */
export function t(key: string, params?: Record<string, string | number>): string {
  let s = strings[key] ?? fallback[key];
  if (s === undefined) {
    if (import.meta.env?.DEV) console.warn(`Missing text "${key}"`);
    s = key;
  }
  if (params) s = s.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m));
  return s;
}

/** Cents → "€ 1,20" / "€1.20" in the current language. */
export function formatMoney(cents: number): string {
  return new Intl.NumberFormat(lang === 'it' ? 'it-IT' : 'en-GB', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}
