// The receipt data at the end of a shift and the Wordle-style share text.

import { shiftScore, shiftTitle } from './scoring';
import type { GameMode, OrderRecord, ShiftSummary, ThemeDefinition } from './types';

export function buildSummary(
  theme: ThemeDefinition,
  mode: GameMode,
  dateKey: string,
  dayNumber: number,
  records: OrderRecord[],
  complete: boolean,
): ShiftSummary {
  const score = shiftScore(records, theme.shift.customers);
  return {
    mode,
    dateKey,
    dayNumber,
    orders: records.map((r) => ({ ...r })),
    totalTipsCents: records.reduce((a, r) => a + r.tipCents, 0),
    served: records.filter((r) => r.outcome === 'perfect' || r.outcome === 'acceptable').length,
    errors: records.filter((r) => r.outcome === 'wrong' || r.outcome === 'timeout').length,
    score,
    titleKey: shiftTitle(score, theme.titles).key,
    complete,
  };
}

export const OUTCOME_EMOJI: Record<OrderRecord['outcome'], string> = {
  perfect: '🟩',
  acceptable: '🟨',
  wrong: '🟥',
  timeout: '⬛',
};

export interface ShareTextLabels {
  /** e.g. "Turno libero" / "Free shift"; used instead of the day number in free mode. */
  freeMode: string;
  /** e.g. "Mance" / "Tips". */
  tips: string;
  /** The translated title (e.g. "Barista provetto"). */
  title: string;
  /** Formatted total tips (e.g. "€ 3,40"). */
  money: string;
  url?: string;
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY'. */
export function formatDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export function shareText(theme: ThemeDefinition, s: ShiftSummary, labels: ShareTextLabels): string {
  const header =
    s.mode === 'daily'
      ? `${theme.title} #${s.dayNumber} ${theme.shareEmoji} ${formatDateKey(s.dateKey)}`
      : `${theme.title} ${theme.shareEmoji} ${labels.freeMode}`;
  const squares = Array.from({ length: theme.shift.customers }, (_, i) => {
    const r = s.orders[i];
    return r ? OUTCOME_EMOJI[r.outcome] : '⬜';
  }).join('');
  const lines = [header, squares, `${labels.tips} ${labels.money} · ${labels.title}`];
  if (labels.url) lines.push(labels.url);
  return lines.join('\n');
}
