# Final change reconciliation

Baseline captured 2026-12-04 before implementation.

| Git observation | Baseline |
| --- | --- |
| Workspace | E:/SafarAI |
| Feature branch | feat/ui-foundation |
| Feature HEAD | 21d9424a9c81e01e8e4e35321ffee110b4df358a |
| Local main | 6304c38e9aac8aa6d56bd034756b667fb0278a88 |
| Verified remote main | cdd4ea1203d4c4d7ac025bfe2fccbe269b6918e7 |
| Remote | github.com/satyapradip/SafarAI |
| Feature ahead / behind remote main | 27 / 0 |
| Staged changes | 0 |
| Unstaged modified / deleted / renamed / added | 89 / 20 / 0 / 0 |
| Untracked paths | 157 |
| Total | 266 |

The table records the original status. Implementation status and exact commit memberships are recorded in the final integration manifest. Historical audits are retained in the workspace where their claims predate the candidate.

Source changes were traced through current app and server routes, then checked with shared contracts, builds and regression suites. Route-group placeholders and removed legacy components were checked for live import references. Original deletions correspond to the replacement app shell, landing, planner and itinerary components. The duplicate dashboard-group root is removed because the landing page owns `/`. The original charging and Live Trip changes remain in the candidate, with older reports retained for provenance. See the [main integration manifest](FINAL-MAIN-INTEGRATION-MANIFEST.md) for the disposition of each path.

