// Data passed between scenes with scene.start(key, data).

import type { GameMode, ShiftSummary } from '../core/types';

/**
 * MenuScene → scene.start('Game', data).
 * - free:  seed = randomSeed(), dateKey = today in Rome, dayNumber = 0.
 * - daily: seed = dailySeed(theme.id, theme.version, dateKey), dayNumber = dayNumber(dateKey, theme.dailyEpoch).
 *   The daily record is already marked 'started' in storage when GameScene starts
 *   (services/dailyRecord.ts); GameScene should call saveDailyProgress() after every customer.
 * The shift plan is generateShiftPlan(theme, mulberry32(seed)).
 */
export interface GameStartData {
  mode: GameMode;
  seed: number;
  dateKey: string;
  dayNumber: number;
}

/** MenuScene → scene.start('Receipt', data), to see today's daily receipt again. */
export interface ReceiptStartData {
  summary: ShiftSummary;
}
