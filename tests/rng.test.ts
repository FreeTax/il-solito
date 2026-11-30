import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fnv1a32, mulberry32, weightedPick } from '../src/engine/core/rng';

describe('rng', () => {
  it('mulberry32 is reproducible and pinned to known values', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 5 }, a);
    expect(seqA).toEqual(Array.from({ length: 5 }, b));
    // Pinned: if this changes, every daily shift changes.
    expect(seqA.map((n) => Math.floor(n * 1e6))).toMatchSnapshot();
  });
  it('stays in [0, 1) and is roughly uniform', () => {
    const r = mulberry32(7);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) {
      const n = r();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
      buckets[Math.floor(n * 10)]++;
    }
    for (const c of buckets) expect(Math.abs(c - 2000)).toBeLessThan(250);
  });
  it('fnv1a32 known values', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
  });
  it('weightedPick never picks zero weights', () => {
    const r = mulberry32(1);
    for (let i = 0; i < 200; i++) expect(weightedPick(r, ['a', 'b', 'c'], (x) => (x === 'b' ? 0 : 1))).not.toBe('b');
  });
  it('the engine core never calls Math.random outside randomSeed()', () => {
    const dir = fileURLToPath(new URL('../src/engine/core', import.meta.url));
    for (const f of readdirSync(dir)) {
      const src = readFileSync(join(dir, f), 'utf8');
      const uses = src.match(/Math\.random\(/g)?.length ?? 0;
      expect(uses, f).toBe(f === 'rng.ts' ? 1 : 0);
    }
  });
});
