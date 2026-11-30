// Top strip: customer counter and the queue outside on the left, pause, total tips on the right.

import Phaser from 'phaser';
import '../phaserExtras';
import type { CustomerLook, ThemePalette } from '../../core/types';
import { circleTexture, textStyle } from '../draw';
import { formatMoney, t } from '../text';

/** Left edge of the queue, after the customer counter. */
const QUEUE_X = 320;

export class Hud extends Phaser.GameObjects.Container {
  private readonly customers: Phaser.GameObjects.Text;
  private readonly tips: Phaser.GameObjects.Text;
  private readonly coin: Phaser.GameObjects.Graphics;
  private readonly queueLabel: Phaser.GameObjects.Text;
  private readonly queueHeads: Phaser.GameObjects.Graphics;
  private readonly queueMore: Phaser.GameObjects.Text;
  private queueSize = 0;

  constructor(scene: Phaser.Scene, width: number, height: number, palette: ThemePalette, onPause?: () => void) {
    super(scene, 0, 0);
    const style = textStyle(38, palette.textLight, { fontStyle: 'bold' });
    this.customers = scene.add.text(30, height / 2 - 3, '', style).setOrigin(0, 0.5);
    this.tips = scene.add.text(width - 30, height / 2 - 3, '', style).setOrigin(1, 0.5);
    this.coin = scene.add.graphics();
    // People waiting outside: little heads under a small label, hidden while nobody waits.
    this.queueLabel = scene.add.text(QUEUE_X, 22, t('ui.queue'), textStyle(22, palette.textLight, { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.queueHeads = scene.add.graphics();
    this.queueMore = scene.add.text(0, height / 2 + 12, '', textStyle(28, palette.textLight, { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.add([this.customers, this.tips, this.coin, this.queueLabel, this.queueHeads, this.queueMore]);
    this.queueLabel.setVisible(false);
    if (onPause) {
      // Pause button in the middle of the strip.
      const r = 34;
      const btn = scene.add.image(width / 2, height / 2 - 3, circleTexture(scene.textures, r, palette.panel, palette.text));
      btn.setDisplaySize(r * 2 + 12, r * 2 + 12).setInteractive({ useHandCursor: true });
      btn.on('pointerdown', onPause);
      const bars = scene.add.graphics();
      bars.fillStyle(palette.text, 1).fillRoundedRect(width / 2 - 13, height / 2 - 19, 9, 32, 3).fillRoundedRect(width / 2 + 4, height / 2 - 19, 9, 32, 3);
      this.add([btn, bars]);
    }
    this.setDepth(30);
    scene.add.existing(this);
    this.palette = palette;
  }

  private palette: ThemePalette;

  setCustomer(n: number, total: number): void {
    this.customers.setText(t('ui.customer', { n, total }));
  }

  /** Shows who waits outside (up to 3 heads, then "+n"). */
  setQueue(looks: CustomerLook[]): void {
    const g = this.queueHeads;
    const y = 64;
    g.clear();
    const shown = looks.slice(0, 3);
    shown.forEach((look, i) => {
      const x = QUEUE_X + 22 + i * 46;
      g.fillStyle(this.palette.text, 1).fillCircle(x, y, 22);
      g.fillStyle(look.skin, 1).fillCircle(x, y, 18);
      g.fillStyle(look.hair, 1).slice(x, y - 1, 18, Math.PI * 1.05, Math.PI * 1.95, false).fillPath();
      g.fillStyle(this.palette.text, 1).fillCircle(x - 6, y + 4, 2.6).fillCircle(x + 6, y + 4, 2.6);
    });
    this.queueLabel.setVisible(looks.length > 0);
    this.queueMore.setText(looks.length > 3 ? `+${looks.length - 3}` : '').setX(QUEUE_X + 3 * 46 + 4);
    if (looks.length > this.queueSize) {
      this.scene.tweens.add({ targets: this.queueHeads, y: { from: -8, to: 0 }, duration: 260, ease: 'Bounce.easeOut' });
    }
    this.queueSize = looks.length;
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
