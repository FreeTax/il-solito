// Round action button (Serve, Trash) with a simple drawn icon and a label under it.

import Phaser from 'phaser';
import '../phaserExtras';
import type { ThemePalette } from '../../core/types';
import { circleTexture, textStyle } from '../draw';

export type ButtonIcon = 'serve' | 'trash';

export class RoundButton extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    radius: number,
    fill: number,
    icon: ButtonIcon,
    label: string,
    palette: ThemePalette,
    onClick: () => void,
  ) {
    super(scene, x, y);
    const key = circleTexture(scene.textures, radius, fill, palette.text);
    const size = radius * 2 + 12;
    this.bg = scene.add.image(0, 0, key).setDisplaySize(size, size).setInteractive({ useHandCursor: true });
    this.bg.on('pointerdown', () => {
      this.press();
      onClick();
    });
    const g = scene.add.graphics();
    drawIcon(g, icon, radius, palette);
    const text = scene.add.text(0, radius + 30, label, textStyle(34, palette.textLight, { fontStyle: 'bold' })).setOrigin(0.5);
    text.setShadow(0, 3, 'rgba(0,0,0,0.35)', 4);
    this.add([this.bg, g, text]);
    scene.add.existing(this);
  }

  press(): void {
    this.scene.tweens.add({ targets: this, scale: { from: 0.9, to: 1 }, duration: 200, ease: 'Back.easeOut' });
  }

  shake(): void {
    this.scene.tweens.add({ targets: this, angle: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.setAngle(0) });
  }
}

function drawIcon(g: Phaser.GameObjects.Graphics, icon: ButtonIcon, r: number, palette: ThemePalette): void {
  const s = r / 90;
  g.lineStyle(7 * s, palette.text, 1);
  if (icon === 'trash') {
    g.fillStyle(palette.textLight, 1);
    g.fillRoundedRect(-34 * s, -28 * s, 68 * s, 70 * s, 10 * s);
    g.strokeRoundedRect(-34 * s, -28 * s, 68 * s, 70 * s, 10 * s);
    g.fillRoundedRect(-44 * s, -44 * s, 88 * s, 14 * s, 6 * s);
    g.strokeRoundedRect(-44 * s, -44 * s, 88 * s, 14 * s, 6 * s);
    g.lineBetween(-14 * s, -14 * s, -14 * s, 28 * s);
    g.lineBetween(14 * s, -14 * s, 14 * s, 28 * s);
  } else {
    // A bell-dome "order up" icon.
    g.fillStyle(palette.textLight, 1);
    g.beginPath();
    g.arc(0, 18 * s, 44 * s, Math.PI, 0, false);
    g.closePath();
    g.fillPath();
    g.strokePath();
    g.fillRoundedRect(-56 * s, 16 * s, 112 * s, 14 * s, 6 * s);
    g.strokeRoundedRect(-56 * s, 16 * s, 112 * s, 14 * s, 6 * s);
    g.fillCircle(0, -32 * s, 8 * s);
    g.strokeCircle(0, -32 * s, 8 * s);
  }
}
