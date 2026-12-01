// Seeded pseudo-random numbers. Everything that decides a shift goes through an Rng,
// never Math.random, so the daily shift is the same on every device.

export type Rng = () => number;

/** mulberry32: tiny 32-bit PRNG, integer-only maths, identical on every JS engine. Returns [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash of a string (UTF-16 code units). */
export function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function randomInt(rng: Rng, min: number, maxInclusive: number): number {
  return min + Math.floor(rng() * (maxInclusive - min + 1));
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick: empty list');
  return items[Math.floor(rng() * items.length)];
}

/** Picks an item with probability proportional to its weight (weights ≤ 0 are never picked). */
export function weightedPick<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  let total = 0;
  for (const item of items) total += Math.max(0, weight(item));
  if (total <= 0) return pick(rng, items);
  let r = rng() * total;
  for (const item of items) {
    const w = Math.max(0, weight(item));
    if (r < w) return item;
    r -= w;
  }
  return items[items.length - 1];
}

/** Fisher-Yates shuffle in place (returns the same array). */
export function shuffle<T>(rng: Rng, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** A non-deterministic seed for free play (the only place allowed to use Math.random). */
export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}
