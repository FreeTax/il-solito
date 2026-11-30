import { describe, expect, it } from 'vitest';
import { createStorage, type StorageBackend } from '../src/services/storage';

function fakeBackend(): StorageBackend & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const throwing: StorageBackend = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

describe('storage', () => {
  it('namespaces keys and round-trips JSON', () => {
    const b = fakeBackend();
    const s = createStorage('ilsolito', b);
    s.set('daily', { dateKey: '2026-12-01', status: 'started' });
    expect([...b.data.keys()]).toEqual(['ilsolito:daily']);
    expect(createStorage('ilsolito', b).get('daily', null)).toEqual({ dateKey: '2026-12-01', status: 'started' });
  });
  it('returns the fallback for missing or corrupt values', () => {
    const b = fakeBackend();
    b.data.set('ilsolito:x', '{not json');
    const s = createStorage('ilsolito', b);
    expect(s.get('x', 7)).toBe(7);
    expect(s.get('missing', 'f')).toBe('f');
  });
  it('keeps working in memory when storage is blocked', () => {
    const s = createStorage('ilsolito', throwing);
    expect(s.get('lang', null)).toBeNull();
    s.set('lang', 'en');
    expect(s.get('lang', null)).toBe('en');
    s.remove('lang');
    expect(s.get('lang', null)).toBeNull();
  });
  it('works with no backend at all', () => {
    const s = createStorage('ilsolito', null);
    s.set('a', [1, 2]);
    expect(s.get('a', [])).toEqual([1, 2]);
  });
  it('remove deletes the stored value', () => {
    const b = fakeBackend();
    const s = createStorage('ilsolito', b);
    s.set('a', 1);
    s.remove('a');
    expect(b.data.size).toBe(0);
    expect(createStorage('ilsolito', b).get('a', 0)).toBe(0);
  });
});
