// Entry point: the theme chosen at build time (VITE_THEME, default "bar"), the services, the game.

import theme from '@theme';
import { createGame } from './engine/ui/createGame';
import { BoardScene } from './engine/ui/scenes/BoardScene';
import { GameScene } from './engine/ui/scenes/GameScene';
import { MenuScene } from './engine/ui/scenes/MenuScene';
import { PauseScene } from './engine/ui/scenes/PauseScene';
import { ReceiptScene } from './engine/ui/scenes/ReceiptScene';
import { StatsScene } from './engine/ui/scenes/StatsScene';
import { createServices } from './services';
import { connectGameEvents } from './services/gameHooks';
import { registerServiceWorker } from './services/pwa';

const services = createServices(theme);
connectGameEvents(theme, services);
const game = createGame('game', theme, services, [MenuScene, GameScene, PauseScene, ReceiptScene, StatsScene, BoardScene]);
registerServiceWorker();

// Dev only: lets automated checks read the game state from the browser console.
if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = game;
