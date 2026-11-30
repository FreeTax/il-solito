// Entry point: picks the theme (VITE_THEME, default "bar"), then starts the game.

import type { ThemeDefinition } from './engine/core/types';
import { createGame } from './engine/ui/createGame';
import { GameScene } from './engine/ui/scenes/GameScene';
import { MenuScene } from './engine/ui/scenes/MenuScene';
import { ReceiptScene } from './engine/ui/scenes/ReceiptScene';
import { createServices } from './services';
import { connectGameEvents } from './services/gameHooks';

const themes = import.meta.glob<{ default: ThemeDefinition }>('./themes/*/index.ts');

async function start(): Promise<void> {
  const name = import.meta.env.VITE_THEME || 'bar';
  const load = themes[`./themes/${name}/index.ts`];
  if (!load) throw new Error(`Unknown theme "${name}"`);
  const theme = (await load()).default;
  const services = createServices(theme);
  connectGameEvents(theme, services);
  const game = createGame('game', theme, services, [MenuScene, GameScene, ReceiptScene]);
  // Dev only: lets automated checks read the game state from the browser console.
  if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = game;
}

void start();
