// The container shelf ("select" station): tap a container to put it on the work spot.

import Phaser from 'phaser';
import '../phaserExtras';
import type { ContainerDef, Id, ThemePalette } from '../../core/types';
import { artSize } from '../art';
import { panelTexture, textStyle } from '../draw';
import { t } from '../text';

interface Slot {
  id: Id;
  box: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Image;
}

export class ShelfView extends Phaser.GameObjects.Container {
  private readonly slots: Slot[] = [];
  private readonly selectedBg: string;
  private readonly normalBg: string;

  constructor(
    scene: Phaser.Scene,
    y: number,
    width: number,
    h: number,
    containers: ContainerDef[],
    palette: ThemePalette,
    onSelect: (id: Id) => void,
  ) {
    super(scene, 0, y);
    const gap = 24;
    const w = Math.min(320, (width - gap * (containers.length + 1)) / containers.length);
    this.normalBg = panelTexture(scene.textures, Math.round(w), h, 26, palette.panel, palette.text);
    this.selectedBg = panelTexture(scene.textures, Math.round(w), h, 26, palette.panelDark, palette.accent);
    const total = containers.length * w + (containers.length - 1) * gap;
    containers.forEach((c, i) => {
      const x = (width - total) / 2 + w / 2 + i * (w + gap);
      const box = scene.add.container(x, 0);
      const bg = scene.add.image(0, 0, this.normalBg).setDisplaySize(w, h + 8).setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => onSelect(c.id));
      const size = artSize(scene.textures, c.art);
      const maxH = h - 80;
      const s = Math.min((w - 50) / size.w, maxH / size.h) * (c.displayHeight / 400) ** 0.5;
      const art = scene.add.image(0, h / 2 - 66, c.art).setOrigin(0.5, 1).setDisplaySize(size.w * s, size.h * s);
      const label = scene.add.text(0, h / 2 - 36, t(c.nameKey), textStyle(32, palette.text, { fontStyle: 'bold' })).setOrigin(0.5);
      box.add([bg, art, label]);
      this.add(box);
      this.slots.push({ id: c.id, box, bg });
    });
    scene.add.existing(this);
  }

  setSelected(id: Id | null): void {
    for (const s of this.slots) s.bg.setTexture(s.id === id ? this.selectedBg : this.normalBg);
  }

  pop(id: Id): void {
    const s = this.slots.find((x) => x.id === id);
    if (!s) return;
    this.scene.tweens.add({ targets: s.box, scale: { from: 0.9, to: 1 }, duration: 220, ease: 'Back.easeOut' });
  }

  shake(id: Id): void {
    const s = this.slots.find((x) => x.id === id);
    if (!s) return;
    this.scene.tweens.add({ targets: s.box, x: s.box.x + 12, duration: 50, yoyo: true, repeat: 3 });
  }
}
