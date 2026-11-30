import { describe, expect, it } from 'vitest';
import { buildSummary, shareText } from '../src/engine/core/summary';
import type { OrderRecord } from '../src/engine/core/types';
import theme from '../src/themes/bar';

const rec = (outcome: OrderRecord['outcome'], tipCents: number): OrderRecord => ({
  recipe: 'caffe', customerType: 'pensionato', outcome, accuracy: outcome === 'perfect' ? 1 : 0.5,
  tipCents, reaction: 'happy', timeMs: 3000,
});

describe('summary and share text', () => {
  const records = [rec('perfect', 40), rec('acceptable', 10), rec('wrong', 0), rec('timeout', 0), ...Array.from({ length: 6 }, () => rec('perfect', 30))];
  const s = buildSummary(theme, 'daily', '2026-12-03', 3, records, true);
  it('counts served, errors and tips', () => {
    expect(s).toMatchObject({ served: 8, errors: 2, totalTipsCents: 230 });
  });
  it('daily text: number, date, squares, tips and title', () => {
    const txt = shareText(theme, s, { freeMode: 'Turno libero', tips: 'Mance', title: 'Barista', money: '€ 2,30' });
    expect(txt).toBe(['Il Solito #3 ☕ 03/12/2026', '🟩🟨🟥⬛🟩🟩🟩🟩🟩🟩', 'Mance € 2,30 · Barista'].join('\n'));
  });
  it('free text and an unfinished shift', () => {
    const f = buildSummary(theme, 'free', '2026-12-03', 3, records.slice(0, 3), false);
    const txt = shareText(theme, f, { freeMode: 'Free shift', tips: 'Tips', title: 'Stagista', money: '€0.50' });
    expect(txt.split('\n')[0]).toBe('Il Solito ☕ Free shift');
    expect(txt.split('\n')[1]).toBe('🟩🟨🟥⬜⬜⬜⬜⬜⬜⬜');
  });
});
