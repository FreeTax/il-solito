// Connects the services to the game's event bus (engine/core/events.ts): sounds, analytics and
// the daily-shift record. The scenes only announce what happens; everything else lives here.

import { dayNumber } from '../engine/core/daily';
import { gameEvents, type GameEvents } from '../engine/core/events';
import { buildSummary } from '../engine/core/summary';
import type { ThemeDefinition } from '../engine/core/types';
import { saveDailyProgress } from './dailyRecord';
import type { Services } from './index';

export function connectGameEvents(theme: ThemeDefinition, services: Services, bus: GameEvents = gameEvents): () => void {
  const { audio, analytics, storage } = services;
  const offs: (() => void)[] = [];
  const on: GameEvents['on'] = (name, handler) => {
    const off = bus.on(name, handler);
    offs.push(off);
    return off;
  };

  // ---- Sounds
  on('pour:start', (e) => e.sound && audio.start(e.sound));
  on('pour:stop', (e) => e.sound && audio.stop(e.sound));
  on('tap', (e) => e.sound && audio.play(e.sound));
  on('container:select', () => audio.play('select'));
  on('drink:trash', () => audio.play('trash'));
  on('drink:overflow', () => audio.play('overflow'));
  on('drink:served', () => audio.play('serve'));
  on('customer:arrive', () => audio.play('arrive', 0.6));
  on('customer:reaction', (e) => audio.play(e.reaction));
  on('tip', () => audio.play('coin'));
  on('ui:click', () => audio.play('click', 0.7));
  on('shift:end', () => audio.stopAll());

  // ---- Analytics
  let mode: 'free' | 'daily' = 'free';
  on('shift:start', (e) => {
    mode = e.mode;
    analytics.track({ name: 'shift_start', mode: e.mode, dayNumber: e.mode === 'daily' ? dayNumber(e.dateKey, theme.dailyEpoch) : undefined });
  });
  on('drink:served', (e) =>
    analytics.track({
      name: 'order_result', mode, index: e.order.index, recipe: e.record.recipe, outcome: e.record.outcome,
      accuracy: e.record.accuracy, tipCents: e.record.tipCents, timeMs: e.record.timeMs,
    }),
  );
  on('customer:reaction', (e) => {
    if (!e.timeout) return;
    analytics.track({ name: 'order_result', mode, index: e.order.index, recipe: e.order.recipe, outcome: 'timeout', accuracy: 0, tipCents: 0, timeMs: e.order.patienceSec * 1000 });
  });
  on('shift:end', ({ summary: s }) =>
    analytics.track({
      name: 'shift_end', mode: s.mode, complete: s.complete, score: s.score, served: s.served,
      errors: s.errors, totalTipsCents: s.totalTipsCents, titleKey: s.titleKey,
    }),
  );

  // ---- Daily shift record: progress after every customer, 'done' at the end.
  on('shift:progress', (e) => {
    if (e.mode !== 'daily') return;
    saveDailyProgress(storage, buildSummary(theme, 'daily', e.dateKey, dayNumber(e.dateKey, theme.dailyEpoch), e.records, false));
  });
  on('shift:end', ({ summary }) => {
    if (summary.mode === 'daily') saveDailyProgress(storage, summary);
  });

  return () => offs.forEach((off) => off());
}