| Original status | Path | Workstream and starting disposition |
| --- | --- | --- |
| M | `AUDIT/MASTER-RELEASE-EXECUTION-LOG.md` | Current release checkpoint and evidence |
| M | `DOCS/ARCHITECTURE.md` | Governing document changes, reconcile with verified behavior |
| M | `DOCS/DATA-SOURCES.md` | Governing document changes, reconcile with verified behavior |
| M | `DOCS/DESIGN.md` | Governing document changes, reconcile with verified behavior |
| M | `DOCS/MEMORY.md` | Governing document changes, reconcile with verified behavior |
| M | `DOCS/PAGES.md` | Governing document changes, reconcile with verified behavior |
| M | `backend/prisma/schema.prisma` | Migration 0005 and model contract, retain pending offline checks |
| M | `backend/src/api-integration.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/controllers/sos.controller.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/controllers/trip.controller.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/db/target-guard.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/db/target-guard.ts` | Disposable database guard, verify accepted and rejected target cases |
| M | `backend/src/domain/analytics/carbon-analytics.truth.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/domain/copilot/sos.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/index.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/middleware/logging.privacy.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/middleware/rate-limit.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/realtime/socket-auth.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/realtime/socket.security.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/repositories/station.repository.integration.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/routes/live-trip.routes.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/routes/sos.logging.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/routes/sos.ownership.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/routes/trip-route.ownership.test.ts` | Backend regression coverage or fixture, verify offline |
| M | `backend/src/services/carbon-analytics.service.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/services/live-trip.service.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/services/route.service.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `backend/src/services/sos.service.ts` | Backend runtime or API change, trace callers and verify offline |
| M | `frontend/AGENTS.md` | Build, dependency, or styling configuration, compare consumers and lock metadata |
| M | `frontend/package.json` | Build, dependency, or styling configuration, compare consumers and lock metadata |
| M | `frontend/src/app-shell.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/app/(auth)/login/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/(auth)/register/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/(dashboard)/battery/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/(dashboard)/dashboard/page.tsx` | Frontend route or component, confirm callers and design contract |
| D | `frontend/src/app/(dashboard)/page.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| M | `frontend/src/app/(dashboard)/sos/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/(dashboard)/stations/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/layout.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/[id]/layout.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/[id]/live/layout.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/[id]/live/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/[id]/loading.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/[id]/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/[id]/summary/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/app/trips/plan/page.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/copilot/QuickSOSButton.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/error/NotFoundView.tsx` | Frontend route or component, confirm callers and design contract |
| D | `frontend/src/components/itinerary/DayTimeline.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/itinerary/ItineraryItemCard.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/landing/FeaturePillars.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/landing/FloatingTravelConsole.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/landing/HeroHorizon.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/landing/HowItWorksFlow.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| M | `frontend/src/components/landing/LandingFooter.tsx` | Frontend route or component, confirm callers and design contract |
| D | `frontend/src/components/landing/LandingNavbar.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/landing/StatsAndTestimonials.tsx` | Frontend regression and source guard, verify offline |
| D | `frontend/src/components/landing/TierPricingMatrix.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| M | `frontend/src/components/map/LeafletRouteMap.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/map/StationLocatorMap.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/route/ChargingPlanCard.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/shared/AppShell.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/shared/MobileBottomNav.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/shared/Navbar.tsx` | Frontend route or component, confirm callers and design contract |
| D | `frontend/src/components/shared/RoleBadge.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| M | `frontend/src/components/shared/Sidebar.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/station/StationCard.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/station/StationFilterBar.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/ui/field.tsx` | Frontend route or component, confirm callers and design contract |
| M | `frontend/src/components/ui/page-header.tsx` | Frontend route or component, confirm callers and design contract |
| D | `frontend/src/components/wizard/EVParamSelector.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/wizard/ModeSelectorCard.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| M | `frontend/src/components/wizard/PlaceSearchField.tsx` | Frontend route or component, confirm callers and design contract |
| D | `frontend/src/components/wizard/StepBudgetFood.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/wizard/StepDates.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/wizard/StepGroupVibe.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/wizard/StepRoute.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/wizard/TouristParamSelector.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| D | `frontend/src/components/wizard/WizardSummaryCard.tsx` | Existing deletion from the frontend migration, verify imports and replacement before staging |
| M | `frontend/src/design-tokens.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/api-client.errors.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/corridor-sources.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/dashboard.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/dashboard.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/lib/emergency.sign-in.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/emergency.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/emergency.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/lib/ev-inputs.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/geocoding.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/geocoding.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/lib/live-trip.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/live-trip.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/lib/navigation.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/lib/trip-navigation.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/lib/trip-navigation.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/lib/trip-session.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/phase1-truth.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/providers/QueryProvider.tsx` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/providers/SocketProvider.tsx` | Frontend data, auth, or workflow support, verify consumers and contracts |
| M | `frontend/src/r0-containment.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/release-audit.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/ui-primitives.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/src/ui-slice1.test.ts` | Frontend regression and source guard, verify offline |
| M | `frontend/tailwind.config.ts` | Build, dependency, or styling configuration, compare consumers and lock metadata |
| M | `packages/types/src/trip/index.ts` | Shared trip contract, verify both applications |
| M | `pnpm-lock.yaml` | Build, dependency, or styling configuration, compare consumers and lock metadata |
| ?? | `AUDIT/API-INTEGRATION-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/CHECKPOINT-0-BASELINE.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/FUNCTIONALITY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/LIVE-TRIP-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/MAP-PROVIDER-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/OVERHAUL-ROADMAP.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-3-CHANGE-RECONCILIATION.md` | Prior exact inventory and reconciliation evidence |
| ?? | `AUDIT/PHASE-A-SLICE-1-POST-FIX-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-A-SLICE-1-STATION-AUTHORIZATION-CORRECTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-A-SLICE-3-BOOKING-CONCURRENCY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-A-SLICE-3A-POST-IMPLEMENTATION-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PHASE-A-SLICE-3B-CAPACITY-INVARIANT-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/PRODUCTION-READINESS-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3-AI-NARRATIVE-INTEGRITY-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.1-NARRATIVE-BOUNDARY-HARDENING.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.2-INDEPENDENT-VERIFICATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.3-NARRATIVE-BOUNDARY-FINAL-HARDENING.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.4-INDEPENDENT-FINAL-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.7-DEF-10-CORRECTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.3.8-DEF-10-INDEPENDENT-VERIFICATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.1-INDEPENDENT-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.2-INDEPENDENT-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.2-OLA-MAPS-ONLY-ROUTING.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.3-ELEVATION-RELIABILITY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.3-INDEPENDENT-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.4.4-END-TO-END-VERIFICATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.1-COMMIT-PLAN-VERIFICATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.10-G4-COMMIT-EXECUTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.11-G5-READINESS-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.12-G5A-COMMIT-EXECUTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.13-G6-INTEGRATION-AND-COMMIT-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.14-G3-MIGRATION-INTEGRITY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.15-G3-FINAL-COMMIT-PREPARATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.16-G3-COMMIT-EXECUTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.17-POSTGRES-ENVIRONMENT-DISCOVERY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.18-LIVE-TRIP-INTEGRATION-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.19-POST-PHASE-8-RECONCILIATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.2-FRONTEND-REGRESSION-FIX.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.20-SOS-HELPLINE-TRUTH-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.21-CHARGING-DISCOVERY-RELIABILITY-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.24-OCM-AUTHENTICATED-PREFLIGHT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.24A-OCM-AUTH-RESULT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.24B-OCM-AUTHENTICATED-API-RESULT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.24C-OCM-KEY-CONFIG-RECHECK.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.27A-POST-IMPLEMENTATION-INTEGRITY-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28A-DISPOSABLE-POSTGIS-READINESS.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28F-PROVIDER-SYNC-AND-TARGET-IDENTITY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.28G-UUID-AND-TARGET-GUARD-CORRECTIONS.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.3-FINAL-COMMIT-BOUNDARY-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.4-SHARED-CONTRACTS-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.5-G2-PRESTAGE-INTEGRITY.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.6-G2-STAGING-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.7-G2-FINAL-CODE-REVIEW.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.8-G2-COMMIT-EXECUTION.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/SLICE-2.5.9-G4-READINESS-AUDIT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/TAKEOVER-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/TRIP-PLANNING-STABILIZATION-REPORT.md` | Historical audit evidence, retain pending documentation review |
| ?? | `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` | Historical audit evidence, retain pending documentation review |
| ?? | `DOCS/ENGINEERING-DEEP-DIVE.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/01-system-architecture.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/02-api-contracts.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/03-trip-planning.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/04-feature-dossiers.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/05-failure-and-security.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/06-testing-evidence.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/07-mvp-and-release.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/ENGINEERING/README.md` | Engineering reference, reconcile stale claims |
| ?? | `DOCS/PHASE-11-RELEASE-READINESS.md` | Historical verification handoff, retain pending documentation review |
| ?? | `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | Historical verification handoff, retain pending documentation review |
| ?? | `backend/prisma/migrations/0005_private_incidents_live_odometer/migration.sql` | Migration 0005 and model contract, retain pending offline checks |
| ?? | `backend/src/db/__fixtures__/fake-sos-prisma.ts` | Backend regression coverage or fixture, verify offline |
| ?? | `frontend/src/app/(dashboard)/profile/layout.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/app/(dashboard)/profile/page.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/app/trips/page.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/account/AccountLoadError.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/auth/AuthShell.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/auth/RequireAuth.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/battery/BatteryPanels.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/dashboard/JourneyCard.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/dashboard/QuickActions.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/dashboard/RecentTrips.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/dashboard/VehicleCard.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/landing/JourneyStarter.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/landing/LandingHeader.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/landing/LandingHero.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/landing/LandingSections.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/landing/RouteIllustration.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/planner/PlannerParts.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/planner/PlannerSummary.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/profile/AccountSetupForms.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/profile/VehicleList.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/shared/Brand.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/shared/ConnectionNotice.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/trip/ConditionsForm.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/trip/ItinerarySection.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/trips/TripHistory.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/ui/badge.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/ui/loading-state.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/components/ui/notice.tsx` | Frontend route or component, confirm callers and design contract |
| ?? | `frontend/src/lib/account-errors.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/auth-routes.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/auth-routes.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/auth-validation.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/battery-view.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/battery-view.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/connection-notice.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/profile.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/profile.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/query-retry.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/realtime-session.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/realtime-session.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/realtime.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/realtime.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/station-display.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/station-display.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/trip-history.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/trip-history.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/trip-plan.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/trip-plan.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/trip-planner-form.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/trip-planner-form.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/trip-results.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/trip-results.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/trip-viability.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/trip-viability.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/use-geolocation-permission.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/use-stored-plan-session.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/use-trip-room.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/lib/vehicles.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/lib/vehicles.ts` | Frontend data, auth, or workflow support, verify consumers and contracts |
| ?? | `frontend/src/phase10-public.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/phase9-account.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/rebuild-slice1.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/root-route-collision.test.ts` | Frontend regression and source guard, verify offline |
| ?? | `frontend/src/stations-phase.test.ts` | Frontend regression and source guard, verify offline |

## Original feature commits relative to remote main

- 21d9424 feat(charging): add a bounded OCM directory worker
- eaeae67 fix(booking): evaluate simultaneous hold capacity
- 5c652f1 docs(audit): record Phase 2 backend hardening and release gates
- 7d2d63c fix(runtime): bound shutdown and weather caching
- 7034696 fix(validation): reject invalid geographic and numeric inputs
- b74e32c fix(trips): persist trip logs and odometer updates atomically
- 87052d6 fix(auth): isolate account requests and query cache
- 4c54451 feat(account): add owner-scoped setup writes
- e52328a fix(booking): enforce station capacity invariant
- 5cba207 docs(audit): record SafarAI handoff and release gaps
- d041d12 test(backend): align station list assertions and DEC-072 ev input tests
- 29ca29c chore(repo): update gitignore, npmrc and upgrade frontend to react 19
- b9f6c7f fix(backend): harden charging station discovery reliability
- 3e4d642 fix(backend): align SOS helplines with verified emergency policy
- 1cd116d feat(backend): integrate phase 8 live trip lifecycle, location privacy and socket security
- 7d8573c fix(db): add live trip schema migration 0003 and safety invariants
- 562abc4 fix(backend): integrate reliable trip planning orchestration
- c37bb07 fix(backend): enforce deterministic itinerary narrative boundary
- 55e8895 fix(backend): enforce reliable routing and elevation handling
- c98f8c7 feat(types): shared contract schemas for itinerary, station, trip, and live-trip
- e947307 fix(backend): preserve exact distance boundaries in trip planning
- a4fe16b fix(backend): stabilize trip planning geometry and timeline
- 7a7a855 feat(frontend): app shell completion — tablet rail, Copilot placement, landmarks (DEC-059)
- b00ae8e fix(security): patch dependency advisories, fail closed on Redis, add readiness probe
- 9de2dc9 feat(frontend): shared UI primitives v5 and accessible overlays
- 3272c37 feat(frontend): design tokens v5 — tokens.css, Tailwind mapping, next/font
- dca5a64 feat(frontend): UI slice 1 — truthful place selection, navigation and opt-in location
