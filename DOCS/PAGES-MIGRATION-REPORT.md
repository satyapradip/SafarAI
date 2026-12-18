# SafarAI — PAGES.md Migration Report

> **Historical record.** Findings and proposed work refer to the revision reviewed below. For the current checkout use [the documentation index](README.md) and [current handoff](PHASES.md#current-handoff).


**Date:** 2026-10-07
**Status:** `DOCS/PAGES.md` was intentionally NOT generated. It remains empty (0 bytes).
**Reason:** The three page-related sources conflict on routes, navigation and product behaviour. Resolving those conflicts is a product/design decision, not a documentation-formatting task.

## 1. Sources compared

| # | Source | Version / state | Location |
|---|---|---|---|
| A | `PAGES_SPECIFICATION.md` | v2.2.0, 15 pages + global components. Currently named the "single source of truth" by `AGENTS.md` and `.agents/rules/pages-specification.md`. | repo root |
| B | Previous `DOCS/PAGES.md` | v2.0.0 route inventory (14 routes + granular specs). Emptied in the working tree; real content preserved in git HEAD and archived as `DOCS/legacy/PAGES.v2.md`. | `DOCS/legacy/` |
| C | `DOCS/DESIGN.md` §9–§29 (new master) | v3.0.0 page inventory, navigation, error/empty/offline states, provenance UI. | `DOCS/DESIGN.md` |
| D | `DOCS/ARCHITECTURE.md` §36 (new master) | "Core routes" list. | `DOCS/ARCHITECTURE.md` |

Visual tokens (azure, cyan, emerald, amber, crimson, obsidian, canvas-dark, frost, neo-shadow values) are **consistent** between A and C. The conflicts below are structural.

## 2. Route conflicts

| Concern | A `PAGES_SPECIFICATION.md` | B old `PAGES.md` | C `DESIGN.md` | D `ARCHITECTURE.md` §36 | Existing code (`frontend/src/app`) |
|---|---|---|---|---|---|
| Trip planning | `/trips/plan` | `/trips/plan` | `/trips/new` | `/trips/plan` | `/trips/plan` |
| Charger list | `/stations` | `/stations` | `/chargers` | `/stations` | `/stations` |
| Charger detail | `/stations/[id]` | `/stations/[id]` | `/chargers/[id]` | `/stations/:id` | `/stations/[id]` |
| Live trip | `/trips/[id]/live` | `/trips/[id]/live` | `/live/[tripId]` | `/trips/:id/live` | `/trips/[id]/live` |
| Post-trip | `/trips/[id]/summary` | `/trips/[id]/journal` | `/trips/[id]/journal` | `/trips/:id/journal` | `/trips/[id]/summary` |
| Trips list | not specified | `/trips` | `/trips` | `/trips` | missing |
| Route planner | `/routes/planner` | `/routes/planner` | "Route alternatives" (§14), no standalone path | `/routes/planner` | `/routes/planner` |
| Profile | not specified | `/profile` | `/profile` | `/profile` | missing |
| Slot booking | `/stations/[id]/book` | inside `/stations/[id]` | no booking page; "Reserve only if external provider confirms" (§16) | `POST /stations/:id/booking` | `/stations/[id]/book` |
| Fleet battery | `/fleet/battery` | not listed | not listed | not listed (B2B roles excluded, §30) | exists |
| Station admin | `/admin/stations` | not listed | not listed | not listed (B2B roles excluded, §30) | exists |
| SOS | `/sos` page | not listed | not a page; SOS is a Live Trip control | `/sos` API only | `/sos` page |
| Onboarding | not specified | not specified | `/onboarding` (3 steps) | not listed | missing |
| Places | not specified | not specified | `/places`, `/places/[id]` | API only | missing |
| Weather | not specified | not specified | `/weather` | API only | missing |
| Live charging session | not specified | not specified | `/charging/session/[id]` | not listed | missing |
| Expenses | drawer component | not specified | `/trips/[id]/expenses` | not listed | component only |
| Auth | `/login`, `/register` | same | same | same | same |

## 3. Behaviour and content conflicts

1. **Demo access.** A and B require a "1-Click Demo Explorer" (landing navbar, `/login`, hero "Launch Co-Pilot HUD" → `/trips/demo/live`, dashboard quick action → `/trips/demo/live`). C: "Avoid fake social-login buttons" and `DOCS/RULES.md`/`ARCHITECTURE.md` isolate demo data from production. **Decision needed:** keep a demo mode (isolated and labelled) or remove it.
2. **"Guaranteed" charging reservations.** A's landing pillar says "Guaranteed Fast-Charging Slot Reservations" and `/stations/[id]/book` issues a "Visual Pass". `ARCHITECTURE.md` §10, §38 and §52 forbid guaranteeing a reservation without provider confirmation. **Decision needed:** reword and rescope the booking page or remove it until a provider supports reservations.
3. **"Verified" and "Safe Haven" claims.** A uses verified/safe-haven badges as facts. `ARCHITECTURE.md` §15 and §52 require defined verification criteria and forbid unqualified "safe".
4. **Live HUD data mode.** A specifies a `🎮 Sim` vs `🛰️ GPS` toggle. `ARCHITECTURE.md` §18 requires a real GPS position model and forbids presenting dead-reckoned or simulated positions as GPS truth. **Decision needed:** keep Sim as an explicitly labelled dev/demo-only mode or remove it.
5. **Hardcoded sample values.** A shows fixed vehicle/charger values (for example a specific car at 78% SOC, a named charger at 60 kW, "248 km range"). These must become data-driven or clearly labelled illustrative content.
6. **Landing copy.** A: headline "DRIVE BEYOND ALL BOUNDARIES"; B: "TRAVEL BEYOND LIMITS"; C: "Plan the road. Understand the journey." with different CTAs.
7. **Mobile bottom navigation.** A (`MobileBottomNav`): Home, Plan, Stations, Battery, SOS. C §9: Home, Trips, Map, AI, Profile, and navigation is replaced by driving controls during Live Trip. `AGENTS.md` also forbids the CoPilot button colliding with `MobileBottomNav`.
8. **Desktop navigation.** C §9 sidebar (Home, Plan Trip, My Trips, Chargers, Places, Live Trip, Battery, Journal, Expenses) differs from the A/B navbar and sidebar entries.
9. **Floating CoPilot button.** A and `AGENTS.md` pin `FloatingCoPilotButton` at `fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40`. C §23 specifies a button labelled "Ask SafarAI" with a drawer but no coordinates. No conflict in position; the label and entry behaviour should be confirmed. During Live Trip, C §21 asks for a simpler UI.
10. **Page count and scope.** A defines 15 pages; C defines 29 sections including pages A never had (onboarding, places, weather, live charging session, expenses, my trips, profile).
11. **Roles.** A includes fleet and admin pages that depend on `FLEET_MANAGER` and `STATION_ADMIN`. `ARCHITECTURE.md` §30 says do not add B2B roles until required.
12. **Provenance, stale, unknown and error states.** C §8 and §28 define these. A and B do not mention them, so every A/B page spec is incomplete against the master definition of done (`ARCHITECTURE.md` §47).
13. **Device priority.** A states Mobile > Tablet > Desktop with 360–639 / 640–1023 / 1024+ breakpoints. Confirm against C §29 before copying.

## 4. Decisions required before `DOCS/PAGES.md` can be written

1. Canonical route names: keep existing (`/trips/plan`, `/stations`, `/trips/[id]/live`, `/trips/[id]/summary`) or adopt C (`/trips/new`, `/chargers`, `/live/[tripId]`, `/trips/[id]/journal`). D already agrees with the existing names except for `journal`.
2. Fate of the demo explorer and Sim toggle.
3. Fate of `/stations/[id]/book`, `/fleet/battery` and `/admin/stations`.
4. Whether SOS is a standalone page, a Live Trip control, or both.
5. Which mobile and desktop navigation model applies.
6. Which landing page copy applies.
7. Whether onboarding, places, weather, expenses and live-charging pages are in the MVP (to be settled against `DOCS/PRD.md` §7 and `DOCS/PHASES.md`).

## 5. Interim rule for agents

Until `DOCS/PAGES.md` exists:

- `DOCS/DESIGN.md` and `DOCS/ARCHITECTURE.md` win on any conflict about data truthfulness, provenance, reservation wording, SOS wording, GPS and live-data behaviour.
- `PAGES_SPECIFICATION.md` (repo root, unmoved) remains the interim reference for layout, token usage and the existing route names, but it is **not** authoritative where it conflicts with the items in section 3.
- Do not generate, rename or delete pages on the basis of either document until the decisions in section 4 are made.
