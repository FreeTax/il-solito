import Phaser from 'phaser';
import '../phaserExtras';
import { romeDateKey } from '../../core/daily';
import { randomSeed } from '../../core/rng';
import { milestoneReached, streakRules } from '../../core/streak';
import { formatDateKey, REGULARS_EMOJI, STREAK_EMOJI, summaryCustomers } from '../../core/summary';
import type { ShiftSummary, ThemeDefinition } from '../../core/types';
import { getContext } from '../context';
import { hex, MONO, textStyle } from '../draw';
import { GAME_H, GAME_W } from '../layout';
import type { GameStartData, ReceiptStartData } from '../sceneData';
import { formatMoney, milestoneName, t } from '../text';
import { TextButton } from '../views/TextButton';

const PAPER_W = 860;
const COLS = 34; // characters per receipt line
const SHARE_ROW_Y = 1590;

/** End of shift: the bar receipt with drinks, mistakes, tips and the title, plus sharing. */
export class ReceiptScene extends Phaser.Scene {
  private summary!: ShiftSummary;
  private theme!: ThemeDefinition;
  /** The PNG is rendered as soon as the receipt opens, so the share tap can use it at once. */
  private png: Blob | null = null;
  private pngPromise: Promise<Blob> | null = null;
  private toast!: Phaser.GameObjects.Text;

  constructor() {
    super('Receipt');
  }

  init(data: ReceiptStartData): void {
    this.summary = data.summary;
    this.png = null;
    this.pngPromise = null;
  }

  create(): void {
    const { theme, services } = getContext(this);
    this.theme = theme;
    const p = theme.palette;
    const s = this.summary;
    this.cameras.main.setBackgroundColor(p.background);
    this.cameras.main.fadeIn(300, 0x3b, 0x2a, 0x22);

    // Start encoding the image right away (Safari needs navigator.share() to start inside the tap).
    this.pngPromise = services.share.renderPng(s);
    this.pngPromise.then((blob) => (this.png = blob)).catch((err) => console.error('Receipt image failed', err));

    const bottom = this.drawPaper();

    // Share row.
    const shareY = Math.max(SHARE_ROW_Y, bottom + 110);
    new TextButton(this, GAME_W / 2 - 220, shareY, 400, 110, t('receipt.shareImage'), p, () => this.shareImage(), true);
    new TextButton(this, GAME_W / 2 + 220, shareY, 400, 110, t('receipt.copyText'), p, () => void this.copyText());

    // Actions.
    const again = () =>
      this.scene.start('Game', { mode: 'free', seed: randomSeed(), dateKey: romeDateKey(), dayNumber: 0 } satisfies GameStartData);
    const actionY = Math.min(GAME_H - 80, shareY + 175);
    if (this.scene.get('Menu')) {
      new TextButton(this, GAME_W / 2 - 220, actionY, 400, 110, t('receipt.menu'), p, () => this.scene.start('Menu'));
      new TextButton(this, GAME_W / 2 + 220, actionY, 400, 110, t('receipt.again'), p, again);
    } else {
      new TextButton(this, GAME_W / 2, actionY, 520, 110, t('receipt.again'), p, again);
    }

    this.toast = this.add
      .text(GAME_W / 2, shareY - 95, '', textStyle(38, p.textLight, { fontStyle: 'bold', stroke: '#3b2a22', strokeThickness: 8 }))
      .setOrigin(0.5)
      .setDepth(20)
      .setAlpha(0);
  }

