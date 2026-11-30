import Phaser from 'phaser';
import { validateTheme } from '../../core/validateTheme';
import { loadArtTextures } from '../art';
import { getContext } from '../context';
import { GAME_H, GAME_W } from '../layout';
import { bindI18n } from '../text';

/** Loads the theme art (Boot + Preload in one: the assets are a few small SVGs). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const { theme, services } = getContext(this);
    bindI18n(services.i18n);
    this.cameras.main.setBackgroundColor(theme.palette.background);
    if (import.meta.env.DEV) {
      const problems = validateTheme(theme);
      if (problems.length) console.warn(`Theme "${theme.id}" has problems:\n${problems.join('\n')}`);
    }
    const g = this.add.graphics();
    const drawBar = (f: number) => {
      g.clear();
      g.fillStyle(theme.palette.panelDark).fillRoundedRect(GAME_W / 2 - 300, GAME_H / 2 - 12, 600, 24, 12);
      if (f > 0) g.fillStyle(theme.palette.accent).fillRoundedRect(GAME_W / 2 - 300, GAME_H / 2 - 12, Math.max(24, 600 * f), 24, 12);
    };
    drawBar(0);
    loadArtTextures(this.textures, theme.art, (done, total) => drawBar(done / total))
      .then(() => this.scene.start(this.scene.get('Menu') ? 'Menu' : 'Game'))
      .catch((err) => console.error('Art loading failed', err));
  }
}
