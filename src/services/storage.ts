// Small typed wrapper around localStorage. Keys are namespaced ("ilsolito:daily").
// Every access is in try/catch: in private mode, with blocked cookies or a full quota the
// game keeps working with an in-memory copy (lost on reload, which is acceptable).
// Three methods only, so it can later be swapped for @capacitor/preferences.

export interface KeyValueStore {
  /** The stored value, or `fallback` when missing, unreadable or not valid JSON. */
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

/** The subset of the Web Storage API we use (lets tests pass a fake). */
export type StorageBackend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultBackend(): StorageBackend | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // Some browsers throw just for reading `localStorage` when it is blocked.
  }
}

export function createStorage(namespace: string, backend: StorageBackend | null = defaultBackend()): KeyValueStore {
  const memory = new Map<string, string | null>(); // null = removed in this session
  const full = (key: string) => `${namespace}:${key}`;

  // This session's writes win (they are always in memory, even if the backend refused them).
  const read = (key: string): string | null => {
    if (memory.has(key)) return memory.get(key) ?? null;
    try {
      return backend?.getItem(full(key)) ?? null;
    } catch {
      return null;
    }
  };

  return {
    get<T>(key: string, fallback: T): T {
      const raw = read(key);
      if (raw === null) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    set<T>(key: string, value: T): void {
      const raw = JSON.stringify(value);
      memory.set(key, raw);
      try {
        backend?.setItem(full(key), raw);
      } catch {
        /* blocked or quota exceeded: the memory copy is enough for this session */
      }
    },
    remove(key: string): void {
      memory.set(key, null);
      try {
        backend?.removeItem(full(key));
      } catch {
        /* ignore */
      }
    },
  };
}
