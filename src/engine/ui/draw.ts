// Small drawing helpers shared by the views: rounded panels as textures, colours, text styles.

import type Phaser from 'phaser';
import { RASTER } from './art';

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function textStyle(size: number, color: number, extra: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return { fontFamily: FONT, fontSize: `${size}px`, color: hex(color), ...extra } as Phaser.Types.GameObjects.Text.TextStyle;
}

/** Mixes two colours (t = 0 → a, 1 → b). */
export function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return m(16) | m(8) | m(0);
}

/** Creates (once) a texture drawn with the 2D canvas API, at RASTER× for crisp edges. Size in game px. */
export function canvasTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): string {
  if (textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * RASTER);
  canvas.height = Math.ceil(h * RASTER);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RASTER, RASTER);
  draw(ctx, w, h);
  textures.addCanvas(key, canvas);
  return key;
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A rounded panel with an outline and a soft bottom shadow. */
export function panelTexture(
  textures: Phaser.Textures.TextureManager,
  w: number,
  h: number,
  r: number,
  fill: number,
  stroke: number,
  shadow = 0x000000,
): string {
  const key = `panel_${w}x${h}_${r}_${fill.toString(16)}_${stroke.toString(16)}_${shadow.toString(16)}`;
  return canvasTexture(textures, key, w, h + 8, (ctx) => {
    ctx.fillStyle = hex(shadow);
    ctx.globalAlpha = 0.22;
    roundRectPath(ctx, 3, 10, w - 6, h - 4, r);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = hex(fill);
    ctx.strokeStyle = hex(stroke);
    ctx.lineWidth = 5;
    roundRectPath(ctx, 3, 3, w - 6, h - 6, r);
    ctx.fill();
    ctx.stroke();
  });
}

/** A filled circle with an outline (round buttons). */
export function circleTexture(
  textures: Phaser.Textures.TextureManager,
  radius: number,
  fill: number,
  stroke: number,
): string {
  const key = `circle_${radius}_${fill.toString(16)}_${stroke.toString(16)}`;
  const size = radius * 2 + 12;
  return canvasTexture(textures, key, size, size, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2 + 6, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hex(fill);
    ctx.strokeStyle = hex(stroke);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius - 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

/** Deterministic pseudo-random 0..1 from an integer (for scattering decorations, not gameplay). */
export function hash01(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
