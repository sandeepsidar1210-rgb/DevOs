/**
 * A tiny typed store persisted to localStorage.
 *
 * TEMPORARY: this is the persistence layer until PostgreSQL lands in
 * Milestone 3. Data lives only in this browser, isn't synced, and the user
 * can clear it. Feature code talks to a per-feature store (e.g.
 * `projectsStore`), so swapping this for Server Actions later touches one
 * file per feature.
 *
 * Design:
 * - Shaped for React's `useSyncExternalStore` (subscribe / getSnapshot /
 *   getServerSnapshot), which is the supported way to read an external,
 *   mutable source without tearing or hydration mismatches.
 * - The server (and the first client render during hydration) sees the
 *   seed data; React then re-renders with what's in localStorage.
 * - Stored JSON is untrusted: it's validated on read, and invalid or
 *   outdated data falls back to the seed instead of crashing the page.
 * - Other tabs stay in sync through the `storage` event.
 */

/** The subset of the Web Storage API we use — lets tests pass an in-memory fake. */
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface Envelope {
  version: number;
  data: unknown;
}

export interface LocalStoreOptions<T> {
  /** localStorage key. Prefix with the app name to avoid collisions. */
  key: string;
  /** Bump when the data shape changes; older stored data is then discarded. */
  version: number;
  /** Data used when nothing valid is stored yet. */
  seed: T;
  /** Validate untrusted JSON. Return `null` when it isn't a valid `T`. */
  parse: (raw: unknown) => T | null;
  /** Injected for tests. Defaults to `window.localStorage` in the browser. */
  storage?: () => StorageLike | undefined;
}

export interface LocalStore<T> {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  /** Replace the data (or derive it from the previous value). Returns false if saving failed. */
  set: (next: T | ((prev: T) => T)) => boolean;
  /** Forget stored data and go back to the seed. */
  reset: () => void;
}

function browserStorage(): StorageLike | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    // Access can throw (e.g. storage disabled by privacy settings).
    return undefined;
  }
}

export function createLocalStore<T>({ key, version, seed, parse, storage = browserStorage }: LocalStoreOptions<T>): LocalStore<T> {
  const listeners = new Set<() => void>();
  // Cache so getSnapshot returns the *same reference* until data changes —
  // useSyncExternalStore requires this to avoid infinite re-renders.
  let cache: { value: T } | null = null;

  function read(): T {
    const raw = storage()?.getItem(key);
    if (raw == null) return seed;
    try {
      const envelope = JSON.parse(raw) as Partial<Envelope>;
      if (envelope.version !== version) return seed;
      return parse(envelope.data) ?? seed;
    } catch {
      return seed;
    }
  }

  function notify() {
    for (const l of listeners) l();
  }

  function onStorageEvent(e: StorageEvent) {
    if (e.key === key || e.key === null) {
      cache = null;
      notify();
    }
  }

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      if (listeners.size === 1 && typeof window !== "undefined") window.addEventListener("storage", onStorageEvent);
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorageEvent);
      };
    },
    getSnapshot() {
      if (!cache) cache = { value: read() };
      return cache.value;
    },
    getServerSnapshot: () => seed,
    set(next) {
      const prev = cache ? cache.value : read();
      const value = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      cache = { value };
      let saved = true;
      try {
        const s = storage();
        if (!s) throw new Error("localStorage unavailable");
        s.setItem(key, JSON.stringify({ version, data: value } satisfies Envelope));
      } catch (error) {
        // Keep the in-memory update so the UI still responds; report the failure.
        console.warn(`[local-store] Could not save "${key}"`, error);
        saved = false;
      }
      notify();
      return saved;
    },
    reset() {
      try {
        storage()?.removeItem(key);
      } catch {
        /* ignore */
      }
      cache = null;
      notify();
    },
  };
}
