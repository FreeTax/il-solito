import { describe, expect, it } from 'vitest';
import { detectLang, formatMoney, initText, t } from '../src/engine/ui/text';
import theme from '../src/themes/bar';

describe('text helper', () => {
  it('detects Italian from the browser languages, English otherwise', () => {
    expect(detectLang(['it-IT', 'en'])).toBe('it');
    expect(detectLang(['en-US', 'it'])).toBe('en');
    expect(detectLang([])).toBe('it');
    expect(detectLang(['de-DE', 'en-GB'])).toBe('en');
  });
  it('reads theme texts and fills placeholders', () => {
    initText(theme, 'it');
    expect(t('ui.customer', { n: 3, total: 10 })).toBe('Cliente 3/10');
    initText(theme, 'en');
    expect(t('ui.customer', { n: 3, total: 10 })).toBe('Customer 3/10');
    expect(t('nope.missing')).toBe('nope.missing');
  });
  it('formats money per language', () => {
    initText(theme, 'it');
    expect(formatMoney(340).replace(/\s/g, ' ')).toBe('3,40 €');
    initText(theme, 'en');
    expect(formatMoney(340)).toBe('€3.40');
  });
});
