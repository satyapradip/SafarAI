# SafarAI — Overhaul Roadmap (Phase 0 output)

Date: 2026-10-31. Every phase ends with tests, typecheck, lint, build, browser QA at 390/768/1024/1440, a diff review and a stop for your approval. Nothing is staged or committed without your approval.

## Decisions needed before Phase 1
| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Primary navigation set | (a) keep today's set (Dashboard, Plan, Route planner, Chargers, Battery, SOS); (b) `DOCS/PAGES.md` §3.1 (Home, Trips, Plan, Chargers, AI, Profile) — needs pages that don't exist yet | (a) now, restricted to routes that exist; move to (b) as `/trips`, `/profile` ship. Keep SOS reachable in the mobile bar (safety) and record it as a PAGES.md change |
| D2 | Tablet (768–1023) navigation | collapsed 72 px icon rail · or bottom bar up to `lg` | Icon rail at `md`, full rail at `lg` (DESIGN §9 rail already supports collapsed mode) |
| D3 | Ask SafarAI placement | keep floating but reserve space on map pages · or dock into the header on `lg+` | Header entry on `lg+`, floating button only below `lg`, lifted above the bottom bar |
| D4 | Ola rendering dependency | `olamaps-web-sdk` · `maplibre-gl` + Ola style URL | `maplibre-gl` if you can confirm the style URL from the Krutrim console (documented, typed, testable); else the official SDK |
| D5 | Remove non-Ola fallbacks | OSRM (`OSRM_API_URL`), Photon, CartoDB dead helper | Remove all; failures become honest "unavailable" |
| D6 | Live verification database | local Docker Postgres/PostGIS + Redis · non-production Neon branch · none | Local Docker (needs Docker Desktop running) |
| D7 | Dependency security upgrades (Next ≥16.4.1, express stack, socket.io, zod) | now (before UI work) · later | **Now**, as a separate small slice — critical RCE advisories |
| D8 | `/routes/planner` presets | keep · move into wizard as "example routes" clearly labelled · remove | Keep until `/trips/new` covers its function (PAGES §10.2); stop opening on a preset by default |

## Phase plan
| Phase | Scope | Depends on |
|---|---|---|
| **0.5 Security slice** (proposed) | Upgrade `next` ≥16.4.1 and patched backend deps; Redis URL validation + dev-only fallback; tests | D7, B3 |
| **1 App shell completion** | See file list below | D1–D3 |
| **2 Design system adoption** | Tokens/primitives already exist (`3272c37`, `9de2dc9`). Add only missing: IconButton, Select, Tooltip, Toast, ConfirmDialog. Migrate pages to PageHeader/EmptyState/ErrorState/StatusBadge; remove `shadow-neo*`, `soft-float`, `beige`, thick borders, emoji controls; remove legacy Tailwind mappings last | 1 |
| **3 Ola Maps** | Backend `GET /places/search` (Ola adapter, Zod, timeout, provenance) and reverse geocode if documented; remove Photon/OSRM; new map renderer for stations, trip results, live trip; honest map-unavailable state | D4, D5, credentials |
| **4 Landing + dashboard** | Landing landmarks and redesign; dashboard on real data (`/auth/me`, `/vehicles`, `/trips`) | 2 |
| **5 Journey** | `/trips/new` (wizard), trip results, live trip; route planner folded in | 3 |
| **6 Discovery & intelligence** | Chargers, charger details, places, weather (hidden while UNKNOWN), battery, Copilot | 3 |
| **7 Auth, profile, vehicle, SOS** | Vehicle CRUD API + UI, onboarding, profile, emergency contacts model (new contracts — approval gate) | D6 |
| **8 E2E integration** | Live flows against the approved DB | D6 |
| **9 A11y, performance, security QA** | Screen reader, contrast, reduced motion, bundle, listener leaks | all |

## Phase 1 — exact files expected to change
Existing uncommitted app-shell files (continued, not rebuilt):
- `frontend/src/lib/navigation.ts` — nav set per D1; per-route titles map
- `frontend/src/components/shared/AppShell.tsx` — tablet rail; `inert` background hook for overlays
- `frontend/src/components/shared/Sidebar.tsx` — icon-rail mode at `md`
- `frontend/src/components/shared/MobileBottomNav.tsx` — breakpoint per D2
- `frontend/src/components/shared/Navbar.tsx` — Ask SafarAI header entry on `lg+` (D3)
- `frontend/src/components/ui/dialog.tsx` — make background `inert` while open
- `frontend/src/components/copilot/FloatingCoPilotButton.tsx` — placement per D3
- `frontend/src/app-shell.test.ts` — guards for the above
Page containers/headers (remove duplicate `max-w-*`, adopt `PageHeader` for the title row only):
- `frontend/src/app/(dashboard)/dashboard/page.tsx`, `battery/page.tsx`, `stations/page.tsx`, `sos/page.tsx`, `stations/[id]/page.tsx`
Landing landmarks (no visual redesign yet):
- `frontend/src/app/page.tsx` — `<header>`/`<main>`/`<footer>` split; bottom-bar decision
Per-route titles:
- route `layout.tsx` or `metadata` exports for `(dashboard)`, `trips`, `(auth)` groups (new small files)
Docs:
- `DOCS/PAGES.md` §3.1 / `DOCS/DESIGN.md` §9 (nav decision), `DOCS/MEMORY.md` (new DEC entry)

Out of Phase 1: visual restyling of page bodies (Phase 2+), maps (Phase 3).
