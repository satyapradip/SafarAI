# Final main integration manifest

The source branch is `feat/ui-foundation`. Its original tip is preserved as `backup/final-master-baseline-2026-12-04`. The planned main update uses an isolated checkout and a fast-forward. The two baseline main refs and the original working-tree inventory are in the [change reconciliation](FINAL-CHANGE-RECONCILIATION.md).

The original worktree held 266 paths. The candidate reconciled 182 through commits. One tracked file matched the original Git contents after line-ending normalization. At integration, 83 paths were untracked and the index was empty. The retention list below records that checkpoint. Later archive commits may include some of those reports.

## New commits

| Commit | Subject |
| --- | --- |
| `2b01c3abd3b8afc808f370ce0eecda7c09908a9a` | fix(backend): finish owned release workflows and patch runtime dependencies |
| `36964d5061ba73c67b0c2205e0eb23ac21be2ea5` | feat(frontend): finish the beige and deep-blue release design |
| `eb4b2f3617c047d2263f1de38c429e410a4f5a5a` | docs(release): record offline validation and main integration |
| `7bfb6f474df3a5469d5f7b9c681d5fe181449e1e` | test(frontend): verify the committed landing artwork |
| Commit containing this revision | fix(frontend): preserve contrast on primary actions |

This file is part of the release documentation commit, so its hash is resolved from Git. Compare the local and remote SHA after integration.

```powershell
git log --all --format="%H %s" --fixed-strings --grep="fix(frontend): preserve contrast on primary actions"
git rev-parse refs/heads/main refs/heads/feat/ui-foundation
git ls-remote --symref origin HEAD refs/heads/main
```

## Existing feature commits in the candidate range

