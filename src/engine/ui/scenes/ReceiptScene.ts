import Phaser from 'phaser';
import '../phaserExtras';
import { formatDateKey } from '../../core/summary';
import type { ShiftSummary, ThemeDefinition } from '../../core/types';
import { getContext } from '../context';
import { hex, MONO, textStyle } from '../draw';
import { GAME_H, GAME_W } from '../layout';
import { formatMoney, t } from '../text';
import { TextButton } from '../views/TextButton';

export interface ReceiptSceneData {
  summary: ShiftSummary;
}

const PAPER_W = 860;
const COLS = 30; // characters per receipt line

/** End of shift: the bar receipt with drinks, mistakes, tips and the title. */
export class ReceiptScene extends Phaser.Scene {
  private summary!: ShiftSummary;
  private theme!: ThemeDefinition;

  constructor() {
    super('Receipt');
  }

  init(data: ReceiptSceneData): void {
    this.summary = data.summary;
  }

  create(): void {
    this.theme = getContext(this).theme;
    const p = this.theme.palette;
    const s = this.summary;
    this.cameras.main.setBackgroundColor(p.background);
    this.cameras.main.fadeIn(300, 0x3b, 0x2a, 0x22);

    const paper = this.add.container(GAME_W / 2, 0);
    const g = this.add.graphics();
    paper.add(g);
    const left = -PAPER_W / 2 + 56;
    let y = 150;
    const line = (text: string, size = 34, color = p.text, bold = false, align: 'left' | 'center' = 'left') => {
      const txt = this.add.text(align === 'center' ? 0 : left, y, text, {
        fontFamily: MONO,
        fontSize: `${size}px`,
        color: hex(color),
        fontStyle: bold ? 'bold' : 'normal',
      });
      if (align === 'center') txt.setOrigin(0.5, 0);
      paper.add(txt);
      y += size * 1.45;
      return txt;
    };
    const cols = (l: string, r: string) => `${l}${' '.repeat(Math.max(1, COLS - l.length - r.length))}${r}`;
    const rule = (ch = '-') => line(ch.repeat(COLS), 34, p.text);

    line(this.theme.title.toUpperCase(), 56, p.text, true, 'center');
    line(t('receipt.title'), 34, p.text, false, 'center');
    const modeLabel = s.mode === 'daily' ? t('receipt.daily', { n: s.dayNumber }) : t('receipt.free');
    line(modeLabel, 30, p.text, false, 'center');
    line(formatDateKey(s.dateKey), 30, p.text, false, 'center');
    if (!s.complete) line(t('receipt.unfinished'), 30, p.bad, true, 'center');
    y += 10;
    rule();
    for (const r of s.orders) {
      const name = this.theme.recipes.find((x) => x.id === r.recipe)?.name ?? r.recipe;
      const outcome = t(`receipt.outcome.${r.outcome}`);
      const tip = r.tipCents > 0 ? formatMoney(r.tipCents) : '-';
      const color = r.outcome === 'perfect' ? p.good : r.outcome === 'acceptable' ? p.text : p.bad;
      line(cols(`${name.padEnd(12).slice(0, 12)} ${outcome}`, tip), 34, color);
    }
    rule();
    line(cols(t('receipt.served'), `${s.served}/${this.theme.shift.customers}`), 34, p.text, true);
    line(cols(t('receipt.errors'), String(s.errors)), 34, p.text, true);
    line(cols(t('receipt.tips'), formatMoney(s.totalTipsCents)), 34, p.text, true);
    line(cols(t('receipt.score'), `${s.score}/100`), 34, p.text, true);
    rule('=');
    y += 14;
    const title = this.add.text(0, y, t(s.titleKey), textStyle(66, p.accent, { fontStyle: '900' })).setOrigin(0.5, 0);
    paper.add(title);
    y += 92;
    const sub = this.add
      .text(0, y, t(`${s.titleKey}.sub`), textStyle(32, p.text, { align: 'center', wordWrap: { width: PAPER_W - 120 } }))
      .setOrigin(0.5, 0);
    paper.add(sub);
    y += sub.height + 30;
    line(t('receipt.thanks'), 30, p.text, false, 'center');
    y += 30;

    // Paper with a zig-zag torn bottom edge.
    const top = 90;
    const bottom = y;
    g.fillStyle(0x000000, 0.25).fillRect(-PAPER_W / 2 + 12, top + 14, PAPER_W, bottom - top);
    g.fillStyle(p.paper, 1).fillRect(-PAPER_W / 2, top, PAPER_W, bottom - top);
    const tooth = 30;
    for (let x = -PAPER_W / 2; x < PAPER_W / 2; x += tooth) {
      g.fillTriangle(x, bottom, x + tooth, bottom, x + tooth / 2, bottom + 18);
    }

    // Print it: the paper slides down from the top.
    paper.y = -(bottom + 40);
    this.tweens.add({ targets: paper, y: 0, duration: 750, ease: 'Cubic.easeOut' });

    // Actions (M5 adds the share buttons above these).
    const btnY = Math.min(GAME_H - 110, Math.max(bottom + 140, GAME_H - 230));
    const hasMenu = !!this.scene.get('Menu');
    const again = () => this.scene.start('Game', { mode: 'free' });
    if (hasMenu) {
      new TextButton(this, GAME_W / 2 - 220, btnY, 400, 110, t('receipt.menu'), p, () => this.scene.start('Menu'));
      new TextButton(this, GAME_W / 2 + 220, btnY, 400, 110, t('receipt.again'), p, again, true);
    } else {
      new TextButton(this, GAME_W / 2, btnY, 520, 110, t('receipt.again'), p, again, true);
    }
  }
}
