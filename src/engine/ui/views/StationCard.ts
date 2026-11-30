// A pour ("hold") or tap station: a card with the station art and its name.

import Phaser from 'phaser';
import '../phaserExtras';
import type { StationDef, ThemePalette } from '../../core/types';
import { artSize } from '../art';
import { panelTexture, textStyle } from '../draw';
import { t } from '../text';

export class StationCard extends Phaser.GameObjects.Container {
  private readonly art: Phaser.GameObjects.Image;
  private readonly baseArtX: number;
  private active_ = false;
  private time = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    readonly station: StationDef,
    palette: ThemePalette,
    onDown: (card: StationCard) => void,
  ) {
    super(scene, x, y);
    const bg = scene.add.image(0, 0, panelTexture(scene.textures, w, h, 28, palette.panel, palette.text)).setDisplaySize(w, h + 8);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerdown', () => onDown(this));
    const size = artSize(scene.textures, station.art);
    const maxW = w - 40;
    const maxH = h - 78;
    const s = Math.min(maxW / size.w, maxH / size.h);
    this.art = scene.add.image(0, -24, station.art).setDisplaySize(size.w * s, size.h * s);
    this.baseArtX = 0;
    const label = scene.add.text(0, h / 2 - 34, t(station.nameKey), textStyle(36, palette.text, { fontStyle: 'bold' })).setOrigin(0.5);
    this.add([bg, this.art, label]);
    scene.add.existing(this);
  }

  setPouring(on: boolean): void {
    if (on === this.active_) return;
    this.active_ = on;
    this.scene.tweens.add({ targets: this, scale: on ? 0.95 : 1, duration: 90, ease: 'Quad.easeOut' });
    if (!on) this.art.x = this.baseArtX;
  }

  /** Little bounce for tap stations. */
  punch(): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(0.92);
    this.scene.tweens.add({ targets: this, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: this.art, angle: { from: -14, to: 0 }, duration: 260, ease: 'Sine.easeOut' });
  }

  tick(dtMs: number): void {
    if (!this.active_) return;
    this.time += dtMs;
    this.art.x = this.baseArtX + Math.sin(this.time / 28) * 2.5;
  }
}
