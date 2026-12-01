// The only progression state saved on the device: the tips earned in total (all shifts, never
// spent). What they unlock is derived from theme.progression (engine/core/progression.ts).
// Stored as { v: 1, tipsCents } under "<ns>:progress".

import type { KeyValueStore } from './storage';

export const PROGRESS_KEY = 'progress';
export const PROGRESS_VERSION = 1;

export interface Progress {
  tipsCents: number;
}

export function readProgress(storage: KeyValueStore): Progress {
  const raw = storage.get<{ v?: unknown; tipsCents?: unknown } | null>(PROGRESS_KEY, null);
  const tips = raw && typeof raw.tipsCents === 'number' && Number.isFinite(raw.tipsCents) ? Math.max(0, Math.round(raw.tipsCents)) : 0;
  return { tipsCents: tips };
}

/** Adds a tip to the total (called after every customer who tipped, in any mode). */
export function addTips(storage: KeyValueStore, cents: number): Progress {
  const p = readProgress(storage);
  if (cents > 0) {
    p.tipsCents += Math.round(cents);
    storage.set(PROGRESS_KEY, { v: PROGRESS_VERSION, tipsCents: p.tipsCents });
  }
  return p;
}
