import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { encodePalettePng, quantize } from '../src/services/share/pngPalette';

describe('palette PNG encoder', () => {
  it('keeps flat colours exact and writes a valid indexed PNG', async () => {
    const w = 3, h = 2;
    const colors = [[255, 253, 247], [59, 42, 34], [214, 80, 60]];
    const rgba = new Uint8Array(w * h * 4);
    for (let p = 0; p < w * h; p++) rgba.set([...colors[p % 3], 255], p * 4);
    const img = quantize(rgba, w, h);
    expect(img.palette.length).toBe(9);
    for (let p = 0; p < w * h; p++) {
      const j = img.indices[p];
      expect([...img.palette.subarray(j * 3, j * 3 + 3)]).toEqual(colors[p % 3]);
    }

    const png = await encodePalettePng(img);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer);
    expect(view.getUint32(16)).toBe(w);
    expect(view.getUint32(20)).toBe(h);
    expect(png[25]).toBe(3); // indexed colour
    // IHDR (8+25) then PLTE (12+9) then IDAT.
    const idatAt = 8 + 25 + 21;
    expect(String.fromCharCode(...png.subarray(idatAt + 4, idatAt + 8))).toBe('IDAT');
    const raw = inflateSync(png.subarray(idatAt + 8, idatAt + 8 + view.getUint32(idatAt)));
    expect([...raw]).toEqual([0, ...img.indices.subarray(0, 3), 0, ...img.indices.subarray(3)]);
  });

  it('caps the palette at 256 colours', () => {
    const w = 1024;
    const rgba = new Uint8Array(w * 4);
    for (let p = 0; p < w; p++) rgba.set([(p * 8) & 255, (p >> 5) * 8, 128, 255], p * 4);
    const img = quantize(rgba, w, 1);
    expect(img.palette.length).toBe(256 * 3);
    expect(Math.max(...img.indices)).toBeLessThan(256);
  });
});
