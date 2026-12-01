// Draws the end-of-shift "scontrino del bar" on an offscreen 2D canvas, 1080 px wide.
// Independent from Phaser, from ReceiptScene and from the screen size: it only needs the
// ShiftSummary from engine/core, the theme (title, palette, drink names) and a `t` function.

import { fnv1a32, mulberry32 } from '../../engine/core/rng';
import { milestoneReached, streakRules } from '../../engine/core/streak';
import { formatDateKey, recordAt, REGULARS_EMOJI, STREAK_EMOJI, summaryCustomers } from '../../engine/core/summary';
import type { Lang, OrderRecord, ShiftSummary, ThemeDefinition } from '../../engine/core/types';
import { canEncodePalettePng, encodePalettePng, quantize } from './pngPalette';
import { formatEuro, receiptLabeler, type TFunction } from './receiptTexts';

export type ReceiptCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface ReceiptImageOptions {
  theme: ThemeDefinition;
  lang: Lang;
  /** Translation function (UI + theme keys). Missing `receipt.*` keys fall back to built-in it/en texts. */
  t: TFunction;
  /** Default: Intl euro format for `lang`. */
  formatMoney?: (cents: number) => string;
  /** Default: a detached <canvas>, or an OffscreenCanvas where there is no DOM. */
  createCanvas?: (width: number, height: number) => ReceiptCanvas;
}

export const RECEIPT_WIDTH = 1080;

/** Fixed colours of the outcome squares: they match the share-text emoji on every theme. */
export const OUTCOME_COLORS: Record<OrderRecord['outcome'] | 'empty', string> = {
  perfect: '#6aaa64',
  acceptable: '#d9b23c',
  wrong: '#cf4b3f',
  timeout: '#3a3a3c',
  empty: '#e2d6c2',
};

const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace';
const SERIF = 'Georgia, "Times New Roman", serif';

// Layout (px). The paper is centred on a warm counter-top background.
const PAPER_W = 800;
/** Flat bands that fake the paper's edge shading (see the paper drawing). */
const SHADE_STEPS = 12;
const PAPER_X = (RECEIPT_WIDTH - PAPER_W) / 2;
const PAD = 56;
const TOOTH = 22;
const MARGIN_TOP = 110;
const MARGIN_BOTTOM = 130;
const ROW_H = 96;

const css = (n: number) => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

function makeCanvas(w: number, h: number, opts: ReceiptImageOptions): ReceiptCanvas {
  if (opts.createCanvas) return opts.createCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('No canvas available to draw the receipt');
}

const LINE_H = 46;

/** Paper height for a given number of order rows (deterministic, so the canvas is sized once). */
function paperHeight(rows: number, complete: boolean, extraLines: number): number {
  return (
    (complete ? 0 : 36) + // "shift not finished" line
    extraLines * LINE_H + // streak, milestone, ...
    TOOTH + // top edge
    330 + // header: shop name, sub line, mode, date
    70 + // column header
    rows * ROW_H +
    40 + // separator
    272 + // served, errors, best combo, total
    150 + // squares
    330 + // title stamp
    250 + // thanks, comeback, barcode, note
    TOOTH
  );
}

