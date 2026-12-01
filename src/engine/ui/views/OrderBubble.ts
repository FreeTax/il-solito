// Speech bubble with a customer's order: for each item the drink name (never translated) and
// icons for the container and each step (optional steps faded), plus the patience bar.
// Origin = the tip of the tail, which points down at the customer's head. Tapping the bubble
// calls onTap (the scene shows the translated descriptions and focuses this customer).

import Phaser from 'phaser';
import '../phaserExtras';
import type { Outcome, RecipeDef, ThemeDefinition } from '../../core/types';
import { artSize } from '../art';
import { canvasTexture, hex, textStyle } from '../draw';
import { t } from '../text';
import { PatienceBar } from './PatienceBar';

/** Icons row under each drink name. */
const ICONS_H = 66;
const ROW_GAP = 8;
const PAD_TOP = 16;
const BAR_AREA = 46;
const TAIL = 30;

export class OrderBubble extends Phaser.GameObjects.Container {
  private readonly content: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Image | null = null;
  private rows: Phaser.GameObjects.Container[] = [];
  private bubbleH = 0;
  private focused = false;
  readonly patience: PatienceBar;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly theme: ThemeDefinition,
    private readonly bubbleW: number,
    private readonly onTap: () => void,
  ) {
    super(scene, x, y);
    this.content = scene.add.container(0, 0);
    this.patience = new PatienceBar(scene, 0, 0, bubbleW - 56, theme.palette, 20);
    this.add([this.content, this.patience]);
    this.setVisible(false);
    scene.add.existing(this);
  }

  private texture(h: number, focused: boolean): string {
    const p = this.theme.palette;
    const w = this.bubbleW;
    return canvasTexture(this.scene.textures, `bubble_${w}x${h}_${focused ? 1 : 0}`, w + 12, h + TAIL + 12, (ctx) => {
      const body = () => {
        ctx.beginPath();
        ctx.roundRect(6, 6, w, h, 34);
        ctx.moveTo(w / 2 - 26 + 6, h + 4);
        ctx.lineTo(w / 2 + 6, h + TAIL + 4);
        ctx.lineTo(w / 2 + 26 + 6, h + 4);
      };
      ctx.save();
      ctx.translate(4, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      body();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = hex(p.paper);
      ctx.strokeStyle = hex(focused ? p.accent : p.text);
      ctx.lineWidth = focused ? 9 : 6;
      ctx.lineJoin = 'round';
      body();
      ctx.fill();
      ctx.stroke();
      // Hide the outline where the tail joins the body.
      ctx.fillRect(w / 2 - 22 + 6, h, 44, 10);
    });
  }

  /**
   * Shows an order. Regulars: `name` on top; `hidden` = their «il solito!» visit, the bubble says
   * only that (tapping it is a paid peek, the scene then calls setOrder again without `hidden`).
   */
  setOrder(recipes: RecipeDef[], opts: { name?: string; hidden?: boolean } = {}): void {
    const scene = this.scene;
    const p = this.theme.palette;
    this.content.removeAll(true);
    this.rows = [];
    this.focused = false;
    this.bg?.destroy();
    this.bg = null;

    // Rows first (long names wrap on two lines), then the bubble sized around them.
    const maxW = this.bubbleW - 36;
    let y = 0;
    let header: Phaser.GameObjects.Text | null = null;
    if (opts.name) {
      header = scene.add.text(0, 0, opts.name, textStyle(28, p.accent, { fontStyle: 'bold italic' })).setOrigin(0.5, 0);
      if (header.width > maxW) header.setScale(maxW / header.width);
      y += header.displayHeight + 4;
    }
    if (opts.hidden) {
      const row = scene.add.container(0, y);
      const usual = scene.add.text(0, 0, t('bubble.usual'), textStyle(46, p.text, { fontStyle: '900', align: 'center', wordWrap: { width: maxW } })).setOrigin(0.5, 0).setLineSpacing(-8);
      if (usual.width > maxW) usual.setScale(maxW / usual.width);
      const hint = scene.add.text(0, usual.displayHeight + 6, t('bubble.peek'), textStyle(24, p.text)).setOrigin(0.5, 0).setAlpha(0.65);
      if (hint.width > maxW) hint.setScale(maxW / hint.width);
      row.add([usual, hint]);
      this.rows.push(row);
      y += usual.displayHeight + 6 + hint.displayHeight + ROW_GAP + 6;
    }
    for (const recipe of opts.hidden ? [] : recipes) {
      const row = scene.add.container(0, y);
      const name = scene.add
        .text(0, 0, recipe.name, textStyle(40, p.text, { fontStyle: '900', align: 'center', wordWrap: { width: maxW } }))
        .setOrigin(0.5, 0)
        .setLineSpacing(-8);
      if (name.width > maxW) name.setScale(maxW / name.width);
      row.add(name);
      const iconsBottom = name.displayHeight + ICONS_H - 4;
      this.addIcons(row, recipe, iconsBottom);
      this.rows.push(row);
      y += iconsBottom + ROW_GAP;
    }
    this.bubbleH = PAD_TOP + y - ROW_GAP + BAR_AREA;
    const top = -TAIL - this.bubbleH;
    this.bg = scene.add.image(0, top - 6, this.texture(this.bubbleH, false)).setOrigin(0.5, 0);
    this.bg.setDisplaySize(this.bubbleW + 12, this.bubbleH + TAIL + 12);
    this.bg.setInteractive({ useHandCursor: true });
    this.bg.on('pointerdown', () => this.onTap());
    this.content.add(this.bg);
    if (header) {
      header.y = top + PAD_TOP - 4;
      this.content.add(header);
    }
    for (const row of this.rows) {
      row.y += top + PAD_TOP;
      this.content.add(row);
    }
    this.patience.setPosition(0, -TAIL - BAR_AREA / 2 - 4);
    this.patience.set(1);
  }

  private addIcons(row: Phaser.GameObjects.Container, recipe: RecipeDef, bottomY: number): void {
    const scene = this.scene;
    const icons: { key: string; h: number; alpha: number }[] = [];
    const container = this.theme.containers.find((c) => c.id === recipe.container);
    if (container) icons.push({ key: container.art, h: 56, alpha: 1 });
    for (const step of recipe.steps) {
      const ing = this.theme.ingredients.find((i) => i.id === step.ingredient);
      if (ing) icons.push({ key: ing.icon, h: 42, alpha: step.optional ? 0.4 : 1 });
    }
    const sizes = icons.map((i) => {
      const s = artSize(scene.textures, i.key);
      return { ...i, w: (s.w / s.h) * i.h };
    });
    const gap = 10;
    const plus = 18;
    let totalW = sizes.reduce((a, s) => a + s.w, 0) + gap * (sizes.length - 1) + plus;
    const scale = Math.min(1, (this.bubbleW - 40) / totalW);
    totalW *= scale;
    let x = -totalW / 2;
    sizes.forEach((s, i) => {
      const w = s.w * scale;
      const img = scene.add.image(x + w / 2, bottomY, s.key).setOrigin(0.5, 1).setDisplaySize(w, s.h * scale).setAlpha(s.alpha);
      row.add(img);
      x += w + gap * scale;
      if (i === 0) {
        const arrow = scene.add.text(x + (plus * scale) / 2 - (gap * scale) / 2, bottomY - 24, '›', textStyle(40, this.theme.palette.text, { fontStyle: '900' })).setOrigin(0.5);
        row.add(arrow);
        x += plus * scale;
      }
    });
  }

  /** Marks an item as served: faded, with a tick (or a cross for a wrong one). */
  markServed(item: number, outcome: Outcome): void {
    const row = this.rows[Math.min(item, this.rows.length - 1)];
    if (!row) return;
    const p = this.theme.palette;
    row.setAlpha(0.35);
    const g = this.scene.add.graphics();
    const cx = this.bubbleW / 2 - 40;
    const cy = row.y + 34;
    g.fillStyle(outcome === 'wrong' ? p.bad : p.good, 1).fillCircle(cx, cy, 24);
    g.lineStyle(7, 0xffffff, 1);
    if (outcome === 'wrong') {
      g.lineBetween(cx - 9, cy - 9, cx + 9, cy + 9).lineBetween(cx + 9, cy - 9, cx - 9, cy + 9);
    } else {
      g.beginPath();
      g.moveTo(cx - 11, cy + 1);
      g.lineTo(cx - 3, cy + 9);
      g.lineTo(cx + 12, cy - 9);
      g.strokePath();
    }
    this.content.add(g);
    this.scene.tweens.add({ targets: g, scale: { from: 0.3, to: 1 }, duration: 220, ease: 'Back.easeOut' });
  }

  setFocused(on: boolean): void {
    if (on === this.focused || !this.bg) return;
    this.focused = on;
    this.bg.setTexture(this.texture(this.bubbleH, on));
  }

  show(): void {
    this.scene.tweens.killTweensOf(this);
    this.setVisible(true).setScale(0.2).setAlpha(1);
    this.scene.tweens.add({ targets: this, scale: 1, duration: 320, ease: 'Back.easeOut' });
  }

  hide(): void {
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({ targets: this, scale: 0.4, alpha: 0, duration: 180, ease: 'Quad.easeIn', onComplete: () => this.setVisible(false) });
  }
}
