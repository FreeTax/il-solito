import Phaser from 'phaser';
import '../phaserExtras';
import { nextUnlock, progressionSteps, unlockedRecipes } from '../../core/progression';
import type { RecipeDef } from '../../core/types';
import { readProgress } from '../../../services/progress';
import { getContext } from '../context';
import { hex, mix } from '../draw';
import { GAME_H, GAME_W } from '../layout';
import { formatMoney, t } from '../text';
import { TextButton } from '../views/TextButton';

/** Chalk-like handwriting where the system has one (Apple, Windows), a plain font elsewhere. */
const CHALK = '"Chalkboard SE", "Marker Felt", "Segoe Print", "Comic Sans MS", system-ui, sans-serif';
const BOARD = 0x2f3b33;
const CHALK_WHITE = 0xf4f1e8;
const TOP = 70;
const BOTTOM = 1700;

/** «Il listino»: a chalkboard with every drink, the unlocked ones and those still locked by tips. */
export class BoardScene extends Phaser.Scene {
  constructor() {
    super('Board');
  }

  create(): void {
    const { theme, services } = getContext(this);
    const p = theme.palette;
    const board = p.board ?? BOARD;
    const tips = readProgress(services.storage).tipsCents;
    const unlocked = new Set(unlockedRecipes(theme, tips));
    const steps = progressionSteps(theme);
    const chalk = (size: number, color = CHALK_WHITE, extra: Phaser.Types.GameObjects.Text.TextStyle = {}) =>
      ({ fontFamily: CHALK, fontSize: `${size}px`, color: hex(color), ...extra }) as Phaser.Types.GameObjects.Text.TextStyle;

    this.cameras.main.setBackgroundColor(p.wall);
    const g = this.add.graphics();
    g.fillStyle(p.wallStripe);
    for (let x = 0; x < GAME_W; x += 120) g.fillRect(x, 0, 60, GAME_H);
    // Wooden frame and the board, with a few chalk smudges.
    g.fillStyle(mix(p.counter, 0x000000, 0.3), 1).fillRoundedRect(30, TOP + 12, GAME_W - 60, BOTTOM - TOP, 30);
    g.fillStyle(p.counter, 1).fillRoundedRect(30, TOP, GAME_W - 60, BOTTOM - TOP, 30);
    g.fillStyle(board, 1).fillRoundedRect(58, TOP + 28, GAME_W - 116, BOTTOM - TOP - 56, 14);
    g.fillStyle(0xffffff, 0.04).fillEllipse(300, 420, 420, 160).fillEllipse(800, 1300, 380, 200);
    g.fillStyle(p.counterTop, 1).fillRoundedRect(140, BOTTOM - 14, GAME_W - 280, 28, 10); // chalk tray
    g.fillStyle(CHALK_WHITE, 1).fillRoundedRect(260, BOTTOM - 24, 70, 14, 6);

    this.add.text(GAME_W / 2, TOP + 100, t('board.title'), chalk(84, CHALK_WHITE, { fontStyle: 'bold' })).setOrigin(0.5);

    // Tips earned in total and the way to the next drink.
    this.add.text(GAME_W / 2, TOP + 190, t('board.tips', { money: formatMoney(tips) }), chalk(36)).setOrigin(0.5);
    const next = nextUnlock(theme, tips);
    if (next) {
      const name = theme.recipes.find((r) => r.id === next.recipe)?.name ?? next.recipe;
      const prev = [...steps].reverse().find((s) => s.tipsCents <= tips)?.tipsCents ?? 0;
      const f = Math.max(0, Math.min(1, (tips - prev) / (next.tipsCents - prev)));
      const w = 760;
      const x0 = GAME_W / 2 - w / 2;
      const y = TOP + 245;
      g.lineStyle(4, CHALK_WHITE, 0.9).strokeRoundedRect(x0, y, w, 30, 14);
      if (f > 0) g.fillStyle(p.accent, 1).fillRoundedRect(x0 + 5, y + 5, Math.max(20, (w - 10) * f), 20, 10);
      this.add.text(GAME_W / 2, y + 66, t('board.next', { name, money: formatMoney(next.tipsCents) }), chalk(30, CHALK_WHITE)).setOrigin(0.5).setAlpha(0.85);
    } else if (steps.length) {
      this.add.text(GAME_W / 2, TOP + 260, t('board.all'), chalk(36, p.accent, { fontStyle: 'bold' })).setOrigin(0.5);
    }

    // The drinks: the base pool first, then the progression in unlock order.
    const byId = new Map(theme.recipes.map((r) => [r.id, r]));
    const rows: { r: RecipeDef; locked: number | null; fresh: boolean }[] = [];
    for (const id of theme.shift.recipePool) if (byId.has(id)) rows.push({ r: byId.get(id)!, locked: null, fresh: false });
    for (const s of steps) {
      const r = byId.get(s.recipe);
      if (r) rows.push({ r, locked: unlocked.has(s.recipe) ? null : s.tipsCents, fresh: unlocked.has(s.recipe) });
    }
    const top = TOP + 380;
    const rowH = Math.min(100, (BOTTOM - 150 - top) / Math.max(1, rows.length));
    const left = 110;
    const right = GAME_W - 110;
    rows.forEach(({ r, locked, fresh }, i) => {
      const y = top + i * rowH;
      const alpha = locked === null ? 1 : 0.42;
      const name = this.add.text(left, y, r.name, chalk(Math.round(rowH * 0.42), CHALK_WHITE, { fontStyle: 'bold' })).setAlpha(alpha);
      const desc = this.add.text(left, y + rowH * 0.48, t(r.descKey), chalk(Math.round(rowH * 0.26), CHALK_WHITE)).setAlpha(alpha * 0.72);
      const tag =
        locked !== null
          ? this.add.text(right, y + 6, `🔒 ${t('board.locked', { money: formatMoney(locked) })}`, chalk(Math.round(rowH * 0.3), CHALK_WHITE)).setOrigin(1, 0).setAlpha(0.8)
          : fresh
            ? this.add.text(right, y + 6, t('board.new'), chalk(Math.round(rowH * 0.3), p.accent, { fontStyle: 'bold' })).setOrigin(1, 0).setAngle(-6)
            : null;
      const room = right - left - (tag ? tag.width + 24 : 0);
      if (name.width > room) name.setScale(room / name.width);
      if (desc.width > right - left) desc.setScale((right - left) / desc.width);
      if (i < rows.length - 1 && (rows[i + 1].locked !== null || rows[i + 1].fresh) && locked === null && !fresh) {
        // A chalk line between the always-there menu and the drinks to unlock.
        g.lineStyle(3, CHALK_WHITE, 0.35).lineBetween(left, y + rowH - 6, right, y + rowH - 6);
      }
    });

    if (steps.length) {
      this.add
        .text(GAME_W / 2, BOTTOM - 80, t('board.note'), chalk(26, CHALK_WHITE, { align: 'center', wordWrap: { width: GAME_W - 220 } }))
        .setOrigin(0.5)
        .setAlpha(0.7);
    }

    new TextButton(this, GAME_W / 2, 1830, 420, 100, t('receipt.menu'), p, () => this.scene.start('Menu'));
  }
}
