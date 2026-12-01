import { describe, expect, it } from 'vitest';
import { buildSummary, recordAt, shareText } from '../src/engine/core/summary';
import type { OrderRecord } from '../src/engine/core/types';
import theme from '../src/themes/bar';

const rec = (outcome: OrderRecord['outcome'], tipCents: number): OrderRecord => ({
  items: ['caffe'], customerType: 'pensionato', outcome, accuracy: outcome === 'perfect' ? 1 : 0.5,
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
    expect(txt).toBe(['Il Solito #3 ☕ 03/12/2026', '🟩🟨🟥⬛🟩🟩🟩🟩🟩🟩⬜⬜', 'Mance € 2,30 · Barista'].join('\n'));
  });
  it('free text and an unfinished shift', () => {
    const f = buildSummary(theme, 'free', '2026-12-03', 3, records.slice(0, 3), false);
    const txt = shareText(theme, f, { freeMode: 'Free shift', tips: 'Tips', title: 'Stagista', money: '€0.50' });
    expect(txt.split('\n')[0]).toBe('Il Solito ☕ Free shift');
    expect(txt.split('\n')[1]).toBe('🟩🟨🟥⬜⬜⬜⬜⬜⬜⬜⬜⬜');
  });
  it('squares follow the customer index, not the order customers finished in', () => {
    const late = { ...rec('wrong', 0), index: 2 };
    const early = { ...rec('perfect', 40), index: 0 };
    const sum = buildSummary(theme, 'free', '2026-12-03', 3, [early, late], false);
    expect(recordAt(sum, 1)).toBeUndefined();
    const txt = shareText(theme, sum, { freeMode: 'Free', tips: 'Tips', title: 'x', money: '€0' });
    expect(txt.split('\n')[1]).toBe('🟩⬜🟥⬜⬜⬜⬜⬜⬜⬜⬜⬜');
  });
  it('keeps the best combo and the number of customers', () => {
    const sum = buildSummary(theme, 'free', '2026-12-03', 3, [{ ...rec('perfect', 40), combo: 4 }, { ...rec('wrong', 0), combo: 0 }], true);
    expect(sum).toMatchObject({ maxCombo: 4, customers: 12 });
  });
  it('daily text ends with the streak; free shifts never show it', () => {
    const labels = { freeMode: 'Turno libero', tips: 'Mance', title: 'Barista', money: '€ 2,30' };
    expect(shareText(theme, { ...s, streak: 7 }, labels).split('\n')).toEqual([
      'Il Solito #3 ☕ 03/12/2026', '🟩🟨🟥⬛🟩🟩🟩🟩🟩🟩⬜⬜', 'Mance € 2,30 · Barista', '🔥 7',
    ]);
    expect(shareText(theme, { ...s, mode: 'free', streak: 7 }, labels).split('\n')).toHaveLength(3);
  });
});
