// Labels for the receipt image and the share text. Pure: safe to test in Node.
//
// The renderer asks the passed-in `t` first; when `t` has no translation (it returns the key
// itself, or an empty string) the built-in Italian/English default below is used. At integration
// these keys can move into services/locales/*.json; nothing else changes.

import { shareText } from '../../engine/core/summary';
import type { Lang, ShiftSummary, ThemeDefinition } from '../../engine/core/types';

export type TParams = Record<string, string | number>;
export type TFunction = (key: string, params?: TParams) => string;

export const RECEIPT_TEXTS: Record<Lang, Record<string, string>> = {
  it: {
    'receipt.header': 'Banco 1 · Cassa 1',
    'receipt.daily': 'Turno del giorno #{n}',
    'receipt.free': 'Turno libero',
    'receipt.unfinished': 'Turno interrotto',
    'receipt.col.item': 'Descrizione',
    'receipt.col.tip': 'Mancia',
    'receipt.outcome.perfect': 'perfetto',
    'receipt.outcome.acceptable': 'accettabile',
    'receipt.outcome.wrong': 'sbagliato',
    'receipt.outcome.timeout': "se n'è andato",
    'receipt.served': 'Serviti',
    'receipt.errors': 'Errori',
    'receipt.combo': 'Combo massima',
    'receipt.streak': 'Giorni di fila',
    'receipt.milestone': 'Traguardo: {name}!',
    'streak.milestone': '{n} giorni di fila',
    'receipt.unlocked': 'Nuova bevanda: {name}!',
    'receipt.regulars': 'Soliti ricordati',
    'receipt.total': 'Totale mance',
    'receipt.tips': 'Mance',
    'receipt.titleOfDay': 'Il titolo di oggi',
    'receipt.thanks': 'Grazie e arrivederci!',
    'receipt.comeback': 'Torna domani per il turno #{n}',
    'receipt.again': 'Un altro giro?',
    'receipt.notFiscal': 'Scontrino non fiscale · solo per gli amici',
  },
  en: {
    'receipt.header': 'Counter 1 · Till 1',
    'receipt.daily': 'Daily shift #{n}',
    'receipt.free': 'Free shift',
    'receipt.unfinished': 'Shift not finished',
    'receipt.col.item': 'Item',
    'receipt.col.tip': 'Tip',
    'receipt.outcome.perfect': 'perfect',
    'receipt.outcome.acceptable': 'okay',
    'receipt.outcome.wrong': 'wrong',
    'receipt.outcome.timeout': 'walked out',
    'receipt.served': 'Served',
    'receipt.errors': 'Mistakes',
    'receipt.combo': 'Best combo',
    'receipt.streak': 'Days in a row',
    'receipt.milestone': 'Milestone: {name}!',
    'streak.milestone': '{n} days in a row',
    'receipt.unlocked': 'New drink: {name}!',
    'receipt.regulars': 'Usuals remembered',
    'receipt.total': 'Total tips',
    'receipt.tips': 'Tips',
    'receipt.titleOfDay': "Today's title",
    'receipt.thanks': 'Grazie, see you soon!',
    'receipt.comeback': 'Come back tomorrow for shift #{n}',
    'receipt.again': 'One more round?',
    'receipt.notFiscal': 'Not a real receipt · just for friends',
  },
};

function interpolate(text: string, params?: TParams): string {
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}

/** Wraps `t` so that missing receipt keys fall back to RECEIPT_TEXTS[lang]. */
export function receiptLabeler(t: TFunction, lang: Lang): TFunction {
  return (key, params) => {
    const out = t(key, params);
    if (out && out !== key) return out;
    const def = RECEIPT_TEXTS[lang]?.[key] ?? RECEIPT_TEXTS.it[key];
    return def !== undefined ? interpolate(def, params) : out || key;
  };
}

/** Euro amount from cents, in the language's format ("0,40 €" in Italian, "€0.40" in English). */
export function formatEuro(cents: number, lang: Lang): string {
  return new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export interface ShareTextOptions {
  t: TFunction;
  lang: Lang;
  formatMoney?: (cents: number) => string;
  url?: string;
}

/** The Wordle-style text (engine/core shareText) with its labels filled from `t`. */
export function receiptShareText(theme: ThemeDefinition, summary: ShiftSummary, opts: ShareTextOptions): string {
  const label = receiptLabeler(opts.t, opts.lang);
  const money = (opts.formatMoney ?? ((c: number) => formatEuro(c, opts.lang)))(summary.totalTipsCents);
  return shareText(theme, summary, {
    freeMode: label('receipt.free'),
    tips: label('receipt.tips'),
    title: opts.t(summary.titleKey),
    money,
    url: opts.url,
  });
}
