import { describe, expect, it } from 'vitest';
import { buildSummary } from '../src/engine/core/summary';
import type { OrderRecord } from '../src/engine/core/types';
import { receiptFileName } from '../src/services/share/receiptImage';
import { formatEuro, RECEIPT_TEXTS, receiptLabeler, receiptShareText, type TFunction } from '../src/services/share/receiptTexts';
import theme from '../src/themes/bar';

const rec = (outcome: OrderRecord['outcome'], tipCents: number): OrderRecord => ({
  items: ['caffe'], customerType: 'pensionato', outcome, accuracy: 1, tipCents, reaction: 'happy', timeMs: 3000,
});
const records = [rec('perfect', 40), rec('acceptable', 10), rec('wrong', 0), rec('timeout', 0), ...Array.from({ length: 6 }, () => rec('perfect', 30))];

/** A `t` that only knows the theme texts (like the real one before the receipt keys are added). */
const themeT = (lang: 'it' | 'en'): TFunction => (key) => theme.i18n[lang][key] ?? key;

describe('receipt labels', () => {
  it('it and en have the same keys', () => {
    expect(Object.keys(RECEIPT_TEXTS.en).sort()).toEqual(Object.keys(RECEIPT_TEXTS.it).sort());
  });

  it('uses t first, then the built-in defaults with interpolation', () => {
    const t: TFunction = (key) => (key === 'receipt.free' ? 'Turno a piacere' : key);
    const label = receiptLabeler(t, 'it');
    expect(label('receipt.free')).toBe('Turno a piacere');
    expect(label('receipt.daily', { n: 7 })).toBe('Turno del giorno #7');
    expect(receiptLabeler(t, 'en')('receipt.comeback', { n: 8 })).toBe('Come back tomorrow for shift #8');
    expect(label('missing.key')).toBe('missing.key');
  });

  it('formats euros per language', () => {
    expect(formatEuro(340, 'it').replace(/\s/g, ' ')).toBe('3,40 €');
    expect(formatEuro(340, 'en')).toBe('€3.40');
  });
});

describe('share text with labels', () => {
  it('daily, Italian', () => {
    const s = buildSummary(theme, 'daily', '2026-12-03', 3, records, true);
    const txt = receiptShareText(theme, s, { t: themeT('it'), lang: 'it' }).replace(/[\u00a0\u202f]/g, ' ');
    expect(txt.split('\n')).toEqual(['Il Solito #3 ☕ 03/12/2026', '🟩🟨🟥⬛🟩🟩🟩🟩🟩🟩⬜⬜', `Mance 2,30 € · ${theme.i18n.it[s.titleKey]}`]);
  });

  it('free shift, English, title stays Italian, optional url', () => {
    const s = buildSummary(theme, 'free', '2026-12-03', 3, records.slice(0, 3), false);
    const txt = receiptShareText(theme, s, { t: themeT('en'), lang: 'en', url: 'https://example.org' });
    expect(txt.split('\n')).toEqual(['Il Solito ☕ Free shift', '🟩🟨🟥⬜⬜⬜⬜⬜⬜⬜⬜⬜', 'Tips €0.50 · Stagista', 'https://example.org']);
  });

  it('file names', () => {
    const d = buildSummary(theme, 'daily', '2026-12-03', 3, records, true);
    const f = buildSummary(theme, 'free', '2026-12-03', 3, records, true);
    expect(receiptFileName(theme, d)).toBe('il-solito-2026-12-03.png');
    expect(receiptFileName(theme, f)).toBe('il-solito-libero-2026-12-03.png');
  });
});

describe('no-op services', async () => {
  const { NoopMonetizationService } = await import('../src/services/monetization');
  const { NoopAnalyticsService } = await import('../src/services/analytics');
  it('monetization answers unavailable / false', async () => {
    const m = new NoopMonetizationService();
    expect(await m.showRewardedAd('double_tips')).toBe('unavailable');
    expect(m.isAdsRemoved()).toBe(false);
    expect(await m.purchaseRemoveAds()).toBe(false);
  });
  it('analytics track does not throw', () => {
    expect(() => new NoopAnalyticsService(false).track({ name: 'lang_change', lang: 'en' })).not.toThrow();
  });
});
