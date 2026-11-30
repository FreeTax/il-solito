import Phaser from 'phaser';
import { dailySeed, dayNumber, msUntilRomeMidnight, romeDateKey } from '../../core/daily';
import { randomSeed } from '../../core/rng';
import type { Lang } from '../../core/types';
import { markDailyStarted, readDaily } from '../../../services/dailyRecord';
import { LANGS } from '../../../services/i18n';
import { getContext } from '../context';
import { formatCountdown } from '../formatCountdown';
import { GAME_H, GAME_W } from '../layout';
import type { GameStartData, ReceiptStartData } from '../sceneData';
import { addMenuButton, css } from '../views/MenuButton';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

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
      const img = this.add.image(cx, 520, heroArt);
      img.setScale(Math.min(300 / img.width, 260 / img.height));
    }
    this.add
      .text(cx, 760, theme.title, { fontFamily: FONT, fontSize: '150px', fontStyle: 'bold', color: css(p.text) })
      .setOrigin(0.5);
    this.add
      .text(cx, 870, t('menu.tagline'), {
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
      y: 1120,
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
    if (!record) {
      addMenuButton(this, {
        x: cx,
        y: 1400,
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
        y: 1400,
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
          y: 1600,
          w: 560,
          h: 120,
          label: t('menu.daily.receipt'),
          fill: p.panel,
          shadow: p.panelDark,
          textColor: p.text,
          labelSize: 44,
          onClick: () => this.scene.start('Receipt', { summary } satisfies ReceiptStartData),
        });
      }
    }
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
