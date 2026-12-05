# Other-device infrastructure validation

**Phase 12 acceptance on the designated QA device.** Run these checks on a clean checkout of the candidate SHA. Use disposable fixtures and credentials approved for the check. Record the SHA, timestamps, service versions, expected and observed outcomes, and the first failed step. Identify each provider result as a fixture or live evidence. [Phase 12 handoff](../DOCS/PHASES.md#current-handoff)

## 1. Disposable PostgreSQL and Redis

Use a shell separate from any account with access to Neon or production. Export a fresh URL-safe disposable value as `POSTGRES_PASSWORD` before running the block.

```sh
git fetch origin main
git rev-parse HEAD origin/main
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" || exit 1
: "${POSTGRES_PASSWORD:?Set the disposable PostgreSQL password in this shell}"
docker run -d --rm --name safarai-final-qa-pg \
  -p 127.0.0.1:5433:5432 -e POSTGRES_USER=qa \
  -e POSTGRES_DB=safarai_final_disposable -e POSTGRES_PASSWORD \
  postgis/postgis:16-3.4-alpine
docker run -d --rm --name safarai-final-qa-redis \
  -p 127.0.0.1:6380:6379 redis:7-alpine
docker exec safarai-final-qa-pg pg_isready -U qa -d safarai_final_disposable
docker exec safarai-final-qa-pg psql -v ON_ERROR_STOP=1 -U qa -d safarai_final_disposable \
  -c 'SELECT current_database(), version(), postgis_full_version();'
docker exec safarai-final-qa-redis redis-cli ping

export DATABASE_URL="postgresql://qa:${POSTGRES_PASSWORD}@127.0.0.1:5433/safarai_final_disposable?schema=public"
export DIRECT_URL="$DATABASE_URL"
export REDIS_URL=redis://127.0.0.1:6380
export SAFARAI_INTEGRATION_DB=1
unset SAFARAI_INTEGRATION_ENDPOINT
pnpm install --frozen-lockfile
pnpm --filter @safarai/types build
pnpm --filter @safarai/backend exec tsx -e "import { assertIntegrationTarget } from './src/db/target-guard.ts'; assertIntegrationTarget(process.env)"
pnpm --filter @safarai/backend exec prisma migrate deploy --schema prisma/schema.prisma
pnpm --filter @safarai/backend exec prisma migrate status --schema prisma/schema.prisma
pnpm --filter @safarai/backend exec prisma migrate deploy --schema prisma/schema.prisma
pnpm --filter @safarai/backend exec prisma generate --schema prisma/schema.prisma
pnpm --filter @safarai/backend exec vitest run src/api-integration.test.ts \
  src/repositories/station.repository.integration.test.ts \
  src/services/station.capacity.integration.test.ts --minWorkers=1 --maxWorkers=1
```

Record all six applied migrations, the PostGIS index, the expense foreign key, the clean second deploy, and the guarded test results. On the upgrade fixture, try reads and writes for older trips without an expense or journal. Confirm an existing account reads an empty deletion status.

Rehearse the `0004` and `0003` down scripts in reverse order against a separate scratch database with only migrations `0001`–`0004` applied. Preserve one incompatible fixture in each refusal test. After testing the refusal, use a compatible copy for rollback. Deploy the full candidate again and confirm all six migrations apply. Rehearse an upgrade from `0005` with existing trip and SOS fixtures. Use a separate backup and restore exercise for `0005` and `0006`, which have no committed down migration. [Existing migration rehearsal](PHASE-2-DEFERRED-VALIDATION-PLAN.md)

## 2. Runtime and transactions

Start the production-mode API and a production frontend build on the other device. Supply separate test JWT secrets and an exact same-site web/API CORS origin. A test build may use loopback. Use a real HTTPS staging origin for secure-cookie acceptance.

```sh
pnpm --filter @safarai/backend build
NODE_ENV=production pnpm --filter @safarai/backend start
# In another shell with the disposable web build configuration
pnpm --filter @safarai/frontend build
pnpm --filter @safarai/frontend start
curl --fail http://localhost:5000/api/v1/health/live
curl --fail http://localhost:5000/api/v1/health/ready
```

On the disposable device, pause Redis to create a sustained interruption. Record liveness staying 200 and readiness and authenticated operations failing closed with 503. Resume Redis and capture recovery. Separately restart Redis and confirm refresh-cookie rotation, concurrent refresh claims, socket reconnect, and REST reconciliation from server-confirmed state.

| Fixture scenario | Expected outcome |
| --- | --- |
| Two users contend for the final local hold | At most one new committed hold. Half-open intervals permit adjacent bookings. |
| Booking races with capacity reduction or deactivation | Both paths serialize through the station lock. Peak overlapping occupancy remains within committed capacity and blocked operations leave no partial write. |
| Completion retries and rollback | Two identical requests contribute mileage once. A failed distance write rolls back the vehicle increment. A reported zero and decimal distance survive reload and a new process. |
| Owner and outsider join two Socket.IO clients | Only the owner receives state and location. After reconnect, compare REST and received versions. Completion or cancellation clears the stored fix. |
| SOS, expense and journal reload | A second process reads owned rows, and an outsider receives 404. Exercise a soft-expired incident and run the purge path. Check a removed expense and a cleared note. |
| Privacy request | Repeated submissions preserve the first timestamp. Verify the operator workflow with fixture accounts before enabling public handling. |
| Signals and dependency failures | Verify real TERM and INT drain with a pending HTTP request, a connected socket, DB and Redis failures, and a bounded job shutdown. |

## 3. Provider and browser acceptance

Use the guarded disposable target and approved provider credentials. Record Open Charge Map source and license, page cursor, terminal and partial outcomes, retry limits and quarantine. Run the bounded job only when its target is confirmed. Run twice and compare provider IDs, provenance, counts and authority preservation.

```sh
pnpm --filter @safarai/backend sync:charging-directory
```

Check a real EV route with an approved mapping provider, compatible charging candidates, elevation, weather and a deliberate provider outage. Keep missing observations unknown. Verify that directory entries carry no live availability or operator confirmation without authoritative evidence.

Run Chrome flows with two accounts at 375, 768, 1024 and 1440 px. Exercise register and login, account switching, vehicle setup, guest and signed-in planning, saved and live trips, GPS permission and denial, private notes, expenses, SOS and deletion requests. Test keyboard, focus, reduced motion and both color schemes. Check CSP, CORS and cookie attributes on the staged HTTPS origin. Validate backups, restore, monitoring, credential rotation and release approval independently of building or merging code.
