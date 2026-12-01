// On-screen text for the views. There is one translation system: the i18n service
// (src/services/i18n.ts). This module only binds it once at boot so views can call t(key)
// without passing the service around.

import type { I18n, TParams } from '../../services/i18n';

let current: I18n | null = null;

/** Called once by BootScene with the game's i18n service. */
export function bindI18n(i18n: I18n): void {
  current = i18n;
}

/** Translates a key (UI locales + theme texts); `{name}` placeholders are filled from params. */
export function t(key: string, params?: TParams): string {
  return current ? current.t(key, params) : key;
}

/** Cents → euros in the current language ("3,40 €" / "€3.40"). */
export function formatMoney(cents: number): string {
  return current ? current.money(cents) : (cents / 100).toFixed(2);
}

/** Whether a text key exists (to fall back on a generic text when a theme leaves one out). */
export function hasText(key: string): boolean {
  return current ? current.has(key) : false;
}

/** The theme's name for a streak milestone, or the generic "{n} days in a row". */
export function milestoneName(n: number): string {
  return hasText(`streak.milestone.${n}`) ? t(`streak.milestone.${n}`) : t('streak.milestone', { n });
}
