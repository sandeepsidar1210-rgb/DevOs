import { useState } from "react";

/**
 * State for a set of dialogs that share one "target" (create / edit X / delete X).
 *
 * Why not just `useState<Target | null>`? Closing would set the target to
 * null immediately, but the dialog keeps rendering during its ~150 ms
 * fade-out, so its content would visibly flip (e.g. "Edit project" →
 * "New project", or a blank confirmation message). Here closing only flips
 * `open`; the last target stays available until a new one is opened.
 */
export function useDialogState<Target extends { type: string }>() {
  const [state, setState] = useState<{ open: boolean; target: Target | null }>({ open: false, target: null });

  return {
    /** The most recently opened target, kept while the dialog animates closed. */
    target: state.target,
    isOpen: (type: Target["type"]) => state.open && state.target?.type === type,
    open: (target: Target) => setState({ open: true, target }),
    close: () => setState((s) => ({ ...s, open: false })),
  };
}
