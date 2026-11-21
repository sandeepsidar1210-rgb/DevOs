import { useSyncExternalStore } from "react";
import type { LocalStore } from "@/lib/local-store";

/** Subscribe a component to a `LocalStore`. Re-renders when the data changes. */
export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}
