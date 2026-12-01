import Phaser from 'phaser';
import { dailySeed, dayNumber, msUntilRomeMidnight, romeDateKey } from '../../core/daily';
import { randomSeed } from '../../core/rng';
import type { Lang } from '../../core/types';
import { STREAK_EMOJI } from '../../core/summary';
import { markDailyStarted, readDaily } from '../../../services/dailyRecord';
import { readStreak } from '../../../services/history';
import { LANGS } from '../../../services/i18n';
import { getContext } from '../context';
import { formatCountdown } from '../formatCountdown';
import { GAME_H, GAME_W } from '../layout';
import type { GameStartData, ReceiptStartData, StatsStartData } from '../sceneData';
import { addMenuButton, css } from '../views/MenuButton';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const DAILY_Y = 1290;

/** Title, "Turno libero", "Il turno del giorno" (one try per Rome date) and the language switch. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const { theme, services } = getContext(this);
    const { i18n, storage } = services;
    const { t } = i18n;
    const p = theme.palette;
    const cx = GAME_W / 2;

    this.cameras.main.setBackgroundColor(p.wall);
    this.drawRoom();

    // Language switch (top).
    this.add
      .text(cx, 120, t('menu.language'), { fontFamily: FONT, fontSize: '34px', color: css(p.text) })
      .setOrigin(0.5)
      .setAlpha(0.7);
    LANGS.forEach((lang, i) => this.addLangPill(lang, cx + (i - (LANGS.length - 1) / 2) * 290, 200));

    this.addMuteToggle(cx, 1850);

    // Title.
    const heroArt = theme.containers[0]?.art;
    if (heroArt && this.textures.exists(heroArt)) {
      const img = this.add.image(cx, 470, heroArt);
      img.setScale(Math.min(300 / img.width, 260 / img.height));
    }
    this.add
      .text(cx, 690, theme.title, { fontFamily: FONT, fontSize: '150px', fontStyle: 'bold', color: css(p.text) })
      .setOrigin(0.5);
    this.add
      .text(cx, 800, t('menu.tagline'), {
        fontFamily: FONT,
        fontSize: '44px',
        fontStyle: 'italic',
        color: css(p.text),
        align: 'center',
        wordWrap: { width: 900 },
      })
      .setOrigin(0.5);

    // Free shift.
    addMenuButton(this, {
      x: cx,
      y: 1040,
      w: 820,
      h: 210,
      label: t('menu.free'),
      sub: t('menu.free.sub'),
      fill: p.accent,
      shadow: darken(p.accent),
      textColor: p.textLight,
      onClick: () => this.startGame({ mode: 'free', seed: randomSeed(), dateKey: romeDateKey(), dayNumber: 0 }),
    });

    // Daily shift: one attempt per Rome date.
    const dateKey = romeDateKey();
    const day = dayNumber(dateKey, theme.dailyEpoch);
    const record = readDaily(storage, dateKey);
    const streak = readStreak(storage, theme, dateKey);
    if (!record) {
      addMenuButton(this, {
        x: cx,
        y: DAILY_Y,
        w: 820,
        h: 210,
        label: t('menu.daily'),
        sub: t('menu.daily.sub', { n: day }),
        fill: p.good,
        shadow: darken(p.good),
        textColor: p.textLight,
        onClick: () => this.startDaily(),
      });
    } else {
      const btn = addMenuButton(this, {
        x: cx,
        y: DAILY_Y,
        w: 820,
        h: 210,
        label: t('menu.daily.played'),
        sub: t('menu.daily.countdown', { time: formatCountdown(msUntilRomeMidnight()) }),
        fill: p.panelDark,
        shadow: darken(p.panelDark),
        textColor: p.text,
        labelSize: 56,
      });
      this.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => {
          if (romeDateKey() !== dateKey) this.scene.restart(); // a new day: the daily shift is open again
          else btn.setSub(t('menu.daily.countdown', { time: formatCountdown(msUntilRomeMidnight()) }));
        },
      });
      // See today's receipt again (only once the Receipt scene exists and a summary was saved).
      const summary = record.summary;
      if (summary && this.scene.get('Receipt')) {
        addMenuButton(this, {
          x: cx,
          y: 1488,
          w: 560,
          h: 100,
          label: t('menu.daily.receipt'),
          fill: p.panel,
          shadow: p.panelDark,
          textColor: p.text,
          labelSize: 40,
          onClick: () => this.scene.start('Receipt', { summary } satisfies ReceiptStartData),
        });
      }
    }
    // The streak: a badge on the daily button (alive until midnight even if today is not played yet).
    if (streak.current > 0) this.addStreakBadge(cx + 410 - 20, DAILY_Y - 105, streak.current, streak.playedToday);

    // «Il tuo bancone» (streak, records, calendar) and «Il listino» (drinks to unlock), side by side.
    const extras = [
      { scene: 'Stats', label: t('menu.stats'), data: {} satisfies StatsStartData },
      { scene: 'Board', label: t('menu.board'), data: {} },
    ].filter((b) => this.scene.get(b.scene));
    extras.forEach((b, i) => {
      const w = extras.length > 1 ? 470 : 560;
      addMenuButton(this, {
        x: cx + (i - (extras.length - 1) / 2) * (w + 30),
        y: 1640,
        w,
        h: 110,
        label: b.label,
        fill: p.panel,
        shadow: p.panelDark,
        textColor: p.text,
        labelSize: 44,
        onClick: () => this.scene.start(b.scene, b.data),
      });
    });
  }

  /** A round-cornered pill "🔥 n" pinned to the top-right corner of the daily button. */
  private addStreakBadge(right: number, y: number, n: number, playedToday: boolean): void {
    const p = getContext(this).theme.palette;
    const label = this.add
      .text(0, 0, `${STREAK_EMOJI} ${n}`, { fontFamily: FONT, fontSize: '46px', fontStyle: 'bold', color: css(playedToday ? p.textLight : p.text) })
      .setOrigin(0.5);
    const w = label.width + 56;
    const h = 76;
    const g = this.add.graphics({ x: right - w / 2, y });
    g.fillStyle(darken(p.accent), 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, h / 2);
    g.fillStyle(playedToday ? p.accent : p.paper, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, p.accent, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    label.setPosition(right - w / 2, y).setDepth(1);
    this.tweens.add({ targets: [g, label], scale: { from: 0.6, to: 1 }, duration: 380, ease: 'Back.easeOut' });
  }

  /** Sound on/off, saved in storage by the audio service. */
  private addMuteToggle(x: number, y: number): void {
    const { theme, services } = getContext(this);
    const p = theme.palette;
    const muted = services.audio.isMuted;
    addMenuButton(this, {
      x,
      y,
      w: 320,
      h: 90,
      label: services.i18n.t(muted ? 'menu.sound.off' : 'menu.sound.on'),
      fill: muted ? p.panelDark : p.panel,
      shadow: darken(p.panelDark),
      textColor: p.text,
      labelSize: 36,
      onClick: () => {
        services.audio.toggleMute();
        this.scene.restart();
      },
    });
  }

  private startDaily(): void {
    const { theme, services } = getContext(this);
    const dateKey = romeDateKey();
    if (readDaily(services.storage, dateKey)) {
      this.scene.restart(); // already played (e.g. in another tab)
      return;
    }
    markDailyStarted(services.storage, dateKey);
    this.startGame({
      mode: 'daily',
      seed: dailySeed(theme.id, theme.version, dateKey),
      dateKey,
      dayNumber: dayNumber(dateKey, theme.dailyEpoch),
      streak: readStreak(services.storage, theme, dateKey).current,
    });
  }

  private startGame(data: GameStartData): void {
    this.scene.start('Game', data);
  }

  private addLangPill(lang: Lang, x: number, y: number): void {
    const { theme, services } = getContext(this);
    const p = theme.palette;
    const active = services.i18n.lang === lang;
    addMenuButton(this, {
      x,
      y,
      w: 260,
      h: 96,
      label: services.i18n.t(`lang.${lang}`),
      fill: active ? p.text : p.panel,
      shadow: active ? darken(p.text) : p.panelDark,
      textColor: active ? p.textLight : p.text,
      labelSize: 38,
      onClick: active
        ? undefined
        : () => {
            services.i18n.setLang(lang);
            this.scene.restart();
          },
    });
  }

  /** Wall stripes and the counter at the bottom, drawn once. */
  private drawRoom(): void {
    const p = getContext(this).theme.palette;
    const g = this.add.graphics();
    g.fillStyle(p.wallStripe);
    for (let x = 0; x < GAME_W; x += 120) g.fillRect(x, 0, 60, GAME_H);
    g.fillStyle(p.counterTop).fillRect(0, 1740, GAME_W, 40);
    g.fillStyle(p.counter).fillRect(0, 1780, GAME_W, GAME_H - 1780);
  }
}

function darken(color: number, f = 0.75): number {
  const r = Math.round(((color >> 16) & 0xff) * f);
  const g = Math.round(((color >> 8) & 0xff) * f);
  const b = Math.round((color & 0xff) * f);
  return (r << 16) | (g << 8) | b;
}