| Commit | Subject |
| --- | --- |
| `dca5a64bf24fb6bade4caab61f2c93ee08aa43c3` | feat(frontend): UI slice 1 — truthful place selection, navigation and opt-in location |
| `3272c374de1832c9017eb56eed18b275a8af1098` | feat(frontend): design tokens v5 — tokens.css, Tailwind mapping, next/font |
| `9de2dc97b6bd347dc9d1e0da5f00a11e55b66029` | feat(frontend): shared UI primitives v5 and accessible overlays |
| `b00ae8e60849471b90471ef2f50fde9ba14ef5de` | fix(security): patch dependency advisories, fail closed on Redis, add readiness probe |
| `7a7a85511563d92495701c9f124ea23387f8bc42` | feat(frontend): app shell completion — tablet rail, Copilot placement, landmarks (DEC-059) |
| `a4fe16b045aef5758af25c2eb425e11511a1e519` | fix(backend): stabilize trip planning geometry and timeline |
| `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | fix(backend): preserve exact distance boundaries in trip planning |
| `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0` | feat(types): shared contract schemas for itinerary, station, trip, and live-trip |
| `55e8895482a2321b8f556def782da21d9cb89846` | fix(backend): enforce reliable routing and elevation handling |
| `c37bb072b9d290068afd7134386b48e8fcc4c127` | fix(backend): enforce deterministic itinerary narrative boundary |
| `562abc458f1bf4ca2bd8e0813e8607407ec1732a` | fix(backend): integrate reliable trip planning orchestration |
| `7d8573ce0b5fd0b55c57af33fe4a11b9e46be609` | fix(db): add live trip schema migration 0003 and safety invariants |
| `1cd116de1625db2b61158ac99af9f833bb4a828f` | feat(backend): integrate phase 8 live trip lifecycle, location privacy and socket security |
| `3e4d64257a9ebe8a0d8de63fe50139888838bae8` | fix(backend): align SOS helplines with verified emergency policy |
| `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` | fix(backend): harden charging station discovery reliability |
| `29ca29c6cd1fc0f3f2ec748d80358cae1090fe9b` | chore(repo): update gitignore, npmrc and upgrade frontend to react 19 |
| `d041d1251297187616aca1a5b07af46513eab0b1` | test(backend): align station list assertions and DEC-072 ev input tests |
| `5cba2071c32f4f7f6230eee74b1cc381dd25da5a` | docs(audit): record SafarAI handoff and release gaps |
| `e52328a4b916fe5eaae623c436c8ab977e4175a1` | fix(booking): enforce station capacity invariant |
| `4c54451ba71ff9eae8cc4b5114d804778f9dd84d` | feat(account): add owner-scoped setup writes |
| `87052d60093b47cdb7ab5a774a58c60908df2f09` | fix(auth): isolate account requests and query cache |
| `b74e32c63fc2215f6033427a33784ec825a245e2` | fix(trips): persist trip logs and odometer updates atomically |
| `70346964d51e3079455a426e4e1b20f54714b9ad` | fix(validation): reject invalid geographic and numeric inputs |
| `7d2d63c92fe23a664ee391514493c1be8267a218` | fix(runtime): bound shutdown and weather caching |
| `5c652f11599a991e55ebcb975b352db6d9c96a1c` | docs(audit): record Phase 2 backend hardening and release gates |
| `eaeae676211c1cb9dab7556a594db30227960757` | fix(booking): evaluate simultaneous hold capacity |
| `21d9424a9c81e01e8e4e35321ffee110b4df358a` | feat(charging): add a bounded OCM directory worker |

The cumulative path list for the existing commits is reproducible with `git diff --name-status cdd4ea1203d4c4d7ac025bfe2fccbe269b6918e7 21d9424a9c81e01e8e4e35321ffee110b4df358a`. Per-commit path lists are available using `git diff-tree --no-commit-id --name-status -r <commit>`.

## Exact new commit paths

| Change | Path | Commit |
| --- | --- | --- |
| A | `AUDIT/FINAL-BACKEND-VERIFICATION.md` | release docs |
| A | `AUDIT/FINAL-CHANGE-RECONCILIATION.md` | release docs |
| A | `AUDIT/FINAL-FRONTEND-REDESIGN-REPORT.md` | release docs |
| A | `AUDIT/FINAL-MAIN-INTEGRATION-MANIFEST.md` | release docs |
| A | `AUDIT/FINAL-PRIVACY-ACCESSIBILITY-REPORT.md` | release docs |
| A | `AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md` | release docs |
| A | `AUDIT/FINAL-TEST-EVIDENCE.md` | release docs |
| M | `AUDIT/MASTER-RELEASE-EXECUTION-LOG.md` | release docs |
| A | `AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md` | release docs |
| A | `AUDIT/PHASE-3-CHANGE-RECONCILIATION.md` | release docs |
| M | `backend/package.json` | 2b01c3abd3b8 |
| A | `backend/prisma/migrations/0005_private_incidents_live_odometer/migration.sql` | 2b01c3abd3b8 |
| A | `backend/prisma/migrations/0006_trip_records_and_privacy/migration.sql` | 2b01c3abd3b8 |
| M | `backend/prisma/schema.prisma` | 2b01c3abd3b8 |
| M | `backend/src/api-integration.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/controllers/auth.controller.ts` | 2b01c3abd3b8 |
| M | `backend/src/controllers/copilot.controller.ts` | 2b01c3abd3b8 |
| M | `backend/src/controllers/expense.controller.ts` | 2b01c3abd3b8 |
| M | `backend/src/controllers/itinerary.controller.ts` | 2b01c3abd3b8 |
| M | `backend/src/controllers/sos.controller.ts` | 2b01c3abd3b8 |
| M | `backend/src/controllers/trip.controller.ts` | 2b01c3abd3b8 |
| M | `backend/src/db/__fixtures__/fake-redis.ts` | 2b01c3abd3b8 |
| A | `backend/src/db/__fixtures__/fake-sos-prisma.ts` | 2b01c3abd3b8 |
| M | `backend/src/db/redis.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/db/redis.ts` | 2b01c3abd3b8 |
| M | `backend/src/db/target-guard.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/db/target-guard.ts` | 2b01c3abd3b8 |
| M | `backend/src/domain/analytics/carbon-analytics.truth.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/domain/copilot/sos.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/index.ts` | 2b01c3abd3b8 |
| M | `backend/src/middleware/logging.privacy.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/middleware/rate-limit.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/realtime/socket-auth.ts` | 2b01c3abd3b8 |
| M | `backend/src/realtime/socket.security.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/repositories/station.repository.integration.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/account-writes.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/auth.routes.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/auth.security.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/live-trip.routes.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/r1e-validation.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/sos.logging.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/sos.ownership.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/trip-route.ownership.test.ts` | 2b01c3abd3b8 |
| M | `backend/src/routes/trip.routes.ts` | 2b01c3abd3b8 |
| M | `backend/src/services/auth.service.ts` | 2b01c3abd3b8 |
| M | `backend/src/services/carbon-analytics.service.ts` | 2b01c3abd3b8 |
| M | `backend/src/services/expense.service.ts` | 2b01c3abd3b8 |
| M | `backend/src/services/live-trip.service.ts` | 2b01c3abd3b8 |
| M | `backend/src/services/sos.service.ts` | 2b01c3abd3b8 |
| M | `backend/src/services/trip.service.ts` | 2b01c3abd3b8 |
| M | `DOCS/ARCHITECTURE.md` | release docs |
| M | `DOCS/DATA-SOURCES.md` | release docs |
| M | `DOCS/DESIGN.md` | release docs |
| A | `DOCS/ENGINEERING/01-system-architecture.md` | release docs |
| A | `DOCS/ENGINEERING/02-api-contracts.md` | release docs |
| A | `DOCS/ENGINEERING/03-trip-planning.md` | release docs |
| A | `DOCS/ENGINEERING/04-feature-dossiers.md` | release docs |
| A | `DOCS/ENGINEERING/05-failure-and-security.md` | release docs |
| A | `DOCS/ENGINEERING/06-testing-evidence.md` | release docs |
| A | `DOCS/ENGINEERING/07-mvp-and-release.md` | release docs |
| A | `DOCS/ENGINEERING/README.md` | release docs |
| M | `DOCS/MEMORY.md` | release docs |
| M | `DOCS/PAGES.md` | release docs |
| M | `frontend/AGENTS.md` | 36964d5061ba |
| M | `frontend/next.config.mjs` | 36964d5061ba |
| M | `frontend/package.json` | 2b01c3abd3b8 |
| M | `frontend/src/app-shell.test.ts` | 36964d5061ba |
| M | `frontend/src/app/(auth)/login/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(auth)/register/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/admin/stations/new/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/admin/stations/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/battery/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/dashboard/loading.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/dashboard/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/fleet/battery/page.tsx` | 36964d5061ba |
| D | `frontend/src/app/(dashboard)/page.tsx` | 36964d5061ba |
| A | `frontend/src/app/(dashboard)/profile/layout.tsx` | 36964d5061ba |
| A | `frontend/src/app/(dashboard)/profile/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/routes/planner/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/sos/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/stations/[id]/book/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/stations/loading.tsx` | 36964d5061ba |
| M | `frontend/src/app/(dashboard)/stations/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/globals.css` | 36964d5061ba |
| M | `frontend/src/app/layout.tsx` | 36964d5061ba |
| M | `frontend/src/app/not-found.tsx` | 36964d5061ba |
| M | `frontend/src/app/page.tsx` | 36964d5061ba |
| A | `frontend/src/app/privacy/page.tsx` | 36964d5061ba |
| A | `frontend/src/app/terms/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/[id]/layout.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/[id]/live/layout.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/[id]/live/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/[id]/loading.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/[id]/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/[id]/summary/page.tsx` | 36964d5061ba |
| A | `frontend/src/app/trips/page.tsx` | 36964d5061ba |
| M | `frontend/src/app/trips/plan/page.tsx` | 36964d5061ba |
| A | `frontend/src/assets/ev-road-hero.webp` | 36964d5061ba |
| A | `frontend/src/assets/fonts/instrument-serif-latin-400-italic.woff2` | 36964d5061ba |
| A | `frontend/src/assets/fonts/instrument-serif-OFL.txt` | 36964d5061ba |
| A | `frontend/src/assets/fonts/inter-latin-wght-normal.woff2` | 36964d5061ba |
| A | `frontend/src/assets/fonts/inter-OFL.txt` | 36964d5061ba |
| A | `frontend/src/assets/fonts/space-grotesk-latin-wght-normal.woff2` | 36964d5061ba |
| A | `frontend/src/assets/fonts/space-grotesk-OFL.txt` | 36964d5061ba |
| A | `frontend/src/components/account/AccountLoadError.tsx` | 36964d5061ba |
| A | `frontend/src/components/auth/AuthShell.tsx` | 36964d5061ba |
| A | `frontend/src/components/auth/RequireAuth.tsx` | 36964d5061ba |
| M | `frontend/src/components/battery/AiBatteryCoach.tsx` | 36964d5061ba |
| A | `frontend/src/components/battery/BatteryPanels.tsx` | 36964d5061ba |
| M | `frontend/src/components/battery/DcfcSimulator.tsx` | 36964d5061ba |
| M | `frontend/src/components/battery/DegradationBreakdownCards.tsx` | 36964d5061ba |
| M | `frontend/src/components/battery/SohCircularGauge.tsx` | 36964d5061ba |
| M | `frontend/src/components/battery/SohDegradationChart.tsx` | 36964d5061ba |
| M | `frontend/src/components/copilot/CoPilotTurnByTurn.tsx` | 36964d5061ba |
| M | `frontend/src/components/copilot/QuickSOSButton.tsx` | 36964d5061ba |
| M | `frontend/src/components/copilot/TripExpenseTracker.tsx` | 36964d5061ba |
| A | `frontend/src/components/dashboard/JourneyCard.tsx` | 36964d5061ba |
| A | `frontend/src/components/dashboard/QuickActions.tsx` | 36964d5061ba |
| A | `frontend/src/components/dashboard/RecentTrips.tsx` | 36964d5061ba |
| A | `frontend/src/components/dashboard/VehicleCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/error/NotFoundView.tsx` | 36964d5061ba |
| D | `frontend/src/components/itinerary/DayTimeline.tsx` | 36964d5061ba |
| D | `frontend/src/components/itinerary/ItineraryItemCard.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/FeaturePillars.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/FloatingTravelConsole.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/HeroHorizon.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/HowItWorksFlow.tsx` | 36964d5061ba |
| A | `frontend/src/components/landing/JourneyStarter.tsx` | 36964d5061ba |
| M | `frontend/src/components/landing/LandingFooter.tsx` | 36964d5061ba |
| A | `frontend/src/components/landing/LandingHeader.tsx` | 36964d5061ba |
| A | `frontend/src/components/landing/LandingHero.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/LandingNavbar.tsx` | 36964d5061ba |
| A | `frontend/src/components/landing/LandingSections.tsx` | 36964d5061ba |
| A | `frontend/src/components/landing/PolicyLayout.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/StatsAndTestimonials.tsx` | 36964d5061ba |
| D | `frontend/src/components/landing/TierPricingMatrix.tsx` | 36964d5061ba |
| M | `frontend/src/components/map/LeafletRouteMap.tsx` | 36964d5061ba |
| M | `frontend/src/components/map/StationLocatorMap.tsx` | 36964d5061ba |
| A | `frontend/src/components/planner/PlannerParts.tsx` | 36964d5061ba |
| A | `frontend/src/components/planner/PlannerSummary.tsx` | 36964d5061ba |
| A | `frontend/src/components/profile/AccountDataPanel.tsx` | 36964d5061ba |
| A | `frontend/src/components/profile/AccountSetupForms.tsx` | 36964d5061ba |
| A | `frontend/src/components/profile/VehicleList.tsx` | 36964d5061ba |
| M | `frontend/src/components/route/ChargingPlanCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/route/ChargingRecommendationCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/route/CorridorPlacesCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/route/ElevationSocChart.tsx` | 36964d5061ba |
| M | `frontend/src/components/route/EnergyBreakdownCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/safety/SafetyRadarBadge.tsx` | 36964d5061ba |
| M | `frontend/src/components/shared/AppShell.tsx` | 36964d5061ba |
| A | `frontend/src/components/shared/Brand.tsx` | 36964d5061ba |
| A | `frontend/src/components/shared/ConnectionNotice.tsx` | 36964d5061ba |
| M | `frontend/src/components/shared/ErrorBoundary.tsx` | 36964d5061ba |
| M | `frontend/src/components/shared/MobileBottomNav.tsx` | 36964d5061ba |
| M | `frontend/src/components/shared/Navbar.tsx` | 36964d5061ba |
| D | `frontend/src/components/shared/RoleBadge.tsx` | 36964d5061ba |
| M | `frontend/src/components/shared/Sidebar.tsx` | 36964d5061ba |
| M | `frontend/src/components/station/StationCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/station/StationFilterBar.tsx` | 36964d5061ba |
| A | `frontend/src/components/trip/ConditionsForm.tsx` | 36964d5061ba |
| A | `frontend/src/components/trip/ItinerarySection.tsx` | 36964d5061ba |
| A | `frontend/src/components/trips/TripHistory.tsx` | 36964d5061ba |
| A | `frontend/src/components/trips/TripRecords.tsx` | 36964d5061ba |
| A | `frontend/src/components/ui/badge.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/button.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/field.tsx` | 36964d5061ba |
| A | `frontend/src/components/ui/loading-state.tsx` | 36964d5061ba |
| A | `frontend/src/components/ui/notice.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/page-header.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/progress.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/separator.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/AdminTableSkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/BatteryDashboardSkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/FleetBatterySkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/RoutePlannerSkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/StationBookingSkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/StationCardSkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/StationDetailSkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/skeletons/TripItinerarySkeleton.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/slider.tsx` | 36964d5061ba |
| M | `frontend/src/components/ui/tabs.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/EVParamSelector.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/ModeSelectorCard.tsx` | 36964d5061ba |
| M | `frontend/src/components/wizard/PlaceSearchField.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/StepBudgetFood.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/StepDates.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/StepGroupVibe.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/StepRoute.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/TouristParamSelector.tsx` | 36964d5061ba |
| D | `frontend/src/components/wizard/WizardSummaryCard.tsx` | 36964d5061ba |
| M | `frontend/src/design-tokens.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/account-errors.ts` | 36964d5061ba |
| M | `frontend/src/lib/api-client.errors.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/auth-routes.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/auth-routes.ts` | 36964d5061ba |
| A | `frontend/src/lib/auth-validation.ts` | 36964d5061ba |
| A | `frontend/src/lib/battery-view.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/battery-view.ts` | 36964d5061ba |
| A | `frontend/src/lib/connection-notice.ts` | 36964d5061ba |
| M | `frontend/src/lib/corridor-sources.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/dashboard.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/dashboard.ts` | 36964d5061ba |
| M | `frontend/src/lib/emergency.sign-in.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/emergency.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/emergency.ts` | 36964d5061ba |
| M | `frontend/src/lib/ev-inputs.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/geocoding.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/geocoding.ts` | 36964d5061ba |
| M | `frontend/src/lib/live-trip.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/live-trip.ts` | 36964d5061ba |
| M | `frontend/src/lib/navigation.ts` | 36964d5061ba |
| A | `frontend/src/lib/profile.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/profile.ts` | 36964d5061ba |
| A | `frontend/src/lib/query-retry.ts` | 36964d5061ba |
| A | `frontend/src/lib/realtime-session.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/realtime-session.ts` | 36964d5061ba |
| A | `frontend/src/lib/realtime.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/realtime.ts` | 36964d5061ba |
| A | `frontend/src/lib/station-display.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/station-display.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-history.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-history.ts` | 36964d5061ba |
| M | `frontend/src/lib/trip-navigation.test.ts` | 36964d5061ba |
| M | `frontend/src/lib/trip-navigation.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-plan.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-plan.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-planner-form.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-planner-form.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-results.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-results.ts` | 36964d5061ba |
| M | `frontend/src/lib/trip-session.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-viability.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/trip-viability.ts` | 36964d5061ba |
| A | `frontend/src/lib/use-geolocation-permission.ts` | 36964d5061ba |
| A | `frontend/src/lib/use-stored-plan-session.ts` | 36964d5061ba |
| A | `frontend/src/lib/use-trip-room.ts` | 36964d5061ba |
| A | `frontend/src/lib/vehicles.test.ts` | 36964d5061ba |
| A | `frontend/src/lib/vehicles.ts` | 36964d5061ba |
| M | `frontend/src/phase1-truth.test.ts` | 36964d5061ba |
| A | `frontend/src/phase10-public.test.ts` | 36964d5061ba |
| A | `frontend/src/phase9-account.test.ts` | 36964d5061ba |
| M | `frontend/src/providers/QueryProvider.tsx` | 36964d5061ba |
| M | `frontend/src/providers/SocketProvider.tsx` | 36964d5061ba |
| M | `frontend/src/r0-containment.test.ts` | 36964d5061ba |
| A | `frontend/src/rebuild-slice1.test.ts` | 36964d5061ba |
| M | `frontend/src/release-audit.test.ts` | 36964d5061ba |
| A | `frontend/src/root-route-collision.test.ts` | 36964d5061ba |
| A | `frontend/src/stations-phase.test.ts` | 36964d5061ba |
| M | `frontend/src/styles/tokens.css` | 36964d5061ba |
| M | `frontend/src/ui-primitives.test.ts` | 36964d5061ba |
| M | `frontend/src/ui-slice1.test.ts` | 36964d5061ba |
| M | `frontend/tailwind.config.ts` | 36964d5061ba |
| M | `packages/types/package.json` | 2b01c3abd3b8 |
| M | `packages/types/src/__tests__/request-list-limits.test.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/__tests__/trip-plan.test.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/analytics/index.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/enums.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/expense/index.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/plan/currency.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/plan/trip-plan.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/provenance/index.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/station/index.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/tourism/index.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/trip/index.ts` | 2b01c3abd3b8 |
| M | `packages/types/src/user/index.ts` | 2b01c3abd3b8 |
| M | `pnpm-lock.yaml` | 2b01c3abd3b8 |
| M | `pnpm-workspace.yaml` | 2b01c3abd3b8 |

## CI follow-up paths

| Change | Path |
| --- | --- |
| M | `AUDIT/FINAL-MAIN-INTEGRATION-MANIFEST.md` |
| M | `AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md` |
| M | `AUDIT/FINAL-TEST-EVIDENCE.md` |
| M | `frontend/src/phase10-public.test.ts` |
| M | `frontend/src/r0-containment.test.ts` |

## Button contrast follow-up paths

| Change | Path |
| --- | --- |
| M | `AUDIT/FINAL-MAIN-INTEGRATION-MANIFEST.md` |
| M | `AUDIT/FINAL-PRIVACY-ACCESSIBILITY-REPORT.md` |
| M | `frontend/src/app-shell.test.ts` |
| M | `frontend/src/app/(dashboard)/routes/planner/page.tsx` |
| M | `frontend/src/app/(dashboard)/stations/page.tsx` |
| M | `frontend/src/components/copilot/AIAssistantDrawer.tsx` |
| M | `frontend/src/components/copilot/FloatingCoPilotButton.tsx` |
| M | `frontend/src/components/error/NotFoundView.tsx` |
| M | `frontend/src/components/landing/JourneyStarter.tsx` |

## Original paths matching the baseline after normalization

- `backend/src/services/route.service.ts`

## Original paths retained in the feature workspace

| Path | Disposition |
| --- | --- |
| `AUDIT/API-INTEGRATION-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/CHECKPOINT-0-BASELINE.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/FUNCTIONALITY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/LIVE-TRIP-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/MAP-PROVIDER-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/OVERHAUL-ROADMAP.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-1-POST-FIX-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-1-STATION-AUTHORIZATION-CORRECTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-3-BOOKING-CONCURRENCY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-3A-POST-IMPLEMENTATION-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PHASE-A-SLICE-3B-CAPACITY-INVARIANT-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/PRODUCTION-READINESS-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3-AI-NARRATIVE-INTEGRITY-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.1-NARRATIVE-BOUNDARY-HARDENING.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.2-INDEPENDENT-VERIFICATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.3-NARRATIVE-BOUNDARY-FINAL-HARDENING.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.4-INDEPENDENT-FINAL-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.7-DEF-10-CORRECTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.3.8-DEF-10-INDEPENDENT-VERIFICATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.1-INDEPENDENT-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.2-INDEPENDENT-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.2-OLA-MAPS-ONLY-ROUTING.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.3-ELEVATION-RELIABILITY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.3-INDEPENDENT-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.4.4-END-TO-END-VERIFICATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.1-COMMIT-PLAN-VERIFICATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.10-G4-COMMIT-EXECUTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.11-G5-READINESS-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.12-G5A-COMMIT-EXECUTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.13-G6-INTEGRATION-AND-COMMIT-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.14-G3-MIGRATION-INTEGRITY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.15-G3-FINAL-COMMIT-PREPARATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.16-G3-COMMIT-EXECUTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.17-POSTGRES-ENVIRONMENT-DISCOVERY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.18-LIVE-TRIP-INTEGRATION-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.19-POST-PHASE-8-RECONCILIATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.2-FRONTEND-REGRESSION-FIX.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.20-SOS-HELPLINE-TRUTH-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.21-CHARGING-DISCOVERY-RELIABILITY-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.24-OCM-AUTHENTICATED-PREFLIGHT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.24A-OCM-AUTH-RESULT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.24B-OCM-AUTHENTICATED-API-RESULT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.24C-OCM-KEY-CONFIG-RECHECK.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.27A-POST-IMPLEMENTATION-INTEGRITY-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28A-DISPOSABLE-POSTGIS-READINESS.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28F-PROVIDER-SYNC-AND-TARGET-IDENTITY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.28G-UUID-AND-TARGET-GUARD-CORRECTIONS.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.3-FINAL-COMMIT-BOUNDARY-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.4-SHARED-CONTRACTS-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.5-G2-PRESTAGE-INTEGRITY.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.6-G2-STAGING-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.7-G2-FINAL-CODE-REVIEW.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.8-G2-COMMIT-EXECUTION.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/SLICE-2.5.9-G4-READINESS-AUDIT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/TAKEOVER-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/TRIP-PLANNING-STABILIZATION-REPORT.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `DOCS/ENGINEERING-DEEP-DIVE.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `DOCS/PHASE-11-RELEASE-READINESS.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | Historical evidence retained locally. Use the current release reports for candidate acceptance. |
| `frontend/src/components/landing/RouteIllustration.tsx` | Original unused illustration retained. The landing page now uses the bundled EV image. |
