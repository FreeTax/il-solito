import Phaser from 'phaser';
import './phaserExtras';
import type { Services } from '../../services';
import type { ThemeDefinition } from '../core/types';
import { setContext } from './context';
import { GAME_H, GAME_W } from './layout';
import { BootScene } from './scenes/BootScene';

export function createGame(
  parent: string,
  theme: ThemeDefinition,
  services: Services,
  scenes: Phaser.Types.Scenes.SceneType[] = [],
): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: GAME_W,
    height: GAME_H,
    backgroundColor: theme.palette.background,
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    render: { antialias: true },
    scene: [BootScene, ...scenes],
  });
  setContext(game, { theme, services });
  return game;
}
