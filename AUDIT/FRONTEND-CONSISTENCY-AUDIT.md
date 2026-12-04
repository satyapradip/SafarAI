# SafarAI — Frontend Consistency Audit (Phase 0)

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

Date: 2026-10-31 · Branch `feat/ui-foundation` · HEAD `9de2dc9` + uncommitted app-shell work.
Method: source inspection plus the browser QA run earlier today (production build, viewports 390/768/1440, backend mocked). Nothing changed by this audit.

## 1. Current design foundation (committed)
- **Tokens v5** (`3272c37`): `frontend/src/styles/tokens.css`, mapped in `tailwind.config.ts`; fonts Outfit / Inter / JetBrains Mono via `next/font` in `app/layout.tsx`. Matches the brief's palette and type direction (DEC-057, `DOCS/DESIGN.md`).
- **Primitives v5** (`9de2dc9`): `components/ui/` — button (+ButtonLink), card, combobox, dialog (Dialog, Sheet), empty-state, field, page-header, progress, separator, skeleton, slider, status-badge, tabs.
- **Legacy v4 tokens still mapped** for transition: `shadow-neo*`, `shadow-soft-float`, `beige-*`, legacy azure shades (`tailwind.config.ts:17-36, 80`).

## 2. Findings

| # | Finding | Evidence | Impact | Severity | Recommendation |
|---|---|---|---|---|---|
| F1 | New primitives have **zero adoption**: no page or feature component imports `PageHeader`, `EmptyState` or `StatusBadge` | `grep` over `src/app`, `src/components` (excluding `components/ui`) returns nothing | Every page invents its own header, empty and status styling | High | Phase 2: migrate pages onto primitives page by page |
| F2 | Neo-brutalist / glass styling remains in ~40 files: `shadow-neo*` 57 uses, `shadow-soft-float` 48, `border-2 border-slate-900`, `font-black` everywhere, raw hex colours | Worst: `sos/page.tsx` (8 neo, 6 thick borders, 18 font-black), `login`/`register`, `routes/planner/page.tsx`, wizard steps, `HeroHorizon`, `TierPricingMatrix`; raw hex: `LostHorizonScene` (46), `LeafletRouteMap` (23), `AIAssistantDrawer` (19) | Two visual languages side by side; DEC-057 retired neo-brutalism | High | Phases 4–7, page by page; remove the legacy tokens from Tailwind last |
| F3 | Emoji used as UI icons/controls | `CorridorPlacesCard` (11), `TripExpenseTracker` (11), `StationFilterBar` (7), `StepBudgetFood` (7), `dashboard/page.tsx` (6), `StepGroupVibe` (6), `sos/page.tsx` safety list (3) | Brief and DESIGN reject emoji controls; inconsistent rendering across OSes | Medium | Replace with lucide icons during page work |
| F4 | **Landing has its own navigation architecture**: `LandingNavbar` + `LandingFooter` + its own `MobileBottomNav`; the whole page including nav and footer is wrapped in one `<main>` | `app/page.tsx:20-54` | Two nav systems; `<main>` contains `<nav>`/`<footer>` (landmark misuse); bottom bar on a marketing page | Medium | Phase 4: landing gets header/main/footer landmarks; decide whether the app bottom bar belongs on `/` |
| F5 | **768 px tablet has no persistent navigation**: rail shows ≥1024 (`lg`), bottom bar <768 (`md`); between them only the menu button | `Sidebar.tsx` (`lg:flex`), `MobileBottomNav.tsx` (`md:hidden`); QA at 768: `activeLinks: []` | Tablet users have no visible location or one-tap navigation | Medium | Phase 1: collapsed icon rail at `md`–`lg`, or keep bottom bar to `lg` |
| F6 | **Ask SafarAI button covers the station map** (bottom-right) on desktop; on mobile it sits over content above the bottom bar | QA screenshot `stations-1440-device.png`; `FloatingCoPilotButton.tsx:85` `fixed bottom-20 md:bottom-7 right-4 sm:right-7` | Hides map attribution/controls and markers | Medium | Phase 1 |
| F7 | Navigation set differs from `DOCS/PAGES.md` §3.1 | `lib/navigation.ts`: Dashboard, Plan, Route planner, (Live), Charging stations, Battery, SOS. PAGES §3.1: Home, Trips, Plan, Chargers, AI, Profile; SOS "not a primary navigation destination" | Doc and product disagree; `/trips`, `/ai`, `/profile` don't exist yet | Decision | Needs your call (see roadmap) |
| F8 | Every page has the same `<title>` | `app/layout.tsx` `metadata.title`; no per-page metadata | Screen-reader users and tabs can't tell pages apart | Medium | Phase 1/2: per-route titles |
| F9 | Two different page-width systems: shell pads non-trip pages (`AppShell` `max-w-7xl px-4…`); trip pages are full-bleed with their own `max-w-7xl` inner containers and sticky toolbars at `top-16` | `AppShell.tsx`, `trips/plan/page.tsx`, `trips/[id]/page.tsx` | Works (QA: no overflow) but header heights/spacing differ between trip and app pages | Low | Phase 1: one page-header pattern incl. sticky toolbar variant |
| F10 | Pages still carry their own `max-w-7xl mx-auto` inside the shell's container | `stations`, `dashboard`, `battery`, `sos` (`max-w-6xl`) | Redundant; SOS is narrower than siblings | Low | Phase 1 |
| F11 | Dialog/Sheet: focus trap, Escape, scroll lock, `aria-modal`, focus return all present; background is **not `inert`** | `components/ui/dialog.tsx:50-80, 99` | Some screen readers can still reach background content | Low | Phase 1: set `inert` on the app root while a layer is open |
| F12 | Map surfaces use a dark slate theme (`LeafletRouteMap` `bg-slate-950`, dark toolbars with glow shadows) inside the light app | `LeafletRouteMap.tsx:276-310` | Visual mismatch | Low | With the Ola renderer work (Phase 3) |
| F13 | `MapSkeleton` shows implementation text "LEAFLET v1.9 • POSTGIS" to users | `MapSkeleton.tsx:68` | Noise; wrong once renderer changes | Low | Phase 3 |
| F14 | Copilot drawer still uses its own dark stone palette with hard-coded hex | `AIAssistantDrawer.tsx` | Visual mismatch | Low | Phase 6 |

## 3. What is consistent and working (QA 2026-10-31, mocked backend)
- One `<main>` per app page; skip link is the first Tab stop; active state via `aria-current` (rail ≥1024, bottom bar <768).
- Menu sheet (<1024): opens, focus moves inside, Escape closes, navigating closes it.
- Rail collapse to 72 px persists across reloads.
- Live trip renders without the shell, as `DOCS/PAGES.md` §3.2 requires.
- No horizontal overflow at 390 / 768 / 1440 on `/`, `/dashboard`, `/battery`, `/routes/planner`, `/trips/plan`, `/stations`, `/sos`, `/trips/[id]`, 404.

Not yet checked: 1024 px; colour contrast measurement; reduced-motion behaviour; screen-reader pass.
