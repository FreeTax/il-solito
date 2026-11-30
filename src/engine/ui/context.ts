// What every scene needs: the active theme and the services. Stored once in the game registry.

import type Phaser from 'phaser';
import type { Services } from '../../services';
import type { ThemeDefinition } from '../core/types';

export interface GameContext {
  theme: ThemeDefinition;
  services: Services;
}

const KEY = 'ctx';

export function setContext(game: Phaser.Game, ctx: GameContext): void {
  game.registry.set(KEY, ctx);
}

export function getContext(scene: Phaser.Scene): GameContext {
  return scene.registry.get(KEY) as GameContext;
}
