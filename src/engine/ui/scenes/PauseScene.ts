import Phaser from 'phaser';
import '../phaserExtras';
import type { GameMode } from '../../core/types';
import { getContext } from '../context';
import { panelTexture, textStyle } from '../draw';
import { GAME_H, GAME_W } from '../layout';
import { t } from '../text';
import { TextButton } from '../views/TextButton';

export interface PauseSceneData {
  mode: GameMode;
}

/** Overlay on top of the paused GameScene: resume, or leave the shift for the menu. */
export class PauseScene extends Phaser.Scene {
  private mode: GameMode = 'free';

  constructor() {
    super('Pause');
  }

  init(data: PauseSceneData): void {
    this.mode = data.mode;
  }

  create(): void {
    const p = getContext(this).theme.palette;
    const shade = this.add.graphics();
    shade.fillStyle(p.background, 0.72).fillRect(0, 0, GAME_W, GAME_H);
    const panelH = this.mode === 'daily' ? 640 : 560;
    const cy = GAME_H / 2;
    this.add.image(GAME_W / 2, cy, panelTexture(this.textures, 760, panelH, 48, p.panel, p.text)).setDisplaySize(760, panelH + 8);
    let y = cy - panelH / 2 + 110;
    this.add.text(GAME_W / 2, y, t('ui.pause'), textStyle(84, p.text, { fontStyle: '900' })).setOrigin(0.5);
    y += 160;
    new TextButton(this, GAME_W / 2, y, 560, 120, t('ui.resume'), p, () => this.resume(), true);
    y += 160;
    new TextButton(this, GAME_W / 2, y, 560, 120, t('ui.quit'), p, () => this.quit());
    if (this.mode === 'daily') {
      this.add
        .text(GAME_W / 2, y + 105, t('ui.quitDaily'), textStyle(30, p.bad, { align: 'center', wordWrap: { width: 640 } }))
        .setOrigin(0.5);
    }
    this.cameras.main.fadeIn(150);
  }

  private resume(): void {
    this.scene.resume('Game');
    this.scene.stop();
  }

  private quit(): void {
    this.scene.stop('Game');
    this.scene.start('Menu');
  }
}