/** Draws the receipt and returns the canvas (not attached to the page). */
export function renderReceipt(summary: ShiftSummary, opts: ReceiptImageOptions): ReceiptCanvas {
  const { theme, lang } = opts;
  const label = receiptLabeler(opts.t, lang);
  const money = opts.formatMoney ?? ((c: number) => formatEuro(c, lang));
  const pal = theme.palette;
  const ink = css(pal.text);
  const accent = css(pal.accent);
  const rows = summary.orders;
  const streak = summary.mode === 'daily' && summary.streak ? summary.streak : 0;
  const milestone = streak ? milestoneReached(streak, streakRules(theme.streak)) : null;
  const totalsExtra = (streak ? 1 : 0) + (summary.regulars ? 1 : 0);
  const unlocked = summary.unlocked ?? [];
  const paperH = paperHeight(rows.length, summary.complete, totalsExtra + (milestone ? 1 : 0) + unlocked.length);
  const height = MARGIN_TOP + paperH + MARGIN_BOTTOM;
  const canvas = makeCanvas(RECEIPT_WIDTH, height, opts);
  const ctx = canvas.getContext('2d') as Ctx2D | null;
  if (!ctx) throw new Error('2D context not available');

  drawBackground(ctx, height, pal.background, pal.counterTop);

  // Paper with torn (zig-zag) edges and a soft shadow.
  const top = MARGIN_TOP;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  paperPath(ctx, top, paperH);
  ctx.fillStyle = css(pal.paper);
  ctx.fill();
  ctx.restore();
  ctx.save();
  paperPath(ctx, top, paperH);
  ctx.clip();
  // Edge shading in flat steps instead of a linear gradient: the browser dithers gradients, and
  // that per-pixel noise defeated PNG compression on the whole paper.
  const band = Math.round((PAPER_W * 0.15) / SHADE_STEPS);
  ctx.fillStyle = 'rgb(120,90,60)';
  for (let i = 0; i < SHADE_STEPS; i++) {
    ctx.globalAlpha = (0.07 * (SHADE_STEPS - i)) / SHADE_STEPS;
    ctx.fillRect(PAPER_X + i * band, top, band, paperH);
    ctx.fillRect(PAPER_X + PAPER_W - (i + 1) * band, top, band, paperH);
  }
  ctx.restore();

  const left = PAPER_X + PAD;
  const right = PAPER_X + PAPER_W - PAD;
  const mid = RECEIPT_WIDTH / 2;
  let y = top + TOOTH + 40;

  // ---- Header ----
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  cupIcon(ctx, mid, y + 10, accent, ink);
  y += 150;
  ctx.font = `bold 76px ${SERIF}`;
  ctx.fillText(theme.title.toUpperCase(), mid, y, PAPER_W - PAD * 2);
  y += 48;
  ctx.font = `28px ${MONO}`;
  ctx.fillText(label('receipt.header'), mid, y);
  y += 56;
  ctx.font = `bold 32px ${MONO}`;
  const mode = summary.mode === 'daily' ? label('receipt.daily', { n: summary.dayNumber }) : label('receipt.free');
  ctx.textAlign = 'left';
  ctx.fillText(mode, left, y);
  ctx.textAlign = 'right';
  ctx.font = `30px ${MONO}`;
  ctx.fillText(formatDateKey(summary.dateKey), right, y);
  y += 36;
  if (!summary.complete) {
    ctx.textAlign = 'left';
    ctx.fillStyle = css(pal.bad);
    ctx.font = `bold 24px ${MONO}`;
    ctx.fillText(`* ${label('receipt.unfinished')} *`, left, y);
    ctx.fillStyle = ink;
    y += 36;
  }
  y += 4;
  dashed(ctx, left, right, y, ink);

  // ---- Column header ----
  y += 46;
  ctx.font = `bold 26px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(label('receipt.col.item').toUpperCase(), left, y);
  ctx.textAlign = 'right';
  ctx.fillText(label('receipt.col.tip').toUpperCase(), right, y);
  y += 24;

  // ---- One row per order ----
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const names = r.items.map((id) => theme.recipes.find((rc) => rc.id === id)?.name ?? id);
    // The first thing on the main line ("+1" if there is more); the rest after the outcome.
    const name = names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] ?? '';
    const rowTop = y;
    const nameY = rowTop + 46;
    square(ctx, left, nameY - 30, 32, OUTCOME_COLORS[r.outcome]);
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    const nameX = left + 52;
    const nameText = `${i + 1}. ${name}`;
    const tipText = r.tipCents > 0 ? money(r.tipCents) : '—';
    ctx.font = `36px ${MONO}`;
    const room = right - ctx.measureText(tipText).width - 40 - nameX;
    // Orders with more than one item can be long: shrink the name to fit before the price.
    let nameSize = 36;
    ctx.font = `bold ${nameSize}px ${MONO}`;
    while (nameSize > 22 && ctx.measureText(nameText).width > room) ctx.font = `bold ${--nameSize}px ${MONO}`;
    ctx.fillText(nameText, nameX, nameY);
    ctx.font = `36px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(tipText, right, nameY);
    // Dotted leader between the name and the price.
    ctx.font = `bold ${nameSize}px ${MONO}`;
    const from = nameX + ctx.measureText(nameText).width + 14;
    ctx.font = `36px ${MONO}`;
    const to = right - ctx.measureText(tipText).width - 14;
    dots(ctx, from, to, nameY - 4, ink);
    if (r.outcome === 'timeout' || r.outcome === 'wrong') strike(ctx, nameX, nameY - 12, from - 14 - nameX, ink);
    ctx.textAlign = 'left';
    ctx.font = `italic 26px ${MONO}`;
    ctx.fillStyle = r.outcome === 'perfect' ? css(pal.good) : r.outcome === 'acceptable' ? '#a9821c' : css(pal.bad);
    const rest = names.slice(1).map((n) => `+ ${n}`).join(' ');
    ctx.fillText(rest ? `${label(`receipt.outcome.${r.outcome}`)} · ${rest}` : label(`receipt.outcome.${r.outcome}`), nameX, nameY + 36, right - nameX);
    ctx.fillStyle = ink;
    y += ROW_H;
  }

  // ---- Totals ----
  y += 16;
  dashed(ctx, left, right, y, ink);
  y += 58;
  ctx.font = `30px ${MONO}`;
  kv(ctx, label('receipt.served'), `${summary.served}/${summaryCustomers(theme, summary)}`, left, right, y);
  y += 46;
  kv(ctx, label('receipt.errors'), String(summary.errors), left, right, y);
  y += 46;
  kv(ctx, label('receipt.combo'), String(summary.maxCombo ?? 0), left, right, y);
  if (streak) {
    y += LINE_H;
    kv(ctx, label('receipt.streak'), `${streak} ${STREAK_EMOJI}`, left, right, y);
  }
  if (summary.regulars) {
    y += LINE_H;
    kv(ctx, label('receipt.regulars'), `${summary.regulars.remembered}/${summary.regulars.total} ${REGULARS_EMOJI}`, left, right, y);
  }
  y += 30;
  dashed(ctx, left, right, y, ink, true);
  y += 64;
  ctx.font = `bold 44px ${MONO}`;
  kv(ctx, label('receipt.total').toUpperCase(), money(summary.totalTipsCents), left, right, y);
  y += 28;
  dashed(ctx, left, right, y, ink, true);

  // ---- Outcome squares (same as the share text) ----
  y += 50;
  const n = summaryCustomers(theme, summary);
  const gap = 12;
  const size = Math.min(56, Math.floor((right - left - gap * (n - 1)) / n));
  const rowW = n * size + (n - 1) * gap;
  for (let i = 0; i < n; i++) {
    const o = recordAt(summary, i)?.outcome ?? 'empty';
    square(ctx, mid - rowW / 2 + i * (size + gap), y, size, OUTCOME_COLORS[o]);
  }
  y += size + 44;

  // ---- Milestone of the streak (prestige) ----
  if (milestone) {
    const key = `streak.milestone.${milestone}`;
    const own = opts.t(key);
    const name = own && own !== key ? own : label('streak.milestone', { n: milestone });
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = `bold 32px ${MONO}`;
    ctx.fillText(label('receipt.milestone', { name }), mid, y, right - left);
    y += LINE_H;
  }

  // ---- New drinks unlocked by this shift ----
  for (const id of unlocked) {
    const name = theme.recipes.find((r) => r.id === id)?.name ?? id;
    ctx.fillStyle = css(pal.good);
    ctx.textAlign = 'center';
    ctx.font = `bold 32px ${MONO}`;
    ctx.fillText(`★ ${label('receipt.unlocked', { name })}`, mid, y, right - left);
    y += LINE_H;
  }

  // ---- Title stamp ----
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = `26px ${MONO}`;
  ctx.fillText(label('receipt.titleOfDay').toUpperCase(), mid, y);
  y += 30;
  stamp(ctx, mid, y + 100, opts.t(summary.titleKey), accent, css(pal.paper));
  y += 230;
  ctx.fillStyle = ink;
  ctx.font = `italic 28px ${SERIF}`;
  wrapCentered(ctx, opts.t(`${summary.titleKey}.sub`), mid, y, PAPER_W - PAD * 2, 36);
  y += 70;

  // ---- Footer ----
  ctx.font = `bold 32px ${MONO}`;
  ctx.fillText(label('receipt.thanks'), mid, y);
  y += 42;
  ctx.font = `26px ${MONO}`;
  ctx.fillText(
    summary.mode === 'daily' ? label('receipt.comeback', { n: summary.dayNumber + 1 }) : label('receipt.again'),
    mid,
    y,
  );
  y += 28;
  barcode(ctx, mid, y, 420, 80, `${theme.id}:${summary.dateKey}:${summary.score}:${summary.totalTipsCents}`, ink);
  y += 116;
  ctx.font = `20px ${MONO}`;
  ctx.globalAlpha = 0.7;
  ctx.fillText(label('receipt.notFiscal'), mid, y);
  ctx.globalAlpha = 1;

  return canvas;
}

