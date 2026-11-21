import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * True on macOS/iOS. Uses `useSyncExternalStore` with a server snapshot of
 * `false`, so the server HTML and the first client render agree (no
 * hydration mismatch); React then re-renders with the real value.
 */
export function useIsMac(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false,
  );
}
