# SafarAI — Product Overhaul Baseline (Phase 0)

Date: 2026-10-31. Read-only audit: no source, config or `.env` file was changed to produce it. Companion reports in this folder:
`MAP-PROVIDER-AUDIT.md` · `FRONTEND-CONSISTENCY-AUDIT.md` · `FUNCTIONALITY-AUDIT.md` · `API-INTEGRATION-AUDIT.md` · `PRODUCTION-READINESS-AUDIT.md` · `OVERHAUL-ROADMAP.md`.
Earlier audits `SAFARAI-FULL-PRODUCT-AUDIT.md` (2026-10-26) and `CHECKPOINT-0-BASELINE.md` (2026-10-27) predate PRs #2, #3 and UI slice 1; many of their MOCK findings (stations fallback, SOS dispatch, copilot hallucination, fabricated dashboard) have since been contained. They are kept as history.

## 1. Git state
| Item | Value |
|---|---|
| Branch | `feat/ui-foundation` (no upstream configured) |
| HEAD | `9de2dc9` feat(frontend): shared UI primitives v5 and accessible overlays |
| Recent | `3272c37` tokens v5 · `dca5a64` UI slice 1 · `cdd4ea1` Phase 2 backend security (#3) |
| Staged | nothing |
| Unstaged | 27 tracked files (1 deletion: `components/copilot/ClaudeInspiredIcon.tsx`) |
| Untracked | `AUDIT/` (now 9 reports), `frontend/src/app-shell.test.ts`, `frontend/src/app/trips/layout.tsx`, `frontend/src/components/shared/AppShell.tsx`, `frontend/src/lib/navigation.ts`, `frontend/src/lib/use-last-planned-trip.ts` |
| Worktrees | `E:/SafarAI-endstate` (`57e3a47`, detached), `E:/SafarAI-verify` (`533bbd3`, detached) — preserved, untouched |
| Ignored dirs to preserve | `.kilo/`, `.playwright-mcp/` (QA scripts, screenshots), `.turbo/`, `frontend/.next/`, `backend/dist/`, `packages/types/dist/`, both `.env` files |

### Uncommitted work (user-owned, preserved)
1. **App shell** (pre-existing): `AppShell` (header, rail ≥lg, menu sheet <lg, bottom bar <md, skip link, one `<main>`), `navigation.ts`, `use-last-planned-trip.ts`, `trips/layout.tsx`, Navbar/Sidebar/MobileBottomNav rewrite, `Sheet side="left"`, `slideRight` animation, pages drop their own padding, trip pages get sticky toolbars under the header, Copilot rebranded to azure (Claude-styled icon removed).
2. **Earlier today (approved option 2)**: stations stale-response guard; `center` required on the station map; India overview instead of Mumbai in `LeafletRouteMap`; merged duplicate import in `AIAssistantDrawer`; 2 tests in `ui-slice1.test.ts`.

## 2. Actual page inventory (`frontend/src/app`)
| Route | Lines | Canonical (PAGES §10.1) | Status (FUNCTIONALITY-AUDIT) |
|---|---|---|---|
| `/` | 56 (+9 landing components) | `/` aligned | PARTIAL |
| `/login`, `/register` | 291, 329 | aligned | live UNKNOWN |
| `/dashboard` (+ `(dashboard)/` redirect) | 354 | aligned | PARTIAL |
| `/trips/plan` | 518 | → `/trips/new` | PARTIAL |
| `/trips/[id]` | 511 | aligned | PARTIAL |
| `/trips/[id]/live` | 486 | aligned | PARTIAL (honest) |
| `/trips/[id]/summary` | 43 | legacy of `/journal` | honest unavailable |
| `/trips/itinerary` | 25 | legacy redirect | — |
| `/routes/planner` | 1,447 | legacy, folds into `/trips/new` | PARTIAL, opens on Mumbai preset |
| `/stations`, `/stations/[id]`, `/stations/[id]/book` | 418, 176, 421 | → `/chargers*`; book deferred | CONFIRMED (mocked) / UNKNOWN / honest local hold |
| `/battery` | 195 | aligned | live UNKNOWN |
| `/sos` | 507 | legacy (moves into Live Trip/Profile) | CONFIRMED (mocked) |
| `/fleet/battery`, `/admin/stations`, `/admin/stations/new` | 289, 259, 250 | deferred | role-guarded |
| `/404`, not-found | 15 | aligned | CONFIRMED |
| **Missing** | — | `/onboarding`, `/trips`, `/trips/new`, `/chargers*`, `/places*`, `/weather`, `/ai`, `/profile` | UNSUPPORTED |

## 3. Headline findings
1. **Security first**: Next.js 16.3.8 has critical RCE advisories (fix ≥16.4.1); 11 more production advisories in the express/socket.io/zod chain.
2. **Redis is silently not Redis**: malformed `REDIS_URL` + all-environment in-memory fallback → logout/revocation and trip intents are per-process. Its credential was also printed during this audit; rotate it.
3. **Ola-only is not met**: OSM tiles on every map, Photon and a hand-coded list in place search (from the browser), public OSRM fallback for routing. Ola rendering needs a new dependency and a confirmed style URL.
4. **Missing MVP surfaces**: vehicle CRUD (backend and UI), onboarding, profile, My Trips UI, places, weather (no key).
5. **Design debt**: v5 tokens/primitives exist but no page uses PageHeader/EmptyState/StatusBadge; neo-brutalist/glass styling remains in ~40 files; emoji used as icons.
6. **Navigation**: works and is accessible at 390/1440; 768 has no persistent nav; nav set disagrees with PAGES §3.1; Ask SafarAI covers the station map.
7. **Honesty containment holds**: UNKNOWN states, no default location, SOS states that nothing is dispatched, local hold ≠ reservation.

## 4. Engineering gates today
backend 1,143 tests passed / 12 skipped · frontend 496 passed · types 16 files passed · typecheck clean · lint 0 errors / 4 warnings · `next build` passes.
