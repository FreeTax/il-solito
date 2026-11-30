import type Phaser from 'phaser';
import { gameEvents } from '../../core/events';

export interface MenuButtonOptions {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sub?: string;
  fill: number;
  shadow: number;
  textColor: number;
  labelSize?: number;
  /** Omit to draw a disabled (non-interactive) button. */
  onClick?: () => void;
}

export interface MenuButton {
  setSub(text: string): void;
}

export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** A big rounded button drawn with Graphics (the slim Phaser build has no Shape objects). */
export function addMenuButton(scene: Phaser.Scene, o: MenuButtonOptions): MenuButton {
  const r = Math.min(48, o.h / 2);
  const g = scene.add.graphics({ x: o.x, y: o.y });
  const draw = (pressed: boolean) => {
    const dy = pressed ? 8 : 0;
    g.clear();
    g.fillStyle(o.shadow).fillRoundedRect(-o.w / 2, -o.h / 2 + 12, o.w, o.h, r);
    g.fillStyle(o.fill).fillRoundedRect(-o.w / 2, -o.h / 2 + dy, o.w, o.h, r);
    label.setY(o.y + labelY + dy);
    sub?.setY(o.y + subY + dy);
  };

  const labelSize = o.labelSize ?? 64;
  const labelY = o.sub ? -o.h * 0.14 : 0;
  const subY = o.h * 0.24;
  const label = scene.add
    .text(o.x, o.y + labelY, o.label, { fontFamily: FONT, fontSize: `${labelSize}px`, fontStyle: 'bold', color: css(o.textColor) })
    .setOrigin(0.5);
  const sub = o.sub
    ? scene.add
        .text(o.x, o.y + subY, o.sub, {
          fontFamily: FONT,
          fontSize: `${Math.round(labelSize * 0.5)}px`,
          color: css(o.textColor),
          align: 'center',
          wordWrap: { width: o.w - 80 },
        })
        .setOrigin(0.5)
        .setAlpha(0.85)
    : undefined;
  draw(false);

  if (o.onClick) {
    const onClick = o.onClick;
    // Graphics have no size: give them a hit rectangle in local coordinates.
    const area = { x: -o.w / 2, y: -o.h / 2, w: o.w, h: o.h + 12 };
    g.setInteractive({
      hitArea: area,
      hitAreaCallback: (a: typeof area, x: number, y: number) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h,
      useHandCursor: true,
    });
    let down = false;
    g.on('pointerdown', () => {
      down = true;
      draw(true);
    });
    g.on('pointerout', () => {
      down = false;
      draw(false);
    });
    g.on('pointerup', () => {
      draw(false);
      if (down) {
        gameEvents.emit('ui:click', {});
        onClick();
      }
      down = false;
    });
  }

  return {
    setSub(text: string) {
      sub?.setText(text);
    },
  };
}