  /** Draws the paper receipt; returns its bottom y. */
  private drawPaper(): number {
    const p = this.theme.palette;
    const s = this.summary;
    const paper = this.add.container(GAME_W / 2, 0);
    const g = this.add.graphics();
    paper.add(g);
    const left = -PAPER_W / 2 + 56;
    let y = 110;
    const line = (text: string, size = 34, color = p.text, bold = false, align: 'left' | 'center' = 'left') => {
      const txt = this.add.text(align === 'center' ? 0 : left, y, text, {
        fontFamily: MONO,
        fontSize: `${size}px`,
        color: hex(color),
        fontStyle: bold ? 'bold' : 'normal',
      });
      if (align === 'center') txt.setOrigin(0.5, 0);
      if (txt.width > PAPER_W - 70) txt.setScale((PAPER_W - 70) / txt.width);
      paper.add(txt);
      y += size * 1.42;
      return txt;
    };
    const cols = (l: string, r: string) => `${l}${' '.repeat(Math.max(1, COLS - l.length - r.length))}${r}`;
    const rule = (ch = '-') => line(ch.repeat(COLS), 34, p.text);

    line(this.theme.title.toUpperCase(), 56, p.text, true, 'center');
    line(t('receipt.title'), 34, p.text, false, 'center');
    const modeLabel = s.mode === 'daily' ? t('receipt.daily', { n: s.dayNumber }) : t('receipt.free');
    line(`${modeLabel} · ${formatDateKey(s.dateKey)}`, 30, p.text, false, 'center');
    if (!s.complete) line(t('receipt.unfinished'), 30, p.bad, true, 'center');
    y += 6;
    rule();
    // One line per customer: the drink and the tip (or what went wrong); a second thing in the
    // order goes on its own line. Colour = outcome. A long receipt is scaled down to fit (below).
    const size = 34;
    for (const r of s.orders) {
      const names = r.items.map((id) => this.theme.recipes.find((x) => x.id === id)?.name ?? id);
      const right = r.tipCents > 0 ? formatMoney(r.tipCents) : t(`receipt.outcome.${r.outcome}`);
      const color = r.outcome === 'perfect' ? p.good : r.outcome === 'acceptable' ? p.text : p.bad;
      line(cols((names[0] ?? '').slice(0, COLS - right.length - 1), right), size, color);
      for (const more of names.slice(1)) line(`  + ${more}`.slice(0, COLS), size, color);
    }
    rule();
    line(cols(t('receipt.served'), `${s.served}/${summaryCustomers(this.theme, s)}`), 34, p.text, true);
    line(cols(t('receipt.errors'), String(s.errors)), 34, p.text, true);
    line(cols(t('receipt.combo'), String(s.maxCombo ?? 0)), 34, p.text, true);
    if (s.mode === 'daily' && s.streak) line(cols(t('receipt.streak'), `${s.streak} ${STREAK_EMOJI}`), 34, p.text, true);
    if (s.regulars) line(cols(t('receipt.regulars'), `${s.regulars.remembered}/${s.regulars.total} ${REGULARS_EMOJI}`), 34, p.text, true);
    line(cols(t('receipt.tips'), formatMoney(s.totalTipsCents)), 34, p.text, true);
    line(cols(t('receipt.score'), `${s.score}/100`), 34, p.text, true);
    rule('=');
    const milestone = s.mode === 'daily' && s.streak ? milestoneReached(s.streak, streakRules(this.theme.streak)) : null;
    if (milestone) line(t('receipt.milestone', { name: milestoneName(milestone) }), 34, p.accent, true, 'center');
    // New drinks unlocked by this shift's tips.
    for (const id of s.unlocked ?? []) {
      const name = this.theme.recipes.find((r) => r.id === id)?.name ?? id;
      line(t('receipt.unlocked', { name }), 34, p.good, true, 'center');
    }
    if (s.unlocked?.length) line(t('receipt.unlocked.sub'), 26, p.text, false, 'center');
    y += 8;
    const title = this.add.text(0, y, t(s.titleKey), textStyle(66, p.accent, { fontStyle: '900' })).setOrigin(0.5, 0);
    paper.add(title);
    y += 88;
    const sub = this.add
      .text(0, y, t(`${s.titleKey}.sub`), textStyle(32, p.text, { align: 'center', wordWrap: { width: PAPER_W - 120 } }))
      .setOrigin(0.5, 0);
    paper.add(sub);
    y += sub.height + 22;
    line(t('receipt.thanks'), 30, p.text, false, 'center');
    y += 18;

    // Paper with a zig-zag torn bottom edge.
    const top = 60;
    const bottom = y;
    g.fillStyle(0x000000, 0.25).fillRect(-PAPER_W / 2 + 12, top + 14, PAPER_W, bottom - top);
    g.fillStyle(p.paper, 1).fillRect(-PAPER_W / 2, top, PAPER_W, bottom - top);
    const tooth = 30;
    for (let x = -PAPER_W / 2; x < PAPER_W / 2; x += tooth) {
      g.fillTriangle(x, bottom, x + tooth, bottom, x + tooth / 2, bottom + 18);
    }

    // Many double orders make a long receipt: shrink the paper so the buttons below still fit.
    const maxBottom = GAME_H - 80 - 175 - 110;
    const k = bottom > maxBottom ? maxBottom / bottom : 1;
    paper.setScale(k);

    // Print it: the paper slides down from the top.
    paper.y = -(bottom * k + 40);
    this.tweens.add({ targets: paper, y: 0, duration: 750, ease: 'Cubic.easeOut' });
    return bottom * k;
  }

  /** Must start navigator.share() synchronously from the tap: uses the PNG rendered on open. */
  private shareImage(): void {
    const { services } = getContext(this);
    const run = (blob: Blob) =>
      services.share
        .shareImage(blob, this.summary)
        .then((result) => {
          if (result === 'downloaded') this.showToast(t('receipt.downloaded'));
          services.analytics.track({ name: 'share', kind: 'image', result });
        })
        .catch(() => services.analytics.track({ name: 'share', kind: 'image', result: 'failed' }));
    if (this.png) {
      void run(this.png);
    } else if (this.pngPromise) {
      // Still encoding (rare): the share sheet may fall back to a download.
      this.showToast(t('receipt.preparing'));
      void this.pngPromise.then(run);
    }
  }

  private async copyText(): Promise<void> {
    const { services } = getContext(this);
    const ok = await services.share.copyText(services.share.text(this.summary));
    this.showToast(t(ok ? 'receipt.copied' : 'receipt.copyFailed'));
    services.analytics.track({ name: 'share', kind: 'text', result: ok ? 'copied' : 'failed' });
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(1).setScale(0.8);
    this.tweens.add({ targets: this.toast, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.toast, alpha: 0, delay: 1600, duration: 400 });
  }
}
