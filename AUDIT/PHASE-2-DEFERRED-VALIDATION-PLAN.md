# Phase 2 deferred validation plan

All checks below are pending on an approved disposable environment. Use PostgreSQL 16 with PostGIS 3.4, a separate Redis instance, Node 24 and the pinned pnpm. Use a copy containing the reviewed production candidate and the reviewed migration `0004` files if that migration is in scope. This laptop's bounded offline results do not establish any of these gates. [Live Trip procedure](../DOCS/PHASE-8-VERIFICATION-HANDOFF.md) · [PostGIS migration procedure](SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md)

## 1. Confirm the disposable target and migration chain

1. Provision isolated loopback PostgreSQL/PostGIS and Redis as described in the runbooks. Use a new disposable database such as `safarai_validate_disposable`; capture its identity, PostgreSQL version and `postgis_full_version()` before tests. Set `DATABASE_URL` and `DIRECT_URL` to that same target, and `REDIS_URL` to the disposable Redis, through the test shell. Keep local environment files out of the QA checkout. Never use the shared Neon or production database for these checks.
2. Set `SAFARAI_INTEGRATION_DB=1` only in the QA shell. From the repository root run the guard before any Prisma migration command.

   ```sh
   pnpm --filter @safarai/backend exec tsx -e "import { assertIntegrationTarget } from './src/db/target-guard.ts'; assertIntegrationTarget(process.env)"
   pnpm --filter @safarai/backend exec prisma migrate deploy --schema prisma/schema.prisma
   pnpm --filter @safarai/backend exec prisma migrate status --schema prisma/schema.prisma
   pnpm --filter @safarai/backend exec prisma migrate deploy --schema prisma/schema.prisma
   ```

3. Capture the initial applied list and confirm the second deploy has no pending migrations. In a separate disposable copy, verify upgrade from the prior migration with representative old rows. Run `0004` and `0003` rollback scripts in reverse order according to the linked migration runbook. Verify refusal with incompatible existing data before performing the successful empty-compatible rollback and replay. Compare constraints, extension, spatial trigger and index behavior after replay. Never run these rollbacks against a retained environment.
4. Run the guarded API, spatial and capacity integration tests against that target.

   ```sh
   pnpm --filter @safarai/backend exec vitest run src/api-integration.test.ts src/repositories/station.repository.integration.test.ts src/services/station.capacity.integration.test.ts --minWorkers=1 --maxWorkers=1
   ```

   Capture test pass/skip counts, migration `0003` location checks and `0004` quarantine partial-index outcomes. Use realistic spatial fixtures to verify radius/corridor boundary behavior; verify the query uses its index with representative volume. Keep exact versions and fixture assumptions in the results.

## 2. Database correctness with independent sessions

| Scenario | Required outcome |
| --- | --- |
| Two overlapping bookings for one free bay | Exactly one booking wins and one conflicts. Independent SQL confirms one committed hold. |
| Booking competes with capacity reduction | The winning operation and resulting holds fit the committed capacity. The provided integration test checks this and source transaction ordering. |
| Two simultaneous reductions | A conflicting reduction writes neither metadata nor availability. The valid competing reduction remains visible after reconnect. |
| Adjacent, nested, ended, cancelled and active intervals | Only simultaneously live eligible holds consume capacity. Verify boundary timestamps and repeat with the server timezone different from the browser. |
| Status deactivation, cancellation and ambiguous responses | Confirm a booking cannot start after a serialized OFFLINE mutation. Two cancellation attempts keep one transition. Lost responses do not make the team assume cancellation or booking state; reconcile by REST before retry. |
| Owned garage, linked vehicle deletion | Persist add and patch, fetch as owner and a different user, and try deletion while a related row is inserted. The delete may succeed for an unused vehicle only; trips, battery logs, charges and incident rows must be preserved. |
| Trip log retry and rollback | POST twice concurrently with the same authenticated account, vehicle and request ID. Expect one stored record and one odometer increment. Force a trip insert failure with a disposable fixture and confirm the odometer transaction rolled back. Verify an older saved record, a foreign saved record, missing detail, and bounded paging with a consistent sort. |
| Provider sync data constraints | Use independent clients for same-open-quarantine-key contention and station authority precedence. Confirm partial or failed scans cannot mark absent stations, and tested replay does not create duplicates. |

## 3. Running services and browser journeys

- Start the backend and frontend against the isolated targets using the Live Trip runbook. Verify `GET /api/v1/health/live` and `/health/ready` when all dependencies are up, then interrupt Redis and PostgreSQL separately. In production-mode staging, Redis outage must fail closed. Record readiness recovery, teardown and pending connection behavior during a real SIGTERM and SIGINT drain.
- Exercise account registration, login, refresh, owner-only profile and garage API writes, and cache isolation across two browser accounts under a delayed old response. Use same-site web/API origins and verify cookies, cancellation, room rejoin and REST recovery. A user must never see the other user's trip or latest position.
- With disposable fixture data, exercise EV and scenic planning, valid and unavailable station states, then Live Trip start, pause, resume, reconnect, restart, complete and verify location removal outside the driving lifecycle. Check user-initiated SOS calling and truthful unavailable dispatch/incident history states. Approve actual profile, garage and saved-record UI wiring separately. Test mobile, tablet and desktop loading, keyboard navigation and GPS denial.
- Run production frontend and backend builds in that environment and record artifact versions. Before a multi-instance deployment, verify shared rate limiting and realtime distribution or restrict the release to the tested single-instance topology. Test backup restore separately from migration rollback.

## 4. Provider preflights and release record

Run bounded, operator-authorized tests with production-like configuration and no secrets in reports. For Ola confirm directions/steps, geocode credential separation and visible map attribution. For Open-Elevation and OpenWeather check outages, coverage and invalid dates. For Gemini confirm bounded retries and deterministic fallback. For OCM obtain source approval and verify authentication, rate limiting, attribution, keyset sequence, terminal scan, quarantine and data freshness before trial ingestion. Require timely, explicit operator evidence for any availability or reservation claim.

Record exact branch and commit, applied migration IDs, commands, statuses, fixture isolation, failure cases, provider dates and approvals. Require the actual browser, database, Redis and provider evidence before release. [Charging boundary](PHASE-2-CHARGING-PIPELINE-VERIFICATION.md)
