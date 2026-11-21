import { describe, expect, it, vi } from "vitest";
import { createLocalStore, type StorageLike } from "./local-store";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

const parseNumbers = (raw: unknown) => (Array.isArray(raw) && raw.every((n) => typeof n === "number") ? (raw as number[]) : null);

function makeStore(storage: StorageLike | undefined) {
  return createLocalStore<number[]>({ key: "test", version: 1, seed: [1, 2], parse: parseNumbers, storage: () => storage });
}

describe("createLocalStore", () => {
  it("returns the seed when nothing is stored", () => {
    expect(makeStore(memoryStorage()).getSnapshot()).toEqual([1, 2]);
  });

  it("persists updates and reads them back in a fresh store (simulated refresh)", () => {
    const storage = memoryStorage();
    makeStore(storage).set((prev) => [...prev, 3]);
    expect(makeStore(storage).getSnapshot()).toEqual([1, 2, 3]);
  });

  it("returns a stable reference between changes", () => {
    const store = makeStore(memoryStorage());
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const store = makeStore(memoryStorage());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.set([9]);
    unsubscribe();
    store.set([8]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("falls back to the seed for corrupt JSON, invalid data or an old version", () => {
    expect(makeStore(memoryStorage({ test: "{not json" })).getSnapshot()).toEqual([1, 2]);
    expect(makeStore(memoryStorage({ test: JSON.stringify({ version: 1, data: ["x"] }) })).getSnapshot()).toEqual([1, 2]);
    expect(makeStore(memoryStorage({ test: JSON.stringify({ version: 0, data: [5] }) })).getSnapshot()).toEqual([1, 2]);
  });

  it("keeps an empty list as a real value (deleting everything isn't 'no data')", () => {
    const storage = memoryStorage();
    makeStore(storage).set([]);
    expect(makeStore(storage).getSnapshot()).toEqual([]);
  });

  it("reset() clears storage and returns to the seed", () => {
    const storage = memoryStorage();
    const store = makeStore(storage);
    store.set([7]);
    store.reset();
    expect(store.getSnapshot()).toEqual([1, 2]);
    expect(storage.data.test).toBeUndefined();
  });

  it("still updates in memory when storage is unavailable, and reports failure", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = makeStore(undefined);
    expect(store.set([4])).toBe(false);
    expect(store.getSnapshot()).toEqual([4]);
    warn.mockRestore();
  });

  it("server snapshot is always the seed", () => {
    const storage = memoryStorage();
    const store = makeStore(storage);
    store.set([5]);
    expect(store.getServerSnapshot()).toEqual([1, 2]);
  });
});
