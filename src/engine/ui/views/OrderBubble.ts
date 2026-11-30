// Speech bubble with the order: drink name (never translated), short translated description,
// and icons for the container and each step (optional steps faded).

import Phaser from 'phaser';
import '../phaserExtras';
import type { RecipeDef, ThemeDefinition } from '../../core/types';
import { artSize } from '../art';
import { canvasTexture, hex, textStyle } from '../draw';
import { t } from '../text';

export const BUBBLE_W = 520;
export const BUBBLE_H = 360;

export class OrderBubble extends Phaser.GameObjects.Container {
  private readonly content: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly theme: ThemeDefinition) {
    super(scene, x, y);
    const p = theme.palette;
    const key = canvasTexture(scene.textures, 'order_bubble', BUBBLE_W + 60, BUBBLE_H + 20, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.roundRect(66, 14, BUBBLE_W - 6, BUBBLE_H - 6, 40);
      ctx.fill();
      ctx.fillStyle = hex(p.paper);
      ctx.strokeStyle = hex(p.text);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(63, 4, BUBBLE_W - 6, BUBBLE_H - 6, 40);
      ctx.fill();
      ctx.stroke();
      // Tail pointing at the customer on the left.
      ctx.beginPath();
      ctx.moveTo(66, BUBBLE_H * 0.55);
      ctx.lineTo(6, BUBBLE_H * 0.78);
      ctx.lineTo(66, BUBBLE_H * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(62, BUBBLE_H * 0.55 + 4, 8, BUBBLE_H * 0.17 - 8);
    });
    const bg = scene.add.image(-30, 0, key).setDisplaySize(BUBBLE_W + 60, BUBBLE_H + 20);
    this.content = scene.add.container(0, 0);
    this.add([bg, this.content]);
    this.setVisible(false);
    scene.add.existing(this);
  }

  setOrder(recipe: RecipeDef): void {
    const scene = this.scene;
    const p = this.theme.palette;
    this.content.removeAll(true);
    const top = -BUBBLE_H / 2;
    const name = scene.add.text(0, top + 26, recipe.name, textStyle(68, p.text, { fontStyle: '900' })).setOrigin(0.5, 0);
    const desc = scene.add
      .text(0, top + 108, t(recipe.descKey), textStyle(28, p.text, { align: 'center', wordWrap: { width: BUBBLE_W - 70 } }))
      .setOrigin(0.5, 0)
      .setAlpha(0.75);
    this.content.add([name, desc]);

    // Icons row: container, then each step.
    const container = this.theme.containers.find((c) => c.id === recipe.container);
    const icons: { key: string; h: number; alpha: number }[] = [];
    if (container) icons.push({ key: container.art, h: 92, alpha: 1 });
    for (const step of recipe.steps) {
      const ing = this.theme.ingredients.find((i) => i.id === step.ingredient);
      if (ing) icons.push({ key: ing.icon, h: 66, alpha: step.optional ? 0.4 : 1 });
    }
    const sizes = icons.map((i) => {
      const s = artSize(scene.textures, i.key);
      return { ...i, w: (s.w / s.h) * i.h };
    });
    const gap = 18;
    const plus = 26;
    const totalW = sizes.reduce((a, s) => a + s.w, 0) + gap * (sizes.length - 1) + plus;
    let x = -totalW / 2;
    const rowY = BUBBLE_H / 2 - 40;
    sizes.forEach((s, i) => {
      const img = scene.add.image(x + s.w / 2, rowY, s.key).setOrigin(0.5, 1).setDisplaySize(s.w, s.h).setAlpha(s.alpha);
      this.content.add(img);
      x += s.w + gap;
      if (i === 0) {
        const arrow = scene.add.text(x + plus / 2 - gap / 2, rowY - 40, '›', textStyle(56, p.text, { fontStyle: '900' })).setOrigin(0.5);
        this.content.add(arrow);
        x += plus;
      }
    });
  }

  show(): void {
    this.setVisible(true).setScale(0.2).setAlpha(1);
    this.scene.tweens.add({ targets: this, scale: 1, duration: 320, ease: 'Back.easeOut' });
  }

  hide(): void {
    this.scene.tweens.add({ targets: this, scale: 0.4, alpha: 0, duration: 180, ease: 'Quad.easeIn', onComplete: () => this.setVisible(false) });
  }
}
