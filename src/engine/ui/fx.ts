// Lightweight effects: a tiny particle system drawn with one Graphics, and text pop-ups.

import Phaser from 'phaser';
import { textStyle } from './draw';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: number;
  life: number;
  max: number;
  gravity: number;
}

export class Particles {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly list: Particle[] = [];

  constructor(scene: Phaser.Scene, depth = 50) {
    this.g = scene.add.graphics().setDepth(depth);
  }

  /** Burst of drops: count, spread speed in px/s, colour, radius range. */
  burst(x: number, y: number, count: number, color: number, speed = 500, radius: [number, number] = [5, 11], gravity = 1800, upward = true): void {
    for (let i = 0; i < count; i++) {
      const a = upward ? -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9 : Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.list.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        r: radius[0] + Math.random() * (radius[1] - radius[0]),
        color, life: 0, max: 500 + Math.random() * 400, gravity,
      });
    }
  }

  /** Powder falling from above (tap stations). */
  sprinkle(x: number, yTop: number, yBottom: number, width: number, count: number, color: number): void {
    for (let i = 0; i < count; i++) {
      this.list.push({
        x: x + (Math.random() - 0.5) * width, y: yTop - Math.random() * 60,
        vx: (Math.random() - 0.5) * 40, vy: 300 + Math.random() * 200,
        r: 3 + Math.random() * 3, color, life: 0,
        max: ((yBottom - yTop) / 400) * 1000, gravity: 900,
      });
    }
  }

  /** A soft puff that rises and fades (steam above a hot drink). */
  steam(x: number, y: number): void {
    this.list.push({
      x, y, vx: (Math.random() - 0.5) * 30, vy: -90 - Math.random() * 60,
      r: 10 + Math.random() * 10, color: 0xffffff, life: 0, max: 900 + Math.random() * 400, gravity: -20,
    });
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    const g = this.g;
    g.clear();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dtMs;
      if (p.life >= p.max) {
        this.list.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.life / p.max;
      if (p.color === 0xffffff && p.gravity < 0) {
        // Steam: grows and fades.
        g.fillStyle(0xffffff, 0.35 * (1 - k));
        g.fillCircle(p.x + Math.sin(p.life / 160) * 6, p.y, p.r * (1 + k * 1.5));
      } else {
        g.fillStyle(p.color, 1 - k ** 3);
        g.fillCircle(p.x, p.y, p.r);
      }
    }
  }
}

/** A word that pops, floats up and fades (results, tips, SPLASH!). */
export function popText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color: number,
  opts: { rise?: number; hold?: number; stroke?: number; angle?: number } = {},
): Phaser.GameObjects.Text {
  const label = scene.add
    .text(x, y, text, textStyle(size, color, { fontStyle: '900', stroke: '#3b2a22', strokeThickness: opts.stroke ?? Math.round(size / 7) }))
    .setOrigin(0.5)
    .setDepth(60)
    .setAngle(opts.angle ?? 0)
    .setScale(0.3);
  scene.tweens.add({ targets: label, scale: 1, duration: 260, ease: 'Back.easeOut' });
  scene.tweens.add({
    targets: label,
    y: y - (opts.rise ?? 90),
    alpha: 0,
    delay: opts.hold ?? 650,
    duration: 500,
    ease: 'Quad.easeIn',
    onComplete: () => label.destroy(),
  });
  return label;
}
