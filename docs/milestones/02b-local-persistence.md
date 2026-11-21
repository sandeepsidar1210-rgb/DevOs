# Milestone 2b — Projects & Skills CRUD (localStorage)

**Why this exists:** a verification pass after Milestone 2 found that the Project Manager and Skill Tracker were **read-only views on sample data**. Nothing could be created, edited, deleted or saved. This step makes both modules fully functional using browser `localStorage`, as a temporary bridge until the database lands in Milestone 3.

**Status:** ✅ lint ✓ · `tsc` ✓ · 73 unit tests ✓ · `next build` ✓ · every operation tested in the browser (desktop + 375px mobile).

## Verification results

### Before (Milestone 2 as committed)

| Check | Result |
| --- | --- |
| Projects: create / edit / delete / persist / search | ❌ not implemented (only a status filter existed) |
| Skills: add / edit / delete / update levels / persist | ❌ not implemented |
| Skills: progress updates | ⚠️ computed correctly, but nothing could change |

### After (browser-tested)

| # | Check | Result | How it was verified |
| --- | --- | --- | --- |
| P1 | Create project | ✅ | Empty name → "Name is required"; duplicate "devos" → rejected; valid project with stack + tasks saved with id and timestamp; duplicate stack entry de-duplicated |
| P2 | Edit project | ✅ | Renamed, status changed via dropdown, task ticked; values prefilled; changes stored |
| P3 | Delete project | ✅ | Cancel keeps it; confirm removes it from UI **and** storage; stays deleted after reload |
| P4 | Persists after refresh | ✅ | Created/edited/deleted state survives reload; dashboard shows the same data |
| P5 | Search & filters | ✅ | Search matches name/description/stack; status counts follow the search; combined filters → empty state → "Clear filters" resets |
| — | Tick tasks from a card | ✅ | Progress bar and "All tasks done" update and persist |
| — | Delete everything / reset | ✅ | Empty list stays empty after reload; "Reset to sample data" restores samples |
| S1 | Add skill | ✅ | Duplicate rejected; new skill lands in its category; all stats recompute |
| S2 | Edit & delete skill | ✅ | Prefilled edit, rename + target change saved; delete with confirmation |
| S3 | Update proficiency | ✅ | Clicking a level segment sets the level (raising and lowering) |
| S4 | Learning progress updates | ✅ | "At target", "Progress to targets", average, per-category % and "Focus next" all recalculated — checked against hand-computed values |
| S5 | Persists after refresh | ✅ | Renamed skill, changed level and deletion all survive reload |
| — | Tampered storage | ✅ | Invalid JSON / invalid records fall back to sample data without crashing; injected HTML is never rendered |

## What was built

| File | Purpose |
| --- | --- |
| `lib/local-store.ts` | Generic typed store on localStorage, shaped for `useSyncExternalStore`. Versioned envelope `{ version, data }`, validation on read, cross-tab sync via the `storage` event, graceful failure when storage is unavailable. |
| `lib/guards.ts` | Small runtime type guards (`isRecord`, `isOneOf`, `parseArray`…) for validating untrusted data. |
| `hooks/use-local-store.ts`, `hooks/use-hydrated.ts`, `hooks/use-today.ts` | Subscribe to a store; know when hydration is done; real "today" for relative dates without hydration mismatches. |
| `features/projects/lib/validation.ts`, `mutations.ts` | Form validation, storage parsing, and pure create/update/delete/toggle/search functions. |
| `features/projects/store/projects-store.ts` | The projects store + `projectActions` + `useProjects()`. **The only file that changes when Milestone 3 swaps in the database.** |
| `features/projects/components/project-manager.tsx`, `project-form-dialog.tsx` | The UI: search, status filter, cards with menus, create/edit dialog with a task editor, delete/reset confirmations. |
| `features/skills/lib/validation.ts`, `skills.ts` | Skill validation/parsing, pure mutations, `targetProgress()` and `averageLevel()`. |
| `features/skills/store/skills-store.ts` | Skills store + `skillActions` + `useSkills()`. |
| `features/skills/components/skill-tracker.tsx`, `skill-form-dialog.tsx`, `level-picker.tsx` | The UI, including clickable level segments. |
| `components/shared/form-field.tsx`, `confirm-dialog.tsx`, `local-data-badge.tsx` | Reusable form field (label + error + a11y wiring), "are you sure?" dialog, and a "Saved in this browser" badge. |
| `components/ui/{label,select,textarea,skeleton}.tsx` | shadcn primitives the forms need. |

The dashboard's **Active projects** card and **Recent projects** list now read the same store, so a project created on `/projects` appears on `/` too.

## Key concepts

- **`useSyncExternalStore`** is React's API for reading a mutable source that lives outside React (localStorage, a WebSocket…). It needs a stable snapshot (we cache it) and a separate server snapshot (the sample seed), which is what keeps server HTML and hydration consistent.
- **No flash of wrong data.** The server can't read localStorage, so on first load the page would briefly show sample data before switching to yours. Widgets show a skeleton until `useHydrated()` is true instead.
- **Treat storage as untrusted input.** Anyone can edit localStorage in DevTools. Every read is validated; invalid data is discarded rather than crashing the page.
- **Validation is shared, pure and tested.** The same `validateProject`/`validateSkill` functions will run inside Server Actions in Milestone 5 (client validation is for UX, server validation is for security).
- **One dialog state**, a discriminated union (`{ type: "edit"; project } | { type: "delete"; project } | …`), instead of several booleans that could contradict each other.

## Remaining limitations (by design, until Milestone 3+)

- **Per-browser only:** data doesn't sync across devices or browsers, and clearing site data erases it. There's no export/backup.
- **No undo** after delete (there is a confirmation step).
- **No accounts:** everyone using this browser shares the same data.
- **Timestamps use UTC days** for "Updated today / 3d ago"; around local midnight the label can be off by a day. Proper time-zone handling is planned (see ARCHITECTURE §9).
- **Other modules unchanged:** DSA, Internships and Reports remain read-only sample data; dashboard goals still reset on reload.
- **Project tasks** can be ticked from a card but only *unticked* or reordered in the edit dialog; no drag-and-drop ordering.
- **No search/filter on the Skills page** (not required yet; categories group the list).
- **No automated browser (E2E) tests.** The Playwright MCP plugin failed to connect this session and Playwright isn't a project dependency, so browser testing was done manually in the built-in browser. Adding Playwright smoke tests is planned with auth in Milestone 4.

## Testing note (for future sessions)

When the browser pane is hidden it doesn't run animation frames, so Radix dropdowns and dialogs can't finish their close animation. The page then keeps `pointer-events: none` and later clicks are swallowed. This doesn't affect real users. When testing in a hidden pane, take a screenshot after each open or close to advance frames, and click by element ref, not coordinates.
