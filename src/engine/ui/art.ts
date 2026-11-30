// Turns the theme's SVG files into Phaser textures. SVGs are rasterized at RASTER× their
// size so they stay crisp on high-density screens; views scale them back with setDisplaySize.

import type Phaser from 'phaser';

export const RASTER = 2;

async function loadSvg(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return img;
}

export async function loadArtTextures(
  textures: Phaser.Textures.TextureManager,
  art: Record<string, string>,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const entries = Object.entries(art);
  let done = 0;
  await Promise.all(
    entries.map(async ([key, url]) => {
      if (textures.exists(key)) return;
      const img = await loadSvg(url);
      const w = Math.max(1, Math.round((img.naturalWidth || 256) * RASTER));
      const h = Math.max(1, Math.round((img.naturalHeight || 256) * RASTER));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
      textures.addCanvas(key, canvas);
      onProgress?.(++done, entries.length);
    }),
  );
}

/** Size of an art texture in game pixels (its SVG size). */
export function artSize(textures: Phaser.Textures.TextureManager, key: string): { w: number; h: number } {
  const src = textures.get(key).getSourceImage() as HTMLCanvasElement;
  return { w: src.width / RASTER, h: src.height / RASTER };
}
