# Phase 3 change reconciliation

**Initial checkpoint** 2026-12-04 · feat/ui-foundation ·
5c652f11599a991e55ebcb975b352db6d9c96a1c

The index is empty. The worktree starts with 69 modified, 20 deleted and 169 untracked paths. There are zero staged additions or renames. Read-only remote HEAD identifies main at cdd4ea1203d4c4d7ac025bfe2fccbe269b6918e7. The initial branch is 25 commits ahead and zero behind. All seven Phase 2 commits are present. The inventory predates Phase 3 changes.

| Path | Initial status | Workstream |
| --- | --- | --- |
| `DOCS/ARCHITECTURE.md` | `M` | Documentation or governing design delta |
| `DOCS/DATA-SOURCES.md` | `M` | Documentation or governing design delta |
| `DOCS/DESIGN.md` | `M` | Documentation or governing design delta |
| `DOCS/MEMORY.md` | `M` | Documentation or governing design delta |
| `DOCS/PAGES.md` | `M` | Documentation or governing design delta |
| `backend/prisma/schema.prisma` | `M` | Charging provider and schema foundation |
| `backend/src/api-integration.test.ts` | `M` | Disposable database test boundary |
| `backend/src/db/target-guard.test.ts` | `M` | Disposable database test boundary |
| `backend/src/db/target-guard.ts` | `M` | Disposable database test boundary |
| `backend/src/repositories/index.ts` | `M` | Charging provider and schema foundation |
| `backend/src/repositories/station.repository.integration.test.ts` | `M` | Disposable database test boundary |
| `backend/src/services/route.service.ts` | `M` | Trip routing work; separate review |
| `frontend/AGENTS.md` | `M` | Frontend product rebuild |
| `frontend/src/app-shell.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/app/(auth)/login/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/(auth)/register/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/(dashboard)/battery/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/(dashboard)/dashboard/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/(dashboard)/page.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/app/(dashboard)/sos/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/(dashboard)/stations/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/layout.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/trips/[id]/layout.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/trips/[id]/live/layout.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/trips/[id]/live/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/trips/[id]/loading.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/trips/[id]/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/app/trips/plan/page.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/copilot/QuickSOSButton.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/error/NotFoundView.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/itinerary/DayTimeline.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/itinerary/ItineraryItemCard.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/FeaturePillars.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/FloatingTravelConsole.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/HeroHorizon.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/HowItWorksFlow.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/LandingFooter.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/landing/LandingNavbar.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/StatsAndTestimonials.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/landing/TierPricingMatrix.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/map/LeafletRouteMap.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/map/StationLocatorMap.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/route/ChargingPlanCard.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/shared/AppShell.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/shared/MobileBottomNav.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/shared/Navbar.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/shared/RoleBadge.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/shared/Sidebar.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/station/StationCard.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/station/StationFilterBar.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/ui/field.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/ui/page-header.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/wizard/EVParamSelector.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/ModeSelectorCard.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/PlaceSearchField.tsx` | `M` | Frontend product rebuild |
| `frontend/src/components/wizard/StepBudgetFood.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/StepDates.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/StepGroupVibe.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/StepRoute.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/TouristParamSelector.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/components/wizard/WizardSummaryCard.tsx` | `D` | Frontend product rebuild; existing source deletion |
| `frontend/src/design-tokens.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/api-client.errors.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/corridor-sources.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/dashboard.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/dashboard.ts` | `M` | Frontend product rebuild |
| `frontend/src/lib/emergency.sign-in.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/emergency.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/emergency.ts` | `M` | Frontend product rebuild |
| `frontend/src/lib/ev-inputs.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/geocoding.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/geocoding.ts` | `M` | Frontend product rebuild |
| `frontend/src/lib/live-trip.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/live-trip.ts` | `M` | Frontend product rebuild |
| `frontend/src/lib/navigation.ts` | `M` | Frontend product rebuild |
| `frontend/src/lib/trip-navigation.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/lib/trip-navigation.ts` | `M` | Frontend product rebuild |
| `frontend/src/lib/trip-session.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/phase1-truth.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/providers/QueryProvider.tsx` | `M` | Frontend product rebuild |
| `frontend/src/providers/SocketProvider.tsx` | `M` | Frontend product rebuild |
| `frontend/src/r0-containment.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/release-audit.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/ui-primitives.test.ts` | `M` | Frontend regression or source guard |
| `frontend/src/ui-slice1.test.ts` | `M` | Frontend regression or source guard |
| `frontend/tailwind.config.ts` | `M` | Frontend product rebuild |
| `AUDIT/API-INTEGRATION-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/CHECKPOINT-0-BASELINE.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/FUNCTIONALITY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/LIVE-TRIP-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/MAP-PROVIDER-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/OVERHAUL-ROADMAP.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-1-POST-FIX-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-1-STATION-AUTHORIZATION-CORRECTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-3-BOOKING-CONCURRENCY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-3A-POST-IMPLEMENTATION-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PHASE-A-SLICE-3B-CAPACITY-INVARIANT-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/PRODUCTION-READINESS-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3-AI-NARRATIVE-INTEGRITY-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.1-NARRATIVE-BOUNDARY-HARDENING.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.2-INDEPENDENT-VERIFICATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.3-NARRATIVE-BOUNDARY-FINAL-HARDENING.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.4-INDEPENDENT-FINAL-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.7-DEF-10-CORRECTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.3.8-DEF-10-INDEPENDENT-VERIFICATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.1-INDEPENDENT-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.2-INDEPENDENT-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.2-OLA-MAPS-ONLY-ROUTING.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.3-ELEVATION-RELIABILITY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.3-INDEPENDENT-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.4.4-END-TO-END-VERIFICATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.1-COMMIT-PLAN-VERIFICATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.10-G4-COMMIT-EXECUTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.11-G5-READINESS-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.12-G5A-COMMIT-EXECUTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.13-G6-INTEGRATION-AND-COMMIT-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.14-G3-MIGRATION-INTEGRITY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.15-G3-FINAL-COMMIT-PREPARATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.16-G3-COMMIT-EXECUTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.17-POSTGRES-ENVIRONMENT-DISCOVERY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.18-LIVE-TRIP-INTEGRATION-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.19-POST-PHASE-8-RECONCILIATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.2-FRONTEND-REGRESSION-FIX.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.20-SOS-HELPLINE-TRUTH-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.21-CHARGING-DISCOVERY-RELIABILITY-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.24-OCM-AUTHENTICATED-PREFLIGHT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.24A-OCM-AUTH-RESULT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.24B-OCM-AUTHENTICATED-API-RESULT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.24C-OCM-KEY-CONFIG-RECHECK.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.27A-POST-IMPLEMENTATION-INTEGRITY-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28A-DISPOSABLE-POSTGIS-READINESS.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28F-PROVIDER-SYNC-AND-TARGET-IDENTITY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.28G-UUID-AND-TARGET-GUARD-CORRECTIONS.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.3-FINAL-COMMIT-BOUNDARY-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.4-SHARED-CONTRACTS-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.5-G2-PRESTAGE-INTEGRITY.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.6-G2-STAGING-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.7-G2-FINAL-CODE-REVIEW.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.8-G2-COMMIT-EXECUTION.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/SLICE-2.5.9-G4-READINESS-AUDIT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/TAKEOVER-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/TRIP-PLANNING-STABILIZATION-REPORT.md` | `??` | Historical audit or supporting evidence |
| `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` | `??` | Historical audit or supporting evidence |
| `DOCS/ENGINEERING-DEEP-DIVE.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/01-system-architecture.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/02-api-contracts.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/03-trip-planning.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/04-feature-dossiers.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/05-failure-and-security.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/06-testing-evidence.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/07-mvp-and-release.md` | `??` | Documentation or governing design delta |
| `DOCS/ENGINEERING/README.md` | `??` | Documentation or governing design delta |
| `DOCS/PHASE-11-RELEASE-READINESS.md` | `??` | Documentation or governing design delta |
| `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | `??` | Documentation or governing design delta |
| `backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql` | `??` | Charging provider and schema foundation |
| `backend/prisma/rollback/0004_provider_sync_quarantine.down.sql` | `??` | Charging provider and schema foundation |
| `backend/src/db/migration-0004-provider-sync-quarantine.test.ts` | `??` | Charging provider and schema foundation |
| `backend/src/domain/charging/quarantine.ts` | `??` | Charging provider and schema foundation |
| `backend/src/domain/charging/reconciliation.test.ts` | `??` | Charging provider and schema foundation |
| `backend/src/domain/charging/reconciliation.ts` | `??` | Charging provider and schema foundation |
| `backend/src/domain/charging/station-identity-quarantine.test.ts` | `??` | Charging provider and schema foundation |
| `backend/src/domain/charging/station-identity.ts` | `??` | Charging provider and schema foundation |
| `backend/src/providers/charging/charging-provider.ts` | `??` | Charging provider and schema foundation |
| `backend/src/providers/charging/index.ts` | `??` | Charging provider and schema foundation |
| `backend/src/providers/charging/licensing.test.ts` | `??` | Charging provider and schema foundation |
| `backend/src/providers/charging/licensing.ts` | `??` | Charging provider and schema foundation |
| `backend/src/providers/charging/ocm.adapter.test.ts` | `??` | Charging provider and schema foundation |
| `backend/src/providers/charging/ocm.adapter.ts` | `??` | Charging provider and schema foundation |
| `backend/src/repositories/provider-sync.repository.test.ts` | `??` | Charging provider and schema foundation |
| `backend/src/repositories/provider-sync.repository.ts` | `??` | Charging provider and schema foundation |
| `frontend/src/app/(dashboard)/profile/layout.tsx` | `??` | Frontend product rebuild |
| `frontend/src/app/(dashboard)/profile/page.tsx` | `??` | Frontend product rebuild |
| `frontend/src/app/trips/page.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/account/AccountLoadError.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/auth/AuthShell.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/auth/RequireAuth.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/battery/BatteryPanels.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/dashboard/JourneyCard.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/dashboard/QuickActions.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/dashboard/RecentTrips.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/dashboard/VehicleCard.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/landing/JourneyStarter.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/landing/LandingHeader.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/landing/LandingHero.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/landing/LandingSections.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/landing/RouteIllustration.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/planner/PlannerParts.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/planner/PlannerSummary.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/profile/VehicleList.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/shared/Brand.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/shared/ConnectionNotice.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/trip/ConditionsForm.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/trip/ItinerarySection.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/trips/TripHistory.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/ui/badge.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/ui/loading-state.tsx` | `??` | Frontend product rebuild |
| `frontend/src/components/ui/notice.tsx` | `??` | Frontend product rebuild |
| `frontend/src/lib/account-errors.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/auth-routes.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/auth-routes.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/auth-validation.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/battery-view.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/battery-view.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/connection-notice.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/profile.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/profile.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/query-retry.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/realtime-session.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/realtime-session.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/realtime.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/realtime.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/station-display.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/station-display.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/trip-history.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/trip-history.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/trip-plan.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/trip-plan.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/trip-planner-form.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/trip-planner-form.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/trip-results.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/trip-results.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/trip-viability.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/trip-viability.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/use-geolocation-permission.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/use-stored-plan-session.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/use-trip-room.ts` | `??` | Frontend product rebuild |
| `frontend/src/lib/vehicles.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/lib/vehicles.ts` | `??` | Frontend product rebuild |
| `frontend/src/phase10-public.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/phase9-account.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/rebuild-slice1.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/root-route-collision.test.ts` | `??` | Frontend regression or source guard |
| `frontend/src/stations-phase.test.ts` | `??` | Frontend regression or source guard |
