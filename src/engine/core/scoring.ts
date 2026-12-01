// Tips, customer reactions, shift score and the title printed on the receipt.

import type { OrderRecord, Outcome, Reaction, ScoringConfig, TitleDef } from './types';

export interface TipInput {
  outcome: Outcome;
  accuracy: number;
  /** Patience left when served, 0..1. */
  patienceLeft: number;
  tipMul: number;
  cfg: ScoringConfig;
  /** Things in the order (each one tips). Default 1. */
  items?: number;
  /** Sum of the items' tip weights (difficulty bonus, see difficultyTipMul). Default: `items`. */
  weight?: number;
  /** Any other multiplier (e.g. a regular's usual remembered ×1.5, peeked ×0.5). Default 1. */
  extraMul?: number;
  /** Streak length including this customer (see comboMultiplier). Default 0. */
  combo?: number;
}

/** Tip multiplier for a streak of `combo` customers served without mistakes (1 for the first). */
export function comboMultiplier(combo: number, cfg: ScoringConfig): number {
  if (!cfg.combo || combo <= 1) return 1;
  return 1 + Math.min(cfg.combo.max, cfg.combo.step * (combo - 1));
}

/** Tip in cents: zero for a wrong drink, otherwise grows with accuracy and speed. */
export function computeTip({ outcome, accuracy, patienceLeft, tipMul, cfg, items = 1, weight, combo = 0, extraMul = 1 }: TipInput): number {
  if (outcome === 'wrong') return 0;
  const outcomeMul = outcome === 'perfect' ? 1 : 0.5;
  const raw =
    cfg.baseTipCents * tipMul * outcomeMul * (0.5 + 0.5 * clamp01(accuracy)) * (0.5 + clamp01(patienceLeft)) *
    (weight ?? Math.max(1, items)) * comboMultiplier(combo, cfg) * extraMul;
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
