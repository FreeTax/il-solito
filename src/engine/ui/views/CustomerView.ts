// A customer at the counter: generic figure (body, head, face) tinted with the type's colours,
// plus the theme's parts (hair, hats, glasses...). Origin = feet (hidden behind the counter).

import Phaser from 'phaser';
import '../phaserExtras';
import type { CustomerArtDef, CustomerTypeDef } from '../../core/types';

export type Face = 'waiting' | 'happy' | 'neutral' | 'angry' | 'shocked';

export class CustomerView extends Phaser.GameObjects.Container {
  private readonly face: Phaser.GameObjects.Image;
  private readonly figure: Phaser.GameObjects.Container;
  private faceLock = 0;
  private currentFace: Face = 'waiting';

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly art: CustomerArtDef, type: CustomerTypeDef) {
    super(scene, x, y);
    const { look } = type;
    const layer = (key: string, tint?: number) => {
      const img = scene.add.image(0, 0, key).setOrigin(0.5, 1).setDisplaySize(art.width, art.height);
      if (tint !== undefined) img.setTint(tint);
      return img;
    };
    this.figure = scene.add.container(0, 0);
    this.figure.add(layer(art.body, look.outfit));
    this.figure.add(layer(art.head, look.skin));
    this.face = layer(art.faces.waiting);
    this.figure.add(this.face);
    for (const part of look.parts) {
      const tint = part.tint === 'skin' ? look.skin : part.tint === 'hair' ? look.hair : part.tint === 'outfit' ? look.outfit : undefined;
      this.figure.add(layer(part.art, tint));
    }
    this.add(this.figure);
    scene.add.existing(this);
    // Idle breathing, so a waiting customer never looks frozen.
    scene.tweens.add({ targets: this.figure, scaleY: 1.015, scaleX: 0.995, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Changes the expression. A locked face (reaction) is not overridden by mood updates. */
  setFace(face: Face, lockMs = 0): void {
    if (lockMs === 0 && this.scene.time.now < this.faceLock) return;
    if (lockMs > 0) this.faceLock = this.scene.time.now + lockMs;
    if (face === this.currentFace) return;
    this.currentFace = face;
    this.face.setTexture(this.art.faces[face]);
  }

  /** Face from the patience left, unless a reaction is showing. */
  setMood(patienceLeft: number): void {
    this.setFace(patienceLeft > 0.4 ? 'waiting' : patienceLeft > 0.15 ? 'neutral' : 'angry');
  }

  walkIn(toX: number, ms: number): void {
    this.scene.tweens.add({ targets: this, x: toX, duration: ms, ease: 'Sine.easeOut' });
    this.bob(ms);
  }

  walkOut(toX: number, ms: number, delay = 0): void {
    this.scene.tweens.add({ targets: this, x: toX, duration: ms, delay, ease: 'Sine.easeIn' });
    this.scene.time.delayedCall(delay, () => this.bob(ms));
  }

  private bob(ms: number): void {
    const steps = Math.max(2, Math.round(ms / 160));
    this.scene.tweens.add({ targets: this.figure, y: -14, duration: ms / steps / 2, yoyo: true, repeat: steps - 1, ease: 'Sine.easeInOut' });
  }

  react(face: 'happy' | 'neutral' | 'angry'): void {
    this.setFace(face, 5000);
    if (face === 'happy') {
      this.scene.tweens.add({ targets: this.figure, y: -40, duration: 160, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    } else if (face === 'angry') {
      this.scene.tweens.add({ targets: this.figure, x: 10, duration: 50, yoyo: true, repeat: 5, onComplete: () => this.figure.setX(0) });
    } else {
      this.scene.tweens.add({ targets: this.figure, angle: { from: -3, to: 3 }, duration: 200, yoyo: true, onComplete: () => this.figure.setAngle(0) });
    }
  }

  /** Brief shocked face (overflow), then back to the mood. */
  shock(): void {
    this.setFace('shocked', 1100);
    this.scene.tweens.add({ targets: this.figure, y: -24, duration: 90, yoyo: true });
  }
}
