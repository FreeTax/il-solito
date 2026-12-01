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
  /** «Il solito!» visits in the plan (default: those in the records). */
  usualVisits?: number,
): ShiftSummary {
  const score = shiftScore(records, theme.shift.customers);
  const usualTotal = usualVisits ?? records.filter((r) => r.usual).length;
  const summary: ShiftSummary = {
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
    customers: theme.shift.customers,
    maxCombo: records.reduce((m, r) => Math.max(m, r.combo ?? 0), 0),
  };
  if (usualTotal > 0) summary.regulars = { remembered: records.filter((r) => r.remembered).length, total: usualTotal };
  return summary;
}

/** Planned customers of a summary (older saved summaries do not store it). */
export function summaryCustomers(theme: ThemeDefinition, s: ShiftSummary): number {
  return s.customers ?? theme.shift.customers;
}

/** Customer i's record, or undefined if they were not reached (records are matched by plan index). */
export function recordAt(s: ShiftSummary, i: number): OrderRecord | undefined {
  return s.orders.find((r, k) => (r.index ?? k) === i);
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
  const squares = Array.from({ length: summaryCustomers(theme, s) }, (_, i) => {
    const r = recordAt(s, i);
    return r ? OUTCOME_EMOJI[r.outcome] : '⬜';
  }).join('');
  const lines = [header, squares, `${labels.tips} ${labels.money} · ${labels.title}`];
  const extras = shareExtras(s);
  if (extras) lines.push(extras);
  if (labels.url) lines.push(labels.url);
  return lines.join('\n');
}

/** The streak emoji in the share text. */
export const STREAK_EMOJI = '🔥';

/** The regulars' emoji in the share text («soliti» remembered). */
export const REGULARS_EMOJI = '🔁';

/** Last line of the share text: the streak (daily shifts) and the usuals remembered; empty when nothing to add. */
export function shareExtras(s: ShiftSummary): string {
  const parts: string[] = [];
  if (s.mode === 'daily' && (s.streak ?? 0) > 0) parts.push(`${STREAK_EMOJI} ${s.streak}`);
  if (s.regulars && s.regulars.total > 0) parts.push(`${REGULARS_EMOJI} ${s.regulars.remembered}/${s.regulars.total}`);
  return parts.join(' · ');
}
