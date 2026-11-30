// Rectangular button with a label (receipt and other screens).

import Phaser from 'phaser';
import '../phaserExtras';
import { gameEvents } from '../../core/events';
import type { ThemePalette } from '../../core/types';
import { panelTexture, textStyle } from '../draw';

export class TextButton extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    palette: ThemePalette,
    onClick: () => void,
    primary = false,
  ) {
    super(scene, x, y);
    const fill = primary ? palette.accent : palette.panel;
    const bg = scene.add.image(0, 0, panelTexture(scene.textures, w, h, h / 2, fill, palette.text)).setDisplaySize(w, h + 8);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerdown', () => {
      this.scene.tweens.add({ targets: this, scale: { from: 0.94, to: 1 }, duration: 180, ease: 'Back.easeOut' });
      gameEvents.emit('ui:click', {});
      onClick();
    });
    const text = scene.add
      .text(0, -2, label, textStyle(42, primary ? palette.textLight : palette.text, { fontStyle: 'bold' }))
      .setOrigin(0.5);
    this.add([bg, text]);
    scene.add.existing(this);
  }
}
