import { describe, expect, it } from 'vitest';
import { bindI18n, formatMoney, t } from '../src/engine/ui/text';
import { createI18n } from '../src/services/i18n';
import { createStorage } from '../src/services/storage';
import theme from '../src/themes/bar';

describe('view text helper (bound to the i18n service)', () => {
  it('translates UI and theme keys and formats money in the bound language', () => {
    const i18n = createI18n({ storage: createStorage('test', null), theme: theme.i18n, languages: ['it-IT'] });
    bindI18n(i18n);
    expect(t('ui.customer', { n: 3, total: 10 })).toBe('Cliente 3/10');
    expect(t('station.lattiera')).toBe('Latte');
    expect(formatMoney(340).replace(/\s/g, ' ')).toBe('3,40 €');
    i18n.setLang('en');
    expect(t('ui.customer', { n: 3, total: 10 })).toBe('Customer 3/10');
    expect(formatMoney(340)).toBe('€3.40');
  });
});
