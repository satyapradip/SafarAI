# Phase 2 initial Git baseline

**Captured** 2026-12-04 · `feat/ui-foundation` · `5cba2071c32f4f7f6230eee74b1cc381dd25da5a`

The index had no staged files. The worktree held 75 modified, 20 deleted and 172 untracked paths, 267 entries in all. The five-path audit commit is the only commit after implementation base `d041d12` at this checkpoint. The local `origin/HEAD` reference points to `origin/main`. The live remote was outside this check.

The 267 exact path states match the Phase 0 inventory after subtracting the two pre-existing draft reports now in `5cba207`. Match scope is path and Git status. Source diff review is required before including any part of a dirty file in a Phase 2 commit.

The classifications below describe each pre-existing change. Existing implementation and documentation entries remain pending independent commit review. No baseline entry was classified as generated, unrelated, or proven obsolete. Existing deletions are retained as workspace state. Ignored installations and build artifacts are outside the Git baseline.

| Path | Git status | Classification and purpose |
| --- | --- | --- |
| `DOCS/ARCHITECTURE.md` | `M` | Existing documentation. Master or engineering reference update |
| `DOCS/DATA-SOURCES.md` | `M` | Existing documentation. Master or engineering reference update |
| `DOCS/DESIGN.md` | `M` | Existing documentation. Master or engineering reference update |
| `DOCS/MEMORY.md` | `M` | Existing documentation. Master or engineering reference update |
| `DOCS/PAGES.md` | `M` | Existing documentation. Master or engineering reference update |
| `backend/prisma/schema.prisma` | `M` | Existing schema. Provider scan and quarantine model changes |
| `backend/src/api-integration.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `backend/src/db/target-guard.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `backend/src/db/target-guard.ts` | `M` | Existing implementation. Disposable database target guard |
| `backend/src/repositories/index.ts` | `M` | Existing backend implementation. Inspect affected persistence or planning boundary |
| `backend/src/repositories/station.repository.integration.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `backend/src/repositories/station.repository.ts` | `M` | Existing implementation. Station transaction and ownership changes used by Slice 3C |
| `backend/src/routes/r1e-validation.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `backend/src/routes/station.slot-hold.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `backend/src/services/route.service.ts` | `M` | Existing backend implementation. Inspect affected persistence or planning boundary |
| `backend/src/services/station.service.ts` | `M` | Existing implementation. Station transaction and ownership changes used by Slice 3C |
| `frontend/AGENTS.md` | `M` | Existing documentation. Frontend development instructions |
| `frontend/src/app-shell.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/app/(auth)/login/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(auth)/register/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(dashboard)/battery/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(dashboard)/dashboard/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(dashboard)/page.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/app/(dashboard)/sos/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(dashboard)/stations/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/layout.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/[id]/layout.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/[id]/live/layout.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/[id]/live/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/[id]/loading.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/[id]/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/plan/page.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/copilot/QuickSOSButton.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/error/NotFoundView.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/itinerary/DayTimeline.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/itinerary/ItineraryItemCard.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/FeaturePillars.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/FloatingTravelConsole.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/HeroHorizon.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/HowItWorksFlow.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/LandingFooter.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/landing/LandingNavbar.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/StatsAndTestimonials.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/landing/TierPricingMatrix.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/map/LeafletRouteMap.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/map/StationLocatorMap.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/route/ChargingPlanCard.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/shared/AppShell.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/shared/MobileBottomNav.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/shared/Navbar.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/shared/RoleBadge.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/shared/Sidebar.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/station/StationCard.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/station/StationFilterBar.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/ui/field.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/ui/page-header.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/wizard/EVParamSelector.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/ModeSelectorCard.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/PlaceSearchField.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/wizard/StepBudgetFood.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/StepDates.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/StepGroupVibe.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/StepRoute.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/TouristParamSelector.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/components/wizard/WizardSummaryCard.tsx` | `D` | Pre-existing frontend deletion. Review ownership and references before commit |
| `frontend/src/design-tokens.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/api-client.errors.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/api-client.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/corridor-sources.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/dashboard.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/dashboard.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/emergency.sign-in.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/emergency.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/emergency.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/ev-inputs.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/geocoding.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/geocoding.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/live-trip.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/live-trip.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/navigation.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-navigation.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/trip-navigation.ts` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-session.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/phase1-truth.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/providers/AuthProvider.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/providers/QueryProvider.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/providers/SocketProvider.tsx` | `M` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/r0-containment.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/release-audit.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/ui-primitives.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/src/ui-slice1.test.ts` | `M` | Existing test. Regression or source contract for the named module |
| `frontend/tailwind.config.ts` | `M` | Existing configuration. Frontend rebuild tooling |
| `AUDIT/API-INTEGRATION-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/CHECKPOINT-0-BASELINE.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/FUNCTIONALITY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/LIVE-TRIP-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/MAP-PROVIDER-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/OVERHAUL-ROADMAP.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-1-POST-FIX-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-1-STATION-AUTHORIZATION-CORRECTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-3-BOOKING-CONCURRENCY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-3A-POST-IMPLEMENTATION-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PHASE-A-SLICE-3B-CAPACITY-INVARIANT-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/PRODUCTION-READINESS-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3-AI-NARRATIVE-INTEGRITY-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.1-NARRATIVE-BOUNDARY-HARDENING.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.2-INDEPENDENT-VERIFICATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.3-NARRATIVE-BOUNDARY-FINAL-HARDENING.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.4-INDEPENDENT-FINAL-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.7-DEF-10-CORRECTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.3.8-DEF-10-INDEPENDENT-VERIFICATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.1-INDEPENDENT-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.2-INDEPENDENT-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.2-OLA-MAPS-ONLY-ROUTING.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.3-ELEVATION-RELIABILITY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.3-INDEPENDENT-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.4.4-END-TO-END-VERIFICATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.1-COMMIT-PLAN-VERIFICATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.10-G4-COMMIT-EXECUTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.11-G5-READINESS-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.12-G5A-COMMIT-EXECUTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.13-G6-INTEGRATION-AND-COMMIT-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.14-G3-MIGRATION-INTEGRITY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.15-G3-FINAL-COMMIT-PREPARATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.16-G3-COMMIT-EXECUTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.17-POSTGRES-ENVIRONMENT-DISCOVERY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.18-LIVE-TRIP-INTEGRATION-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.19-POST-PHASE-8-RECONCILIATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.2-FRONTEND-REGRESSION-FIX.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.20-SOS-HELPLINE-TRUTH-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.21-CHARGING-DISCOVERY-RELIABILITY-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.24-OCM-AUTHENTICATED-PREFLIGHT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.24A-OCM-AUTH-RESULT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.24B-OCM-AUTHENTICATED-API-RESULT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.24C-OCM-KEY-CONFIG-RECHECK.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.27A-POST-IMPLEMENTATION-INTEGRITY-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28A-DISPOSABLE-POSTGIS-READINESS.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28F-PROVIDER-SYNC-AND-TARGET-IDENTITY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.28G-UUID-AND-TARGET-GUARD-CORRECTIONS.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.3-FINAL-COMMIT-BOUNDARY-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.4-SHARED-CONTRACTS-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.5-G2-PRESTAGE-INTEGRITY.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.6-G2-STAGING-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.7-G2-FINAL-CODE-REVIEW.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.8-G2-COMMIT-EXECUTION.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/SLICE-2.5.9-G4-READINESS-AUDIT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/TAKEOVER-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/TRIP-PLANNING-STABILIZATION-REPORT.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` | `??` | Existing documentation. Prior audit or verification evidence |
| `DOCS/ENGINEERING-DEEP-DIVE.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/01-system-architecture.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/02-api-contracts.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/03-trip-planning.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/04-feature-dossiers.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/05-failure-and-security.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/06-testing-evidence.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/07-mvp-and-release.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/ENGINEERING/README.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/PHASE-11-RELEASE-READINESS.md` | `??` | Existing documentation. Master or engineering reference update |
| `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | `??` | Existing documentation. Master or engineering reference update |
| `backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql` | `??` | Existing migration. Provider scan and quarantine schema |
| `backend/prisma/rollback/0004_provider_sync_quarantine.down.sql` | `??` | Existing migration. Provider scan and quarantine schema |
| `backend/src/db/migration-0004-provider-sync-quarantine.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/domain/charging/quarantine.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/domain/charging/reconciliation.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/domain/charging/reconciliation.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/domain/charging/station-identity-quarantine.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/domain/charging/station-identity.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/providers/charging/charging-provider.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/providers/charging/index.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/providers/charging/licensing.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/providers/charging/licensing.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/providers/charging/ocm.adapter.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/providers/charging/ocm.adapter.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/repositories/provider-sync.repository.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/repositories/provider-sync.repository.ts` | `??` | Existing implementation. Charging provider foundation pending runtime review |
| `backend/src/services/station.admin-authorization.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `backend/src/services/station.booking-concurrency.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/app/(dashboard)/profile/layout.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/(dashboard)/profile/page.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/app/trips/page.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/account/AccountLoadError.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/auth/AuthShell.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/auth/RequireAuth.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/battery/BatteryPanels.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/dashboard/JourneyCard.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/dashboard/QuickActions.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/dashboard/RecentTrips.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/dashboard/VehicleCard.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/landing/JourneyStarter.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/landing/LandingHeader.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/landing/LandingHero.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/landing/LandingSections.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/landing/RouteIllustration.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/planner/PlannerParts.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/planner/PlannerSummary.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/profile/VehicleList.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/shared/Brand.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/shared/ConnectionNotice.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/trip/ConditionsForm.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/trip/ItinerarySection.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/trips/TripHistory.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/ui/badge.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/ui/loading-state.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/components/ui/notice.tsx` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/account-errors.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/api-client.session.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/auth-routes.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/auth-routes.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/auth-validation.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/battery-view.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/battery-view.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/connection-notice.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/profile.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/profile.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/query-retry.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/realtime-session.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/realtime-session.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/realtime.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/realtime.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/station-display.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/station-display.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-history.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/trip-history.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-plan.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/trip-plan.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-planner-form.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/trip-planner-form.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-results.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/trip-results.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/trip-viability.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/trip-viability.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/use-geolocation-permission.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/use-stored-plan-session.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/use-trip-room.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/lib/vehicles.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/lib/vehicles.ts` | `??` | Existing frontend implementation. Rebuild or account integration |
| `frontend/src/phase10-public.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/phase9-account.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/rebuild-slice1.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/root-route-collision.test.ts` | `??` | Existing test. Regression or source contract for the named module |
| `frontend/src/stations-phase.test.ts` | `??` | Existing test. Regression or source contract for the named module |

Phase 2 work starts with capacity protection in the existing station transaction. The vehicle, trip, account cache, validation, and runtime changes are separate slices.
