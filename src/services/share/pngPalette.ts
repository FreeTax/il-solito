// Indexed-colour (palette) PNG encoder for the receipt image.
// Browsers encode canvas PNGs as 32-bit RGBA with fast, weak compression: the receipt (lots of
// anti-aliased text) came out around 350 KB even with a clean background. The receipt only uses a
// handful of colours plus their anti-aliasing blends, so 256 palette entries look the same on a
// phone and the file shrinks to roughly a third.

const MAX_COLORS = 256;

export interface PaletteImage {
  width: number;
  height: number;
  /** RGB triplets, at most 256 entries. */
  palette: Uint8Array;
  /** One palette index per pixel, row-major. */
  indices: Uint8Array;
}

/**
 * Reduces opaque RGBA pixels to at most 256 colours, without dithering (dithering adds noise that
 * PNG compresses badly). Popularity quantizer on a 6-6-6 histogram, fine enough to keep the
 * paper's soft edge shading: each bucket's colour is the
 * mean of its pixels, so flat areas keep their exact colour. Alpha is ignored (the receipt is opaque).
 */
export function quantize(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): PaletteImage {
  const n = width * height;
  const count = new Uint32Array(262144);
  const sumR = new Float64Array(262144);
  const sumG = new Float64Array(262144);
  const sumB = new Float64Array(262144);
  const keys = new Uint32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const k = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    keys[p] = k;
    count[k]++;
    sumR[k] += r;
    sumG[k] += g;
    sumB[k] += b;
  }
  const used: number[] = [];
  for (let k = 0; k < 262144; k++) if (count[k]) used.push(k);
  used.sort((a, b) => count[b] - count[a]);
  const chosen = used.slice(0, MAX_COLORS);
  const palette = new Uint8Array(chosen.length * 3);
  chosen.forEach((k, j) => {
    palette[j * 3] = Math.round(sumR[k] / count[k]);
    palette[j * 3 + 1] = Math.round(sumG[k] / count[k]);
    palette[j * 3 + 2] = Math.round(sumB[k] / count[k]);
  });
  // Map every bucket to its nearest palette entry (buckets in the palette map to themselves).
  const map = new Int32Array(262144).fill(-1);
  chosen.forEach((k, j) => (map[k] = j));
  const indices = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const k = keys[p];
    if (map[k] < 0) {
      const r = sumR[k] / count[k], g = sumG[k] / count[k], b = sumB[k] / count[k];
      let best = 0, bestD = Infinity;
      for (let j = 0; j < chosen.length; j++) {
        const dr = palette[j * 3] - r, dg = palette[j * 3 + 1] - g, db = palette[j * 3 + 2] - b;
        const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
        if (d < bestD) (bestD = d), (best = j);
      }
      map[k] = best;
    }
    indices[p] = map[k];
  }
  return { width, height, palette, indices };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function zlibDeflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** True where the palette encoder can run (needs CompressionStream). */
export function canEncodePalettePng(): boolean {
  return typeof CompressionStream !== 'undefined';
}

/** Encodes a palette image as an 8-bit indexed PNG (filter type 0 on every row). */
export async function encodePalettePng(img: PaletteImage): Promise<Uint8Array> {
  const { width, height, palette, indices } = img;
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    raw.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // colour type: indexed
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('PLTE', palette),
    chunk('IDAT', await zlibDeflate(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) out.set(p, o), (o += p.length);
  return out;
}
