# Milestone 1 — Dashboard Foundation

**Status:** ✅ Complete · lint ✓ · `tsc` ✓ · `next build` ✓ (all 9 routes prerendered as static) · checked in browser at 1440px, 1024px and 375px.

## What we built

- A dark design system (tokens in `app/globals.css`).
- shadcn/ui set up, with only the primitives we use.
- An app shell: sidebar with all 8 modules, a sticky top bar, and a slide-over nav on mobile.
- A dashboard with five widgets on clearly labelled sample data.
- Honest placeholder pages for the 7 modules that aren't built yet.

## File tour

| File | What to learn from it |
| --- | --- |
| `app/globals.css` | **Tailwind v4 config lives in CSS.** `:root` defines raw tokens (OKLCH colours); `@theme inline` exposes them as utilities (`bg-card`, `text-muted-foreground`). `@custom-variant dark` makes shadcn's `dark:` classes follow the `.dark` class on `<html>`. |
| `app/layout.tsx` | Root layout: fonts via `next/font`, a metadata **title template** (`"%s · DevOS"`) so each page only sets its own title, and the global `TooltipProvider`. |
| `app/(app)/layout.tsx` | A **route group**. `(app)` doesn't appear in URLs but lets every page inside share the sidebar + top bar. Future pages that shouldn't have the shell (e.g. `/sign-in`) go outside it. |
| `app/(app)/page.tsx` | The dashboard. A **Server Component**: it `await`s data and passes plain props down. Only two widgets ship JavaScript to the browser. |
| `config/modules.ts` | Single source of truth for modules. The sidebar, breadcrumb and placeholder pages all derive from this array. |
| `components/layout/app-sidebar.tsx` | Client Component because the active link needs `usePathname()`. Reused inside the mobile `Sheet` with an `onNavigate` callback that closes it. |
| `components/layout/topbar.tsx` | Breadcrumb, a (disabled, labelled) search trigger, account menu, mobile nav. |
| `components/shared/*` | DevOS building blocks: `SectionCard`, `StatCard`, `PageHeader`, `ProgressBar`, `SampleDataBadge`, `ModulePlaceholder`. |
| `features/dashboard/types.ts` | Domain types. The future DB layer must return these shapes. |
| `features/dashboard/data/sample-data.ts` | **All** sample values, in one typed file. |
| `features/dashboard/data/get-dashboard-data.ts` | The seam between UI and data. `async` now so nothing changes when it starts querying Prisma. |
| `features/dashboard/components/coding-activity-chart.tsx` | Recharts stacked bar chart via shadcn's `ChartContainer`, which maps series to `--color-*` CSS variables. Range toggle uses local state. |
| `features/dashboard/components/todays-goals.tsx` | Checkbox list with local state; the whole row is a `<label>` so it's easy to click and accessible. |
| `lib/format.ts` | Pure date/time formatters. They take a reference date instead of calling `Date.now()` so server and client render the same output (no hydration mismatch). |

## Key concepts used

- **Server vs Client Components.** Default to server. `"use client"` only for the sidebar/topbar (pathname, sheet state), the chart (DOM + hover) and the goals list (state). Server components can render client components and pass them serialisable props, not the other way round.
- **Cache Components.** Because nothing reads cookies, headers or uncached data yet, every route is fully static. When real per-user data arrives, those widgets go inside `<Suspense>`.
- **Composition over configuration.** `SectionCard` takes `title`, `description`, `action`, `children` — each widget fills those slots instead of re-implementing card chrome.
- **Accessibility.** Real `<button>`s with `aria-pressed` for the range toggle, `role="progressbar"` with values, `aria-current="page"` on the active nav item, labelled icon buttons, a screen-reader title on the mobile sheet.

## Decisions & trade-offs

- **Dark-only for now.** Tokens are structured so a light theme is a second block of variables, not a rewrite.
- **Custom `ProgressBar` instead of shadcn's `Progress`.** Ours is a Server Component (no JS shipped) and supports colour tones. The unused shadcn version was removed.
- **Chart animation disabled.** Recharts' re-animation on range change looked choppy; instant updates fit the restrained design brief.
- **No `src/` directory**, to avoid rewriting the starter's path config.
- **`turbopack.root` set in `next.config.ts`.** A `package-lock.json` in the parent folder made Turbopack guess the wrong workspace root and warn on every build.
- **shadcn CLI hiccup:** it resolved the `@/lib/utils` alias to an unrelated npm package named `cn` and installed it. We rewrote the imports to `@/lib/utils` and uninstalled the package. Watch for this when adding components later.

## Dependencies added

| Package | Why |
| --- | --- |
| `radix-ui` | Accessible primitives behind shadcn (dropdown, sheet, tooltip, checkbox). |
| `class-variance-authority`, `clsx`, `tailwind-merge` | shadcn's styling helpers (`cn()`, variants). |
| `lucide-react` | Icons. |
| `recharts` | Charts (part of the agreed stack). |
| `tw-animate-css` (dev) | Enter/exit animations used by shadcn overlays. |

## Not done / known limits

- Goal checkboxes reset on reload (no persistence until Milestone 5).
- Search and account menu items are visibly disabled placeholders.
- No automated tests yet. A test setup (Vitest for `lib/format.ts`, Playwright smoke tests) is planned for Milestone 2.
