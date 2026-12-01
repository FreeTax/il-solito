import Phaser from 'phaser';
import '../phaserExtras';
import { romeDateKey } from '../../core/daily';
import { computeStreak, dateKeyOfIndex, dayIndex, monthInfo, shiftMonth, streakRules, type StreakState } from '../../core/streak';
import { formatDateKey, STREAK_EMOJI } from '../../core/summary';
import { historyRecords, readHistory, type History } from '../../../services/history';
import { getContext } from '../context';
import { mix, panelTexture, textStyle } from '../draw';
import { GAME_H, GAME_W } from '../layout';
import type { StatsStartData } from '../sceneData';
import { formatMoney, milestoneName, t } from '../text';
import { TextButton } from '../views/TextButton';

const CAL_TOP = 1105;
const CELL_W = 136;
const CELL_H = 72;
/** Colour of a day covered by a freeze (not in the palette: a cold "on hold" blue). */
const FROZEN = 0x9cc3d5;

/** «Il tuo bancone»: the daily streak, freezes, milestones, records and a calendar of the days played. */
export class StatsScene extends Phaser.Scene {
  private month: { year: number; month: number } | undefined;
  private dayInfo!: Phaser.GameObjects.Text;
  private legend: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Text)[] = [];

  constructor() {
    super('Stats');
  }

  init(data: StatsStartData = {}): void {
    this.month = data.month;
  }

  create(): void {
    const { theme, services } = getContext(this);
    const p = theme.palette;
    const today = romeDateKey();
    const history = readHistory(services.storage);
    const rules = streakRules(theme.streak);
    const streak = computeStreak(history.days.keys(), today, rules);

    this.cameras.main.setBackgroundColor(p.wall);
    const g = this.add.graphics();
    g.fillStyle(p.wallStripe);
    for (let x = 0; x < GAME_W; x += 120) g.fillRect(x, 0, 60, GAME_H);

    this.add.text(GAME_W / 2, 90, t('stats.title'), textStyle(76, p.text, { fontStyle: '900' })).setOrigin(0.5);
    this.drawStreak(streak, rules.maxFreezes, rules.freezeEvery);
    this.drawMilestones(rules.milestones, streak.best);
    this.drawRecords(history);
    this.drawCalendar(history, streak, today);

    new TextButton(this, GAME_W / 2, 1830, 420, 100, t('receipt.menu'), p, () => this.scene.start('Menu'));
  }

  private drawStreak(s: StreakState, maxFreezes: number, every: number): void {
    const { theme } = getContext(this);
    const p = theme.palette;
    this.add.image(GAME_W / 2, 150, panelTexture(this.textures, 960, 270, 36, p.paper, p.text)).setOrigin(0.5, 0).setDisplaySize(960, 278);
    this.add.text(300, 250, `${STREAK_EMOJI} ${s.current}`, textStyle(118, p.accent, { fontStyle: '900' })).setOrigin(0.5);
    this.add.text(300, 345, t(s.current === 1 ? 'stats.streak.one' : 'stats.streak.many'), textStyle(36, p.text)).setOrigin(0.5);
    if (s.current > 0 && !s.playedToday) {
      this.add.text(300, 390, t('stats.todo'), textStyle(24, p.bad, { fontStyle: 'bold', align: 'center', wordWrap: { width: 400 } })).setOrigin(0.5);
    }
    // Right column: best streak and the freezes in reserve, drawn with the theme's first container.
    this.add.text(770, 215, t('stats.best', { n: s.best }), textStyle(42, p.text, { fontStyle: 'bold' })).setOrigin(0.5);
    this.add.text(770, 285, t('streak.freeze'), textStyle(34, p.text)).setOrigin(0.5);
    const art = theme.containers[0]?.art;
    for (let i = 0; i < maxFreezes; i++) {
      const x = 770 + (i - (maxFreezes - 1) / 2) * 110;
      if (art && this.textures.exists(art)) {
        const img = this.add.image(x, 360, art);
        img.setScale(64 / img.height).setAlpha(i < s.freezes ? 1 : 0.22);
      }
    }
    this.add
      .text(GAME_W / 2, 470, t('stats.freeze.help', { name: t('streak.freeze'), every, max: maxFreezes }), textStyle(27, p.text, { align: 'center', wordWrap: { width: 920 } }))
      .setOrigin(0.5, 0.5)
      .setAlpha(0.8);
  }

  private drawMilestones(milestones: number[], best: number): void {
    const p = getContext(this).theme.palette;
    this.add.text(GAME_W / 2, 540, t('stats.milestones'), textStyle(38, p.text, { fontStyle: 'bold' })).setOrigin(0.5);
    const n = milestones.length;
    const slot = Math.min(320, 960 / Math.max(1, n));
    milestones.forEach((m, i) => {
      const x = GAME_W / 2 + (i - (n - 1) / 2) * slot;
      const got = best >= m;
      const g = this.add.graphics({ x, y: 625 });
      g.fillStyle(got ? mix(p.accent, 0x000000, 0.25) : p.panelDark, 1).fillCircle(0, 6, 52);
      g.fillStyle(got ? p.accent : p.panel, 1).fillCircle(0, 0, 52);
      if (!got) g.lineStyle(4, p.panelDark, 1).strokeCircle(0, 0, 52);
      this.add.text(x, 625, String(m), textStyle(46, got ? p.textLight : p.text, { fontStyle: '900' })).setOrigin(0.5).setAlpha(got ? 1 : 0.45);
      this.add
        .text(x, 700, milestoneName(m), textStyle(25, p.text, { fontStyle: got ? 'bold' : 'normal', align: 'center', wordWrap: { width: slot - 20 } }))
        .setOrigin(0.5, 0)
        .setAlpha(got ? 1 : 0.55);
    });
  }

  private drawRecords(history: History): void {
    const p = getContext(this).theme.palette;
    const r = historyRecords(history);
    const tiles: [string, string][] = [
      ['stats.days', String(r.daysPlayed)],
      ['stats.avgScore', String(r.avgScore)],
      ['stats.bestScore', String(r.bestScore)],
      ['stats.bestTips', formatMoney(r.bestTipsCents)],
      ['stats.bestCombo', String(r.bestCombo)],
      ['stats.dailyTips', formatMoney(r.totalTipsCents)],
    ];
    tiles.forEach(([key, value], i) => {
      const x = 205 + (i % 3) * 335;
      const y = 830 + Math.floor(i / 3) * 132;
      this.add.image(x, y, panelTexture(this.textures, 310, 116, 24, p.panel, p.text)).setDisplaySize(310, 124);
      const v = this.add.text(x, y - 18, value, textStyle(46, p.text, { fontStyle: '900' })).setOrigin(0.5);
      if (v.width > 280) v.setScale(280 / v.width);
      const l = this.add.text(x, y + 30, t(key), textStyle(24, p.text)).setOrigin(0.5).setAlpha(0.75);
      if (l.width > 290) l.setScale(290 / l.width);
    });
  }

  private drawCalendar(history: History, streak: StreakState, today: string): void {
    const { theme, services } = getContext(this);
    const p = theme.palette;
    const first = [...history.days.keys()].sort()[0] ?? today;
    const now = shiftMonth(today, 0);
    const oldest = shiftMonth(first, 0);
    const shown = this.month ?? now;
    const key = (m: { year: number; month: number }) => m.year * 12 + m.month;
    const info = monthInfo(shown.year, shown.month);

    // Header: ‹ month year ›
    const title = new Intl.DateTimeFormat(services.i18n.lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(dayIndex(info.first) * 86_400_000),
    );
    this.add.text(GAME_W / 2, CAL_TOP, title.charAt(0).toUpperCase() + title.slice(1), textStyle(42, p.text, { fontStyle: 'bold' })).setOrigin(0.5);
    const arrow = (x: number, label: string, target: { year: number; month: number } | null) => {
      const txt = this.add.text(x, CAL_TOP, label, textStyle(64, p.text, { fontStyle: '900' })).setOrigin(0.5);
      if (!target) return txt.setAlpha(0.2);
      txt.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.restart({ month: target } satisfies StatsStartData));
      return txt;
    };
    const prev = shiftMonth(info.first, -1);
    const next = shiftMonth(info.first, 1);
    arrow(130, '‹', key(prev) >= key(oldest) ? prev : null);
    arrow(GAME_W - 130, '›', key(next) <= key(now) ? next : null);

    // Weekday initials, Monday first.
    const wd = new Intl.DateTimeFormat(services.i18n.lang, { weekday: 'narrow', timeZone: 'UTC' });
    const left = GAME_W / 2 - (7 * CELL_W) / 2;
    for (let i = 0; i < 7; i++) {
      const name = wd.format(new Date((dayIndex('2026-11-30') + i) * 86_400_000)); // 30/11/2026 was a Monday
      this.add.text(left + (i + 0.5) * CELL_W, CAL_TOP + 62, name.toUpperCase(), textStyle(26, p.text, { fontStyle: 'bold' })).setOrigin(0.5).setAlpha(0.6);
    }

    const g = this.add.graphics();
    const top = CAL_TOP + 100;
    const firstIndex = dayIndex(info.first);
    for (let d = 0; d < info.days; d++) {
      const cell = info.offset + d;
      const x = left + (cell % 7) * CELL_W;
      const y = top + Math.floor(cell / 7) * CELL_H;
      const dateKey = dateKeyOfIndex(firstIndex + d);
      const mark = streak.marks.get(dateKey);
      const stats = history.days.get(dateKey);
      let fill: number | null = null;
      if (mark === 'played') fill = stats && stats.score >= 75 ? p.good : mix(p.good, p.paper, 0.45);
      else if (mark === 'frozen') fill = FROZEN;
      else if (mark === 'missed') fill = mix(p.bad, p.paper, 0.7);
      if (fill !== null) g.fillStyle(fill, 1).fillRoundedRect(x + 6, y + 5, CELL_W - 12, CELL_H - 10, 16);
      if (dateKey === today) g.lineStyle(6, p.accent, 1).strokeRoundedRect(x + 6, y + 5, CELL_W - 12, CELL_H - 10, 16);
      const future = dateKey > today;
      const num = this.add
        .text(x + CELL_W / 2, y + CELL_H / 2, String(d + 1), textStyle(30, mark === 'played' ? p.textLight : p.text, { fontStyle: mark ? 'bold' : 'normal' }))
        .setOrigin(0.5)
        .setAlpha(future ? 0.3 : 1);
      if (mark === 'played' || mark === 'frozen') {
        num.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.showDay(dateKey, mark === 'frozen'));
      }
    }

    // Legend, or the details of a tapped day.
    const legendY = top + 6 * CELL_H + 34;
    const items: [number, string][] = [
      [p.good, t('stats.legend.played')],
      [FROZEN, t('streak.freeze')],
      [mix(p.bad, p.paper, 0.7), t('stats.legend.missed')],
    ];
    const lg = this.add.graphics();
    const texts = items.map(([, label]) => this.add.text(0, legendY, label, textStyle(26, p.text)).setOrigin(0, 0.5));
    const total = texts.reduce((a, tx) => a + tx.width + 60, -20);
    let x = GAME_W / 2 - total / 2;
    items.forEach(([color], i) => {
      lg.fillStyle(color, 1).fillRoundedRect(x, legendY - 15, 30, 30, 8);
      texts[i].setX(x + 40);
      x += texts[i].width + 60 + 20;
    });
    this.dayInfo = this.add
      .text(GAME_W / 2, legendY, history.days.size === 0 ? t('stats.empty') : '', textStyle(28, p.text, { fontStyle: 'bold' }))
      .setOrigin(0.5);
    if (history.days.size === 0) {
      lg.setVisible(false);
      texts.forEach((tx) => tx.setVisible(false));
    }
    this.legend = [lg, ...texts];
  }

  /** A tapped day: its score and tips replace the legend for a moment. */
  private showDay(dateKey: string, frozen: boolean): void {
    const stats = readHistory(getContext(this).services.storage).days.get(dateKey);
    const parts = [formatDateKey(dateKey)];
    if (frozen) parts.push(t('streak.freeze'));
    else if (stats) parts.push(`${t('receipt.score')} ${stats.score}/100`, `${t('receipt.tips')} ${formatMoney(stats.tipsCents)}`);
    for (const o of this.legend) o.setVisible(false);
    this.tweens.killTweensOf(this.dayInfo);
    this.dayInfo.setText(parts.join(' · ')).setAlpha(1);
    this.time.removeAllEvents();
    this.time.delayedCall(2600, () => {
      this.dayInfo.setText('');
      for (const o of this.legend) o.setVisible(true);
    });
  }
}
