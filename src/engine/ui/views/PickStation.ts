// A "pick" station (e.g. a display case): the station art as backdrop and one button per thing
// to pick, each with its icon and name. A tap puts one piece in the container.

import Phaser from 'phaser';
import '../phaserExtras';
import type { Id, IngredientDef, StationDef, ThemePalette } from '../../core/types';
import { artSize } from '../art';
import { panelTexture, textStyle } from '../draw';
import { t } from '../text';

export class PickStation extends Phaser.GameObjects.Container {
  /** x of each option relative to the station centre (for tests and automated checks). */
  readonly optX: number[] = [];
  private readonly icons: Phaser.GameObjects.Image[] = [];

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    readonly station: StationDef,
    options: IngredientDef[],
    palette: ThemePalette,
    onPick: (ingredient: Id, station: PickStation) => void,
  ) {
    super(scene, x, y);
    const bg = scene.add.image(0, 0, panelTexture(scene.textures, w, h, 28, palette.panel, palette.text)).setDisplaySize(w, h + 8);
    this.add(bg);
    // Backdrop (the case), fitted in the card above the labels.
    const back = artSize(scene.textures, station.art);
    const bw = w - 28;
    const bh = h - 52;
    const s = Math.min(bw / back.w, bh / back.h);
    this.add(scene.add.image(0, -20, station.art).setDisplaySize(back.w * s, back.h * s));

    const slot = (w - 32) / options.length;
    options.forEach((ing, i) => {
      const ox = -w / 2 + 16 + slot * (i + 0.5);
      this.optX.push(ox);
      const size = artSize(scene.textures, ing.icon);
      const k = Math.min((slot - 18) / size.w, (h * 0.46) / size.h);
      const icon = scene.add.image(ox, -14, ing.icon).setDisplaySize(size.w * k, size.h * k);
      const label = scene.add.text(ox, h / 2 - 26, t(ing.nameKey), textStyle(26, palette.text, { fontStyle: 'bold' })).setOrigin(0.5);
      if (label.width > slot - 6) label.setScale((slot - 6) / label.width);
      const hit = scene.add
        .image(ox, 0, panelTexture(scene.textures, Math.round(slot), h, 20, palette.panel, palette.panel))
        .setDisplaySize(slot, h)
        .setAlpha(0.01)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => onPick(ing.id, this));
      this.add([icon, label, hit]);
      this.icons.push(icon);
    });
    scene.add.existing(this);
  }

  /** Little hop of the picked piece. */
  punch(ingredient: Id): void {
    const i = (this.station.interaction.kind === 'pick' ? this.station.interaction.options : []).indexOf(ingredient);
    const icon = this.icons[i];
    if (!icon) return;
    this.scene.tweens.killTweensOf(icon);
    icon.y = -14;
    this.scene.tweens.add({ targets: icon, y: -40, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
  }
}