/** Draws the receipt and encodes it as PNG. */
export async function renderReceiptPng(summary: ShiftSummary, opts: ReceiptImageOptions): Promise<Blob> {
  return canvasToPng(renderReceipt(summary, opts));
}

export async function canvasToPng(canvas: ReceiptCanvas): Promise<Blob> {
  // Preferred: our 256-colour PNG (about a third of the browser's RGBA PNG, same look).
  const ctx = canvas.getContext('2d') as Ctx2D | null;
  if (ctx && canEncodePalettePng()) {
    try {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const png = await encodePalettePng(quantize(data, canvas.width, canvas.height));
      return new Blob([png as BlobPart], { type: 'image/png' });
    } catch {
      // Fall through to the browser encoder.
    }
  }
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
  );
}

/** "il-solito-2026-12-03.png" (daily) or "il-solito-libero-2026-12-03.png" (free shift). */
export function receiptFileName(theme: ThemeDefinition, summary: ShiftSummary): string {
  const slug = theme.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || theme.id}${summary.mode === 'free' ? '-libero' : ''}-${summary.dateKey}.png`;
}

// ---- Drawing helpers ----

function drawBackground(ctx: Ctx2D, height: number, base: number, wood: number): void {
  ctx.fillStyle = css(base);
  ctx.fillRect(0, 0, RECEIPT_WIDTH, height);
  // Wood-like planks of the counter top: flat, pixel-aligned shapes only. Anti-aliased wavy grain
  // lines made every row unique and pushed the PNG past 1 MB; flat runs compress to almost nothing.
  ctx.save();
  ctx.fillStyle = css(wood);
  for (let i = 0, x = 0; x < RECEIPT_WIDTH; i++, x += 180) {
    // Alternate plank tone so the planks still read as separate boards.
    if (i % 2 === 1) {
      ctx.globalAlpha = 0.05;
      ctx.fillRect(x, 0, 180, height);
    }
    // Seam between planks.
    ctx.globalAlpha = 0.22;
    ctx.fillRect(x, 0, 3, height);
  }
  ctx.restore();
  // A coffee ring stain peeking from behind the paper.
  ctx.save();
  ctx.strokeStyle = 'rgba(40,22,12,0.35)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(110, height - 260, 82, 0.2, Math.PI * 1.85);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(110, height - 260, 70, 1.1, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();
}

function paperPath(ctx: Ctx2D, top: number, h: number): void {
  const x0 = PAPER_X;
  const x1 = PAPER_X + PAPER_W;
  const teeth = Math.round(PAPER_W / (TOOTH * 2));
  const tw = PAPER_W / teeth;
  ctx.beginPath();
  ctx.moveTo(x0, top + TOOTH);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(x0 + i * tw + tw / 2, top);
    ctx.lineTo(x0 + (i + 1) * tw, top + TOOTH);
  }
  ctx.lineTo(x1, top + h - TOOTH);
  for (let i = teeth; i > 0; i--) {
    ctx.lineTo(x0 + i * tw - tw / 2, top + h);
    ctx.lineTo(x0 + (i - 1) * tw, top + h - TOOTH);
  }
  ctx.closePath();
}

function dashed(ctx: Ctx2D, x0: number, x1: number, y: number, color: string, double = false): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 9]);
  for (const dy of double ? [-5, 5] : [0]) {
    ctx.beginPath();
    ctx.moveTo(x0, y + dy);
    ctx.lineTo(x1, y + dy);
    ctx.stroke();
  }
  ctx.restore();
}

function dots(ctx: Ctx2D, x0: number, x1: number, y: number, color: string): void {
  if (x1 - x0 < 12) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.4;
  for (let x = x0; x <= x1; x += 13) ctx.fillRect(x, y, 3, 3);
  ctx.restore();
}

function strike(ctx: Ctx2D, x: number, y: number, w: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y + 2);
  ctx.stroke();
  ctx.restore();
}

function kv(ctx: Ctx2D, k: string, v: string, left: number, right: number, y: number): void {
  ctx.textAlign = 'left';
  ctx.fillText(k, left, y);
  ctx.textAlign = 'right';
  ctx.fillText(v, right, y);
}

function roundRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function square(ctx: Ctx2D, x: number, y: number, size: number, color: string): void {
  roundRect(ctx, x, y, size, size, size * 0.18);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A small steaming cup above the shop name. */
function cupIcon(ctx: Ctx2D, cx: number, cy: number, accent: string, ink: string): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  // steam
  ctx.globalAlpha = 0.6;
  for (const dx of [-16, 0, 16]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy - 8);
    ctx.bezierCurveTo(cx + dx - 10, cy - 20, cx + dx + 10, cy - 30, cx + dx, cy - 44);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // cup
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(cx - 36, cy);
  ctx.lineTo(cx + 36, cy);
  ctx.quadraticCurveTo(cx + 34, cy + 44, cx, cy + 46);
  ctx.quadraticCurveTo(cx - 34, cy + 44, cx - 36, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 40, cy + 16, 12, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  // saucer
  ctx.beginPath();
  ctx.ellipse(cx, cy + 50, 58, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The title as a slightly tilted rubber stamp. */
function stamp(ctx: Ctx2D, cx: number, cy: number, text: string, color: string, paper: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.06);
  ctx.font = `bold 60px ${SERIF}`;
  const w = Math.min(PAPER_W - PAD * 2 - 20, ctx.measureText(text).width + 90);
  const h = 150;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 7;
  roundRect(ctx, -w / 2, -h / 2, w, h, 18);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRect(ctx, -w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 4, w - 60);
  // Worn ink: a few paper-coloured specks over the stamp.
  ctx.fillStyle = paper;
  const rng = mulberry32(fnv1a32(text));
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.3 + rng() * 0.6;
    ctx.beginPath();
    ctx.arc((rng() - 0.5) * w, (rng() - 0.5) * h, 1 + rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function wrapCentered(ctx: Ctx2D, text: string, cx: number, y: number, maxW: number, lineH: number): void {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  ctx.textAlign = 'center';
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, cx, y + i * lineH));
}

/** A decorative barcode, deterministic from the shift data. */
function barcode(ctx: Ctx2D, cx: number, y: number, w: number, h: number, seed: string, ink: string): void {
  const rng = mulberry32(fnv1a32(seed));
  ctx.save();
  ctx.fillStyle = ink;
  const end = cx + w / 2;
  for (let x = cx - w / 2; ; ) {
    const bw = 2 + Math.floor(rng() * 4);
    if (x + bw > end) break;
    ctx.fillRect(x, y, bw, h);
    x += bw + 2 + Math.floor(rng() * 4);
  }
  ctx.restore();
}
