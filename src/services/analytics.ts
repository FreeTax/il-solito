// Analytics behind an interface, with typed events. The prototype ships the no-op version
// (it logs to the console in dev); a real provider implements the same interface later.

import type { GameMode, Lang, Outcome } from '../engine/core/types';

export type AnalyticsEvent =
  | { name: 'shift_start'; mode: GameMode; dayNumber?: number }
  | { name: 'order_result'; mode: GameMode; index: number; items: string[]; outcome: Outcome | 'timeout'; accuracy: number; tipCents: number; timeMs: number }
  | { name: 'shift_end'; mode: GameMode; complete: boolean; score: number; served: number; errors: number; totalTipsCents: number; titleKey: string }
  | { name: 'share'; kind: 'image' | 'text'; result: 'shared' | 'downloaded' | 'copied' | 'cancelled' | 'failed' }
  | { name: 'lang_change'; lang: Lang }
  | { name: 'mute_change'; muted: boolean };

export type AnalyticsEventName = AnalyticsEvent['name'];

export interface AnalyticsService {
  track(event: AnalyticsEvent): void;
}

/** Sends nothing. With `log` (default: dev builds only) it prints each event to the console. */
export class NoopAnalyticsService implements AnalyticsService {
  constructor(private readonly log: boolean = Boolean(import.meta.env?.DEV)) {}

  track(event: AnalyticsEvent): void {
    if (this.log) console.debug('[analytics]', event.name, event);
  }
}
