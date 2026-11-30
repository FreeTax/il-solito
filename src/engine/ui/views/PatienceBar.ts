// The patience bar under the order bubble: green → yellow → red, pulsing when almost empty.

import Phaser from 'phaser';
import '../phaserExtras';
import type { ThemePalette } from '../../core/types';
import { mix } from '../draw';

export class PatienceBar extends Phaser.GameObjects.Container {
  private readonly g: Phaser.GameObjects.Graphics;
  private value = 1;
  private time = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly barW: number,
    private readonly palette: ThemePalette,
    private readonly barH = 30,
  ) {
    super(scene, x, y);
    this.g = scene.add.graphics();
    this.add(this.g);
    scene.add.existing(this);
    this.draw();
  }

  set(value: number, dtMs = 0): void {
    this.value = Math.max(0, Math.min(1, value));
    this.time += dtMs;
    this.draw();
  }

  private draw(): void {
    const p = this.palette;
    const h = this.barH;
    const g = this.g;
    g.clear();
    const o = h >= 24 ? 5 : 4;
    g.fillStyle(p.text, 1).fillRoundedRect(-this.barW / 2 - o, -h / 2 - o, this.barW + o * 2, h + o * 2, (h + o * 2) / 2);
    g.fillStyle(p.panelDark, 1).fillRoundedRect(-this.barW / 2, -h / 2, this.barW, h, h / 2);
    const v = this.value;
    if (v <= 0) return;
    const color = v > 0.5 ? mix(0xf2c14e, p.good, (v - 0.5) * 2) : mix(p.bad, 0xf2c14e, v * 2);
    const pulse = v < 0.25 ? 0.75 + 0.25 * Math.sin(this.time / 90) : 1;
    g.fillStyle(color, pulse).fillRoundedRect(-this.barW / 2, -h / 2, Math.max(h, this.barW * v), h, h / 2);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(-this.barW / 2 + 10, -h / 2 + h / 6, Math.max(0, this.barW * v - 20), h / 4, h / 8);
  }
}
