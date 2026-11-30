import Phaser from 'phaser';
import { getContext } from '../context';

/** M1 placeholder: shows every art texture of the theme to prove loading works. */
export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create(): void {
    const { theme } = getContext(this);
    this.cameras.main.setBackgroundColor(theme.palette.wall);
    this.add.text(540, 60, `${theme.title} · ok`, { fontFamily: 'system-ui, sans-serif', fontSize: '56px', color: '#3b2a22' }).setOrigin(0.5, 0);
    Object.keys(theme.art).forEach((key, i) => {
      const x = 140 + (i % 4) * 270;
      const y = 260 + Math.floor(i / 4) * 230;
      const img = this.add.image(x, y, key);
      const s = Math.min(200 / img.width, 190 / img.height);
      img.setScale(s);
    });
    const box = this.add.container(540, 1800);
    box.add(this.add.text(0, 0, 'container ok', { fontFamily: 'system-ui, sans-serif', fontSize: '40px', color: '#3b2a22' }).setOrigin(0.5));
  }
}
