# MVP scope and release

This document preserves earlier readiness analysis. See the [final readiness report](../../AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md) for current release gates.

## Proposed MVP (owner to confirm)

| In scope | Documented limitation | Recommended to defer |
|---|---|---|
| Sign-in, guest planning, trip planner, trip results | Plans name no towns or venues until a places or geocoding source exists | Expenses, post-trip summary |
| Routing, energy, charging assessment | SOS records are not persisted, unless fixed first | Local station bookings |
| Day-by-day plan | Vehicles entered per trip, unless creation is added | Fleet and admin |
| Station search and details, **once sourced** | Battery health mostly Unknown | Legacy `/routes/planner` (retire) |
| Live Trip, **once verified** | Copilot without places data | |
| SOS calling | | |

## Release blockers

1. **No real charging station source.** EV trips that need charging can never receive a stop. Needs a provider decision and an adapter.
2. **Charging decision depends on an unreliable elevation service** (503 on all 3 real runs).
3. **Live Trip never verified:** migration 0003 unapplied; no database, concurrency or live-socket run.
4. **No real-backend browser verification** of the corrected planner or of Phases 7 to 10 surfaces.
5. **Ola Maps credential exposure:** revoke or rotate; separate restricted browser key.
6. **Process-memory state and per-process rate limits** in production (`DOCS/DATA-SOURCES.md` §5).

## Backlog

### P0
- Choose and integrate a real station source. *Needs approval: provider change.*
- Run the verification procedure in [06-testing-evidence.md](06-testing-evidence.md).
- Run the Phase 8 Live Trip handoff.
- Rotate the Ola credential. *Owner action.*

### P1
- Make the charging decision resilient to elevation outages. *Needs approval: provider or policy.*
- Persist SOS incidents. *Needs approval: data mapping, migration plan.*
- Decide vehicle creation: add it or document manual entry. *Needs scope approval.*
- Retire `/routes/planner`.
- Shared rate-limit store. *Needs approval: new dependency.*
- Reverse geocoding for end-of-day points. *Needs approval: new provider call; endpoint not verified.*
- Remove the assumed energy run from itineraries without conditions. *Needs approval: contract change.*
- Decide the map-provider policy (D4, D5).

### P2
- Pagination for `GET /trips`.
- Enforce the AI note place rule in code, or restrict notes further.
- Store driving conditions with the intent, so plans reopen on another device.
- Model overnight charging and multi-day SOC.
- Daylight check on arrival times.
- Tune day-planning rules with real traveler feedback.
- Decide whether `co2SavedKg`'s fixed factor (0.12 kg/km) stays. It is computed but not shown on the results page.
- Battery in navigation when no logs can exist.
- Shared query keys for `/vehicles` and `/trips`.

### P3
- Drop marketing titles ("Electric Odyssey") from generated itinerary titles.
- `next/image` warning in `CorridorPlacesCard`.
- Remove unused legacy battery components and the unused `planner` nav key.
- Line-ending normalisation.

## Release checklist

A feature is complete only when every box is true. **None of the core features meets all of these yet.**

- [ ] User workflow works end to end in a browser against a real backend
- [ ] Business logic correct
- [ ] API contracts correct
- [ ] Persistence verified where applicable
- [ ] Error and recovery paths tested
- [ ] Access controls verified
- [ ] Regression tests exist
- [ ] Test suites, typecheck and lint pass
- [ ] No known P0 or P1 defect remains in the feature
- [ ] Evidence recorded in [06-testing-evidence.md](06-testing-evidence.md)

Deployment: web and API on the same registrable domain; correct `NEXT_PUBLIC_WS_URL`; Redis required; `DEMO_MODE` off;
restricted browser map key; migrations applied through the approved plan.
