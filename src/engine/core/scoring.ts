// Tips, customer reactions, shift score and the title printed on the receipt.

import type { OrderRecord, Outcome, Reaction, ScoringConfig, TitleDef } from './types';

export interface TipInput {
  outcome: Outcome;
  accuracy: number;
  /** Patience left when served, 0..1. */
  patienceLeft: number;
  tipMul: number;
  cfg: ScoringConfig;
}

/** Tip in cents: zero for a wrong drink, otherwise grows with accuracy and speed. */
export function computeTip({ outcome, accuracy, patienceLeft, tipMul, cfg }: TipInput): number {
  if (outcome === 'wrong') return 0;
  const outcomeMul = outcome === 'perfect' ? 1 : 0.5;
  const raw =
    cfg.baseTipCents * tipMul * outcomeMul * (0.5 + 0.5 * clamp01(accuracy)) * (0.5 + clamp01(patienceLeft));
  const step = Math.max(1, cfg.tipRoundCents);
  return Math.round(raw / step) * step;
}

export function customerReaction(outcome: Outcome | 'timeout', patienceLeft: number, cfg: ScoringConfig): Reaction {
  if (outcome === 'wrong' || outcome === 'timeout') return 'angry';
  if (outcome === 'perfect' && patienceLeft >= cfg.happyMinPatience) return 'happy';
  return 'neutral';
}

/** 0..100 for one order: perfect up to 100, acceptable up to 60, wrong or timeout 0. */
export function orderScore(r: Pick<OrderRecord, 'outcome' | 'accuracy'>): number {
  if (r.outcome === 'perfect') return 100 * r.accuracy;
  if (r.outcome === 'acceptable') return 60 * r.accuracy;
  return 0;
}

/** Average over all customers of the shift (customers not reached count as 0). */
export function shiftScore(records: Pick<OrderRecord, 'outcome' | 'accuracy'>[], totalCustomers: number): number {
  if (totalCustomers <= 0) return 0;
  const sum = records.reduce((a, r) => a + orderScore(r), 0);
  return Math.round(sum / totalCustomers);
}

export function shiftTitle(score: number, titles: TitleDef[]): TitleDef {
  let best = titles[0];
  for (const t of titles) if (score >= t.minScore) best = t;
  return best;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
