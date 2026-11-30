// Top strip: customer counter on the left, total tips on the right.

import Phaser from 'phaser';
import '../phaserExtras';
import type { ThemePalette } from '../../core/types';
import { textStyle } from '../draw';
import { formatMoney, t } from '../text';

export class Hud extends Phaser.GameObjects.Container {
  private readonly customers: Phaser.GameObjects.Text;
  private readonly tips: Phaser.GameObjects.Text;
  private readonly coin: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, width: number, height: number, palette: ThemePalette) {
    super(scene, 0, 0);
    const style = textStyle(40, palette.textLight, { fontStyle: 'bold' });
    this.customers = scene.add.text(36, height / 2 - 3, '', style).setOrigin(0, 0.5);
    this.tips = scene.add.text(width - 36, height / 2 - 3, '', style).setOrigin(1, 0.5);
    this.coin = scene.add.graphics();
    this.add([this.customers, this.tips, this.coin]);
    this.setDepth(30);
    scene.add.existing(this);
    this.palette = palette;
  }

  private palette: ThemePalette;

  setCustomer(n: number, total: number): void {
    this.customers.setText(t('ui.customer', { n, total }));
  }

  setTips(cents: number, bump = false): void {
    this.tips.setText(`${t('ui.tips')} ${formatMoney(cents)}`);
    const x = this.tips.x - this.tips.width - 34;
    const y = this.tips.y;
    this.coin.clear();
    this.coin.fillStyle(this.palette.text, 1).fillCircle(x, y, 22);
    this.coin.fillStyle(0xf2c14e, 1).fillCircle(x, y, 17);
    this.coin.fillStyle(0xffe08a, 1).fillCircle(x - 4, y - 4, 6);
    if (bump) this.scene.tweens.add({ targets: this.tips, scale: { from: 1.25, to: 1 }, duration: 300, ease: 'Back.easeOut' });
  }

  /** Where tip coins fly to. */
  get tipsAnchor(): { x: number; y: number } {
    return { x: this.tips.x - this.tips.width / 2, y: this.tips.y };
  }
}
