// Entry point: picks the theme (VITE_THEME, default "bar"), then starts the game.

import type { ThemeDefinition } from './engine/core/types';
import { createGame } from './engine/ui/createGame';
import { GameScene } from './engine/ui/scenes/GameScene';

const themes = import.meta.glob<{ default: ThemeDefinition }>('./themes/*/index.ts');

async function start(): Promise<void> {
  const name = import.meta.env.VITE_THEME || 'bar';
  const load = themes[`./themes/${name}/index.ts`];
  if (!load) throw new Error(`Unknown theme "${name}"`);
  const theme = (await load()).default;
  createGame('game', theme, [GameScene]);
}

void start();
