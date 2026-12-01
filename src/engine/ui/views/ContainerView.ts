// The container on the work spot: its art, the liquid layers, the target band and the spill.
// Origin of the view = bottom centre of the container art.

import Phaser from 'phaser';
import '../phaserExtras';
import type { ProcessGauge, TargetBand } from '../../core/targets';
import type { ContainerDef, IngredientDef, PreparedDrink, ThemePalette } from '../../core/types';
import { artSize } from '../art';
import { hash01, mix } from '../draw';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class ContainerView extends Phaser.GameObjects.Container {
  private readonly puddle: Phaser.GameObjects.Graphics;
  private readonly image: Phaser.GameObjects.Image;
  private readonly fill: Phaser.GameObjects.Graphics;
  private readonly gauge: Phaser.GameObjects.Graphics;
  readonly def: ContainerDef;
  private readonly W: number;
  private readonly H: number;
  private readonly ix: number;
  private readonly iy: number;
  private readonly iw: number;
  private readonly ih: number;
  private readonly bs: number;
  private spilled = 0;
  private spillColor = 0x000000;
  private time = 0;
  /** Solid pieces (layer 'item') sitting in the container, rebuilt when they change. */
  private items: Phaser.GameObjects.Image[] = [];
  private itemsKey = '';

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    def: ContainerDef,
    private readonly ingredients: Map<string, IngredientDef>,
    private readonly palette: ThemePalette,
    /** Shrinks the container when the work spot is short (many rows of stations). */
    scale = 1,
  ) {
    super(scene, x, y);
    this.def = def;
    const size = artSize(scene.textures, def.art);
    this.H = def.displayHeight * scale;
    this.W = (size.w / size.h) * this.H;
    const fa = def.fillArea;
    this.ix = -this.W / 2 + fa.x * this.W;
    this.iy = -this.H + fa.y * this.H;
    this.iw = fa.w * this.W;
    this.ih = fa.h * this.H;
    this.bs = fa.bottomScale ?? 1;

    this.puddle = scene.add.graphics();
    this.image = scene.add.image(0, 0, def.art).setOrigin(0.5, 1).setDisplaySize(this.W, this.H);
    this.fill = scene.add.graphics();
    this.gauge = scene.add.graphics();
    this.add([this.puddle, this.image, this.fill, this.gauge]);
    scene.add.existing(this);
  }

  get artWidth(): number {
    return this.W;
  }

  /** World position of the liquid surface centre for a given level (where the stream lands). */
  surfacePoint(level: number): { x: number; y: number } {
    return { x: this.x + this.ix + this.iw / 2, y: this.y + this.levelY(Math.min(level, this.def.capacity)) };
  }

  /** World y of the container rim. */
  get rimY(): number {
    return this.y + this.iy;
  }

  private levelY(level: number): number {
    return this.iy + this.ih * (1 - level / this.def.capacity);
  }

  private widthAt(y: number): number {
    const t = clamp((y - this.iy) / this.ih, 0, 1);
    return this.iw * (1 - (1 - this.bs) * t);
  }

  private band(g: Phaser.GameObjects.Graphics, levelLow: number, levelHigh: number, color: number, alpha: number): void {
    const cap = this.def.capacity;
    const lo = clamp(levelLow, 0, cap);
    const hi = clamp(levelHigh, 0, cap);
    if (hi <= lo) return;
    const yb = this.levelY(lo);
    const yt = this.levelY(hi);
    const cx = this.ix + this.iw / 2;
    const wt = this.widthAt(yt) / 2;
    const wb = this.widthAt(yb) / 2;
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(cx - wt, yt);
    g.lineTo(cx + wt, yt);
    g.lineTo(cx + wb, yb);
    g.lineTo(cx - wb, yb);
    g.closePath();
    g.fillPath();
  }

  /** Redraws liquid and target band. Call when the drink changes or while animating. */
  redraw(drink: PreparedDrink, target: TargetBand | null, pouring: boolean, dtMs = 0): void {
    this.time += dtMs;
    const g = this.fill;
    g.clear();
    const cx = this.ix + this.iw / 2;

    // Liquid layers from the bottom up.
    let prevLevel = 0;
    let prevIngredient: string | null = null;
    let topLevel = 0;
    let topColor = 0;
    // Dustings (e.g. cocoa) stay at the level where they fell: on the bottom, or on top.
    const dust: { units: number; color: number; level: number; seed: number }[] = [];
    const pieces: { art: string; size: number }[] = [];
    // A process (shaking) leaves a foam cap of its colour on top of the drink.
    let processAmount = 0;
    let processColor = 0;
    for (const seg of drink.segments) {
      const ing = this.ingredients.get(seg.ingredient);
      if (!ing) continue;
      if (ing.layer === 'item') {
        for (let k = 0; k < Math.round(seg.amount); k++) pieces.push({ art: ing.icon, size: ing.itemSize ?? 0.9 });
        continue;
      }
      if (ing.layer === 'process') {
        processAmount += seg.amount;
        processColor = ing.color;
        continue;
      }
      if (ing.unit === 'unit' && (ing.volumePerUnit ?? 0) === 0) {
        dust.push({ units: seg.amount, color: ing.color, level: Math.min(seg.levelAfter, this.def.capacity), seed: dust.length * 97 });
        continue;
      }
      const level = Math.min(seg.levelAfter, this.def.capacity);
      if (level > prevLevel) {
        this.band(g, prevLevel, level, ing.color, 1);
        // A soft blend where a light layer sits on a dark one (milk on espresso).
        if (prevIngredient && prevIngredient !== ing.id) {
          const below = this.ingredients.get(prevIngredient)?.color ?? ing.color;
          this.band(g, Math.max(0, prevLevel - 3), Math.min(level, prevLevel + 6), mix(below, ing.color, 0.5), 1);
        }
        topLevel = level;
        topColor = ing.color;
        prevLevel = level;
        prevIngredient = ing.id;
      }
    }

    if (topLevel > 0) {
      // Surface: crema on dark liquids, foam on light ones, with a little wobble while pouring.
      const ys = this.levelY(topLevel);
      const w = this.widthAt(ys);
      const wobble = pouring ? Math.sin(this.time / 60) * 2.5 : 0;
      const surface = mix(topColor, 0xffffff, topColor < 0x808080 ? 0.35 : 0.6);
      g.fillStyle(surface, 1);
      g.fillEllipse(cx, ys + wobble, w, Math.max(8, w * 0.12));
      if (processAmount > 0) {
        const cap = this.def.capacity;
        const foam = Math.min(cap * 0.16, topLevel * 0.5, processAmount * cap * 0.08);
        this.band(g, topLevel - foam, topLevel, processColor, 1);
        const yf = this.levelY(topLevel);
        const wf = this.widthAt(yf);
        g.fillStyle(mix(processColor, 0xffffff, 0.35), 1).fillEllipse(cx, yf, wf, Math.max(8, wf * 0.12));
        g.fillStyle(mix(processColor, 0xffffff, 0.6), 0.9);
        for (let k = 0; k < 9; k++) g.fillCircle(cx + (hash01(k * 5 + 1) - 0.5) * wf * 0.8, yf + (hash01(k * 5 + 2) - 0.3) * 8, 2 + hash01(k * 5 + 3) * 3);
      }
    }

    this.drawPieces(pieces);

    for (const d of dust) {
      const ys = this.levelY(d.level) - (d.level === 0 ? 6 : 0);
      const w = this.widthAt(ys) * 0.8;
      g.fillStyle(d.color, 0.9);
      const dots = Math.min(90, Math.round(d.units * 18));
      for (let k = d.seed; k < d.seed + dots; k++) {
        const a = hash01(k * 3 + 1) * Math.PI * 2;
        const r = Math.sqrt(hash01(k * 3 + 2));
        g.fillCircle(cx + Math.cos(a) * r * (w / 2), ys + Math.sin(a) * r * Math.max(4, w * 0.05), 2.5 + hash01(k * 3 + 3) * 2.5);
      }
    }

    // Target band on top of the liquid, plus a gauge on the left of the container.
    const gg = this.gauge;
    gg.clear();
    if (target) {
      this.band(g, target.min, target.max, 0xffffff, 0.22);
      this.band(g, target.perfectMin, target.perfectMax, this.palette.good, 0.42);
      const lineAt = (lv: number) => {
        const y = this.levelY(Math.min(lv, this.def.capacity));
        const hw = this.widthAt(y) / 2;
        g.lineStyle(3, 0xffffff, 0.9);
        for (let x = cx - hw; x < cx + hw - 6; x += 18) g.lineBetween(x, y, Math.min(x + 10, cx + hw), y);
      };
      lineAt(target.perfectMin);
      lineAt(target.perfectMax);

      const gx = -this.W / 2 - 30;
      const yTop = this.levelY(this.def.capacity);
      const yBottom = this.levelY(0);
      gg.fillStyle(this.palette.text, 0.25).fillRoundedRect(gx - 9, yTop, 18, yBottom - yTop, 9);
      const clampY = (lv: number) => this.levelY(clamp(lv, 0, this.def.capacity));
      gg.fillStyle(this.palette.panelDark, 1).fillRect(gx - 9, clampY(target.max), 18, clampY(target.min) - clampY(target.max));
      const inPerfect = drink.level >= target.perfectMin && drink.level <= target.perfectMax;
      gg.fillStyle(inPerfect ? this.palette.good : mix(this.palette.good, 0xffffff, 0.3), 1).fillRect(
        gx - 9,
        clampY(target.perfectMax),
        18,
        clampY(target.perfectMin) - clampY(target.perfectMax),
      );
      // Current level marker.
      const ly = clampY(drink.level);
      gg.fillStyle(this.palette.text, 1).fillTriangle(gx + 14, ly, gx + 34, ly - 11, gx + 34, ly + 11);
    }

    this.drawSpill(drink);
  }

  /** A horizontal timer gauge above the rim for a 'process' step (e.g. shaking): fills up while held. */
  drawProcess(p: ProcessGauge | null, active: boolean): void {
    const gg = this.gauge;
    if (!p) return;
    const w = Math.max(220, this.W * 0.9);
    const h = 26;
    const x0 = -w / 2;
    const y = this.iy - 70;
    const at = (v: number) => x0 + (Math.min(v, p.max) / p.max) * w;
    gg.fillStyle(this.palette.text, 0.3).fillRoundedRect(x0 - 6, y - 6, w + 12, h + 12, 12);
    gg.fillStyle(this.palette.panelDark, 1).fillRect(at(p.min), y, at(p.acceptMax) - at(p.min), h);
    const inPerfect = p.value >= p.perfectMin && p.value <= p.perfectMax;
    gg.fillStyle(inPerfect ? this.palette.good : mix(this.palette.good, 0xffffff, 0.3), 1).fillRect(at(p.perfectMin), y, at(p.perfectMax) - at(p.perfectMin), h);
    // Filled part, then the marker.
    gg.fillStyle(this.palette.accent, active ? 0.85 : 0.6).fillRect(x0, y + h * 0.3, at(p.value) - x0, h * 0.4);
    const mx = at(p.value);
    gg.fillStyle(this.palette.text, 1).fillTriangle(mx, y + h + 4, mx - 12, y + h + 22, mx + 12, y + h + 22);
  }

  /** Pieces stacked from the bottom of the fill area, a little offset so two of them both show. */
  private drawPieces(pieces: { art: string; size: number }[]): void {
    const key = pieces.map((p) => p.art).join('|');
    if (key === this.itemsKey) return;
    const added = pieces.length > this.items.length;
    this.itemsKey = key;
    for (const img of this.items) img.destroy();
    // Small pieces (ice cubes) fill rows from the bottom up, as many as the container is wide there.
    const spots: { x: number; y: number }[] = [];
    const cx = this.ix + this.iw / 2;
    if (pieces.length && pieces[0].size < 0.5) {
      const w0 = this.iw * pieces[0].size;
      let y = this.iy + this.ih;
      while (spots.length < pieces.length && y > this.iy) {
        const n = Math.max(1, Math.min(pieces.length - spots.length, Math.floor((this.widthAt(y - w0 / 2) * 0.95) / w0)));
        for (let k = 0; k < n; k++) spots.push({ x: cx + (k - (n - 1) / 2) * w0 * 1.02, y });
        y -= w0 * 0.8;
      }
    }
    this.items = pieces.map(({ art, size: frac }, i) => {
      const size = artSize(this.scene.textures, art);
      const w = Math.min(this.iw * frac, (this.ih * 1.1 * size.w) / size.h);
      const h = (w * size.h) / size.w;
      // Big pieces (a pastry) stack with a small offset.
      const spot = spots[i];
      const x = spot ? spot.x : cx + (i % 2 === 0 ? -1 : 1) * Math.min(i, 1) * this.iw * 0.12;
      const y = spot ? spot.y : this.iy + this.ih - i * h * 0.35;
      const img = this.scene.add.image(x, y, art).setOrigin(0.5, 1).setDisplaySize(w, h);
      this.addAt(img, this.getIndex(this.fill));
      return img;
    });
    const last = this.items[this.items.length - 1];
    if (added && last) {
      const y = last.y;
      last.y = y - 60;
      this.scene.tweens.add({ targets: last, y, duration: 220, ease: 'Bounce.easeOut' });
    }
  }

  /** Adds spilled liquid (ml) for the overflow effect. */
  addSpill(ml: number, color: number): void {
    this.spilled += ml;
    this.spillColor = color;
  }

  private drawSpill(drink: PreparedDrink): void {
    const p = this.puddle;
    p.clear();
    if (!drink.overflowed || this.spilled <= 0) return;
    const color = this.spillColor;
    const amount = Math.min(1, this.spilled / 60);
    // Puddle on the counter.
    const pw = this.W * (0.7 + amount * 1.1);
    p.fillStyle(mix(color, 0x000000, 0.1), 0.95);
    p.fillEllipse(0, -4, pw, 26 + amount * 22);
    p.fillStyle(mix(color, 0xffffff, 0.35), 0.6);
    p.fillEllipse(-pw * 0.18, -8, pw * 0.3, 8);
    // Streams running down the outside walls (drawn over the art).
    const f = this.fill;
    const rimY = this.iy - 4;
    const left = -this.W / 2 + this.def.fillArea.x * this.W - 8;
    const right = left + this.iw + 16;
    const drop = (this.H + rimY) * Math.min(1, 0.35 + amount);
    f.fillStyle(color, 1);
    f.fillRoundedRect(left - 6, rimY, 14, drop, 7);
    f.fillRoundedRect(right - 8, rimY, 14, drop * 0.8, 7);
    f.fillRoundedRect(this.ix + this.iw * 0.3, rimY - 6, this.iw * 0.4, 14, 7);
  }

  reset(): void {
    this.spilled = 0;
    this.puddle.clear();
    this.fill.clear();
    this.gauge.clear();
  }
}
