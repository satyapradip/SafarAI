# SafarAI release baseline reconciliation

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the release checklist](07-mvp-and-release.md) and [test evidence](06-testing-evidence.md).


2026-12-05 · Inspection and staging proposal · Approval pending

## Git baseline and release recommendation

| Item | Verified result |
| --- | --- |
| Checkout | `E:\SafarAI`, branch `main`, full history |
| HEAD and local upstream `origin/main` | `c9e3e0e43efad0a01dcbd678965de830c7b6ab07` |
| Live remote | Read-only `git ls-remote --symref origin HEAD refs/heads/main` returned the same SHA for remote HEAD and `main` |
| Origin fetch and push | `https://github.com/satyapradip/SafarAI.git` |
| Recorded CI checkpoint | `994e3d2d857fda2c9ff00ab50624ec4f8aba3311`, immediate parent of HEAD |
| Phase 2 base | `cdd4ea1203d4c4d7ac025bfe2fccbe269b6918e7`, ancestor of both checkpoints |

The base-exclusive history is linear. The 27 existing feature commits end at `21d9424`, as inventoried in the [integration manifest](../../AUDIT/FINAL-MAIN-INTEGRATION-MANIFEST.md). The subsequent commits account for every increment:

| Count from base | Commit | Change |
| --- | --- | --- |
| 28 | `2b01c3a` | Owned release workflows and runtime dependency patches. This is the exact 28-commit cutoff for this base. |
| 29 | `36964d5` | Frontend release design |
| 30 | `eb4b2f3` | Offline verification and integration documentation |
| 31 | `7bfb6f4` | Landing artwork test correction |
| 32 | `aa05105` | Primary-action contrast correction |
| 33 | `994e3d2` | Branding and persistent themes. Documented passing CI checkpoint. |
| 34 | `c9e3e0e` | Archive PR #4. Adds or updates 92 documentation files and adds `frontend/src/components/landing/RouteIllustration.tsx`. |

The release-to-HEAD diff contains that single commit. It changes QA guidance and other documentation and adds a React source file. Search found only the component definition, with no import or route usage. The TypeScript source addition still belongs to the candidate build surface. The diff includes no dependency, workflow, deployment configuration, or backend changes. The older report incorrectly characterized this as documentation-only. Historical CI evidence belongs to `994e3d2`. Recommend `c9e3e0e` as the next candidate if the owner approves the source and documentation delta, then capture fresh evidence on the approved SHA. If the 28-commit count was intended to identify a distinct release, confirm that baseline explicitly. [Recorded test evidence](../../AUDIT/FINAL-TEST-EVIDENCE.md)

## Working tree and secret review

- Before writing this report, `git status --porcelain=v1 -uall` showed 1 tracked modified path, 0 staged paths and 0 untracked paths. `.gitignore` contains two local additions for `frontend/.env` and `backend/.env`. Classify it as existing user configuration work and preserve it. Both rules are redundant with the existing basename-wide `.env` rule. No obsolete or unrecognized worktree changes were found. This report is the only intended new path.
- Both local service `.env` files are ignored. `.env.local` and `.env.*.local` patterns apply, but test paths `.env.staging`, `backend/.env.staging`, and `frontend/.env.production` were unprotected. Propose a later `.env.*` rule with explicit exceptions for reviewed examples. `.gitignore` does not filter Docker build inputs.
- Current and reachable-history filename checks across local refs matched only the two tracked `.env.example` templates among checked environment, key/cert, dump, database, upload/evidence directory, log, temp, dependency, and cache patterns. Migration SQL is tracked schema source. No upload handler or object-store integration surfaced in the application scan. Filename checks cannot rule out private data in arbitrarily named files, archived audit prose, binary assets, or remote refs outside this checkout.
- Targeted all-ref diff-pattern and current-tree pattern checks for common private-key headers and token formats found no additional matches. This was a limited screen and no dedicated secret-scanning CLI was available on PATH. `CLAUDE.md` documents a hardcoded Ola Maps client fallback at `128372b` in `frontend/src/lib/olamaps.ts`. Current client source uses the public environment variable. Development-only database/JWT defaults are also checked in and the production config rejects the known defaults. Treat the historical Ola credential as exposed until provider-side evidence confirms revocation. Run a full-history redacted secret scan, including archived audit files, before staging approval. No credentials were printed.

### Ola Maps owner checklist

1. Identify the old credential in the provider console by key ID, confirm affected environments and review usage, restrictions and billing alerts. Revoke it there and retain a timestamped record without key material. Verify revocation with provider-side status or an approved isolated smoke check.
2. Issue separate staging credentials. Restrict the browser credential to approved web origins and needed public APIs, and restrict the server credential to required routing scopes and egress identities where supported. Register quotas and monitoring.
3. Update `NEXT_PUBLIC_OLA_MAPS_API_KEY` in the staging frontend build configuration and in ignored `frontend/.env` only if the owner chooses to use it for local QA. Rebuild the frontend so the replacement is embedded. Consumer is `frontend/src/lib/olamaps.ts`.
4. Update `OLA_MAPS_API_KEY` in the staging API runtime secret store and in ignored `backend/.env` only if needed for owner-managed local QA. Redeploy that runtime after approval. Readers include `backend/src/config/index.ts`, `backend/src/services/routing.service.ts`, and the Ola provider adapter. Check any hosting, CI, and local override stores outside Git for copies. No checked-in workflow reference was found. The root and backend `.env.example` entries are documentation placeholders.
5. Confirm browser autocomplete/places on the approved origin and server routing on the isolated target. Verify the browser build and logs exclude the server credential. Keep evidence to credential identifiers, status, and dates.

## Deployment and Docker proposal

| Area | Current contract and proposed staging design |
| --- | --- |
| Toolchain | `.nvmrc` pins Node `24.22.1`, root allows Node 24, `packageManager` pins `pnpm@11.22.0`, and `pnpm-lock.yaml` is canonical. CI installs with `pnpm install --frozen-lockfile`. Build workspace types before filtered builds or use `pnpm build` through Turbo. |
| Web image | Use a separate multi-stage Node image with workspace dependencies. `pnpm --filter @safarai/frontend build` then package `next start` on port 3000 with its dependencies. Standalone output is currently disabled. If approved later, enable it and verify monorepo tracing plus inclusion of `public`, `.next/static`, shared packages and fonts. Pass only public browser configuration into the build. |
| API image | Multi-stage Node build with generated Prisma client, workspace types, `pnpm --filter @safarai/backend build`, and production dependencies including compatible Prisma and argon2 native artifacts. Runtime entry is `node dist/index.js`. Use the same OS family across stages; run both web and API as non-root on unprivileged ports with minimal writable cache/temp paths. |
| Compose | Existing `docker-compose.yml` defines only PostgreSQL/PostGIS 16 and Redis 7 with named volumes, published ports, and local development settings. Proposed staging services are HTTPS ingress, web, API, one-shot migration and optional bounded OCM job, plus dedicated PostgreSQL/PostGIS and Redis if self-hosted. Separate ingress and private service networks. Publish only the TLS edge; keep API, web, PostgreSQL and Redis off host interfaces. |
| Image context | Add a root `.dockerignore` before any root-context build. Recursively exclude live env files, Git metadata, secrets/key files, local DB state, dumps, uploads, logs, audit scratch, caches and generated dependency/build trees. Verify exclusion with a harmless fixture and preserve workspace manifests, lockfile, source, migrations and assets. Use runtime secret injection for server configuration. If using mounted secrets, map them explicitly to the app environment because the current app consumes environment variables. Keep secrets out of image args, layers, rendered config output and source control. |
| PostgreSQL | Prisma uses `DATABASE_URL` and `DIRECT_URL`. Use a dedicated staging project/database and roles with restricted network access, TLS for managed connections, verified PostGIS, and separate runtime and migrator privileges. Run `prisma migrate deploy` in a one-shot task with CLI and migration files present, after independently verifying both endpoints. API startup only connects. Persist self-hosted database data with backup/restore evidence; use fresh disposable fixtures. The existing integration guard accepts matching loopback endpoints or explicitly identified disposable Neon, so run the guarded suite from the QA host against loopback or use approved Neon. A Compose service hostname is outside that guard's supported targets. |
| Redis | Dedicated staging instance/ACL and TLS where supported. Redis backs revocation/refresh and trip intents; the production client has bounded commands, reconnects and fails closed with 503. Verify persistence/restart behavior for security state and use an isolated named data volume if self-hosting. An index or key prefix alone is insufficient isolation. |
| HTTPS, CORS and realtime | Prefer one staging HTTPS origin routing `/api/v1` and `/socket.io` to the API, with remaining routes to the web app. If using separate hosts, keep them same-site and set the exact browser origin in `CORS_ORIGIN` for Express, auth origin checks, and Socket.IO. Preserve credentialed cookies (`Secure`, `HttpOnly`, `SameSite=Strict` for production refresh), polling and WebSocket Upgrade. Configure the exact trusted proxy hop count, sanitize forwarded headers and test client IP handling. Start with one API replica. Verify shared Socket.IO delivery and polling affinity before scaling. |
| Health and shutdown | API exposes `/api/v1/health/live` and `/api/v1/health/ready`; readiness checks PostgreSQL and Redis, and remains separate from process liveness. Use dependency health probes and gate traffic on readiness. Probe a stable web route. Exec-form startup passes TERM/INT, then the API stops the incident timer, drains HTTP/sockets, closes Redis and disconnects Prisma under a deadline. Align Compose stop grace with that deadline. |
| Jobs and storage | API schedules expired SOS incident purging every 15 minutes. `sync:charging-directory` is a separately invoked bounded OCM job with a Redis lease. Its entrypoint does not call the integration target guard. Before any run, independently verify the database and Redis targets and enforce the guard in the launching workflow using the same environment. No upload backend or persistent application filesystem was identified. SOS, trips, and private records are PostgreSQL data. Confirm this scope with the owner before staging and keep all fixtures synthetic. |

Docker Desktop and backend processes were visible. The installed Docker CLI is `29.10.1` at `C:\Program Files\Docker\Docker\resources\bin\docker.exe`, outside the observed PATH. The sandbox version query reached the Linux Engine named pipe and received access denied. The elevated read-only retry stalled and was cancelled without a server response.

## Staging configuration inventory

Presence was checked in ignored root and per-service `.env` files and relevant process variables without returning values. The root file is absent. Local values establish neither staging ownership nor correctness. Examples below use placeholders. Supply production-mode staging configuration from a dedicated environment rather than importing this checkout's local files.

| Variable or setting | Consumer / phase | Requirement | Local finding | Example format |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Frontend build | Required for remote staging | Present, HTTP loopback with `/api/v1` | `https://<staging-host>/api/v1` |
| `NEXT_PUBLIC_WS_URL` | Frontend build | Optional when the API origin serves sockets | Present, HTTP loopback | `https://<staging-host>` |
| `NEXT_PUBLIC_OLA_MAPS_API_KEY` | Frontend build | Required for live browser Ola acceptance | Present, scope and replacement unverified | `<restricted-staging-browser-key>` |
| `NEXT_PUBLIC_APP_NAME` | Frontend template | Optional, no direct runtime reader found | Present | `<app-label>` |
| Public API origin | Ingress and frontend build | Required | Approved hostname/TLS unknown. No independent backend public-origin variable identified. | `https://<staging-host>` |
| `NODE_ENV` | API runtime | Required for staging parity | Present, local file uses a non-production mode | `production` |
| `PORT` | API runtime | Default available | Present | `5000` |
| `CORS_ORIGIN` | API runtime | Required for staged browser auth/realtime | Present, loopback | `https://<staging-web-host>` |
| `TRUST_PROXY_HOPS` | API runtime | Required if trusting client IP from ingress | Unset, defaults to zero | `<exact-trusted-hop-count>` |
| `DATABASE_URL` | API runtime / Prisma | Required | Present, remote and unclassified | `postgresql://<runtime-role>:<secret>@<staging-db>/<database>?sslmode=require` |
| `DIRECT_URL` | Prisma migration / guarded integration | Required | Present, remote and unclassified | `postgresql://<migrator>:<secret>@<staging-direct-db>/<database>?sslmode=require` |
| `REDIS_URL` | API runtime | Required in production mode | Present, remote and unclassified | `rediss://<role>:<secret>@<staging-redis>:<port>` |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | API runtime | Both required | Both present, staging provenance and independence unverified | `<distinct-random-staging-secret>` each |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | API runtime | Optional defaults | Both present | `15m`, `7d` |
| `OLA_MAPS_API_KEY` | API runtime | Required for Ola routing acceptance | Present, replacement and scope unverified | `<restricted-staging-server-key>` |
| `OLA_MAPS_BASE_URL` | API runtime | Optional provider default | Unset | `https://<approved-ola-host>/<routing-path>` |
| `OPEN_CHARGE_MAP_API_KEY` | API job runtime | Required for authenticated live OCM acceptance | Present, permission unverified | `<staging-ocm-key>` |
| `OPENWEATHER_API_KEY` | API runtime | Optional for core, required for approved live weather check | Unset | `<staging-weather-key>` |
| `OPENWEATHER_BASE_URL` | API runtime | Optional provider default | Unset | `https://<approved-weather-host>/<api-path>` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | API runtime | Optional for core, key required for live AI acceptance | Both present, approved access and model unverified | `<staging-ai-key>`, `<approved-model-id>` |
| `OSRM_API_URL`, `OPEN_ELEVATION_API_URL` | API runtime | OSRM opt-in, elevation default available | Both present, provider targets and permissions unverified | `https://<approved-provider-host>/<path>` |
| `ROUTE_CACHE_TTL_SECONDS`, `ROUTE_ENDPOINT_TOLERANCE_METERS`, `ROUTE_DEADLINE_MS` | API runtime | Optional routing defaults | All unset | `1800`, `5000`, `8000` |
| `USABLE_CAPACITY_FRACTION`, `PLANNING_CONSUMPTION_ESTIMATE_KWH_PER_KM` | API runtime | Optional documented planning assumptions | Both unset | `0.92`, `0.145` |
| `LOG_LEVEL`, `DEMO_MODE` | API runtime | Log level optional, demo must be off | Log level present, demo unset and defaults off | `info`, `false` |
| `SAFARAI_INTEGRATION_DB`, `SAFARAI_INTEGRATION_ENDPOINT` | QA runner / guarded job | Opt in only for approved disposable QA. Endpoint required only for disposable Neon. | No approved target supplied | `1`, `ep-<disposable-neon-id>` |
| `SAFARAI_PHASE1_ENDPOINT` | Legacy development target guard | Keep legacy Phase 1 migrations and reset outside this staging workflow | Present in local backend file | `ep-<phase1-development-id>` |
| Upload/storage credentials | Staging infrastructure | Currently no object store required by the inspected application | No configured integration identified | If scope changes, `<isolated-staging-container>` with restricted credentials |

Next.js embeds the directly referenced `NEXT_PUBLIC_*` values in browser JavaScript at build time. An API base must include `/api/v1`. The socket override accepts the origin and defaults to the API origin when absent. A staging host change requires a rebuild when using these variables. Only the explicitly browser-facing restricted Ola key belongs in that build. Use a fresh filtered frontend build for staging or verify that Turbo forwards and hashes every public build input. The current `turbo.json` does not explicitly list them in the build task.

## Release validation matrix

These checks are planned. The handoff describes existing commands and disposable fixtures. Use its `assertIntegrationTarget` preflight before migrations or loading the guarded integration suites. Record the exact SHA, versions, isolated target approval, test counts, timestamps, first failing step and live-vs-fixture evidence. [Other-device validation](../../AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md)

| Area | Existing command or evidence to collect after approval | Acceptance |
| --- | --- | --- |
| Frontend and backend builds | `pnpm install --frozen-lockfile`, then `pnpm build` as CI does. Individual scripts are `pnpm --filter @safarai/frontend build` and `pnpm --filter @safarai/backend build` after building types. Generate Prisma via `pnpm db:generate` when needed. | Clean production artifacts at candidate SHA, expected staging endpoints, no embedded server secrets. |
| Static checks and unit tests | `pnpm typecheck`, `pnpm lint`, `pnpm test` | All pass. Record failures and skips with their reasons. |
| Database and integration | `pnpm --filter @safarai/backend exec prisma migrate deploy --schema prisma/schema.prisma` on disposable target, then `migrate status` and repeat deploy as documented. Run `pnpm --filter @safarai/backend exec vitest run src/api-integration.test.ts src/repositories/station.repository.integration.test.ts src/services/station.capacity.integration.test.ts --minWorkers=1 --maxWorkers=1`. | Six migrations, PostGIS check and index, fresh and `0005`-upgrade fixture runs, no-op second deploy, rollback/refusal and backup/restore rehearsals per handoff, required database cases exercised. |
| API health and Redis | `health.routes.test.ts`, `redis-failure.test.ts` and a real isolated Redis outage/recovery. Probe `/api/v1/health/live` and `/api/v1/health/ready`. | Healthy 200s; outage keeps liveness up while readiness and dependent operations return 503, then recover. Confirm revocation behavior after restart and bounded process shutdown. |
| Auth, authorization and isolation | `auth.security.test.ts`, `account-writes.test.ts`, `trip-route.ownership.test.ts`, `vehicle-battery.ownership.test.ts`; two-account browser sessions over HTTPS. | Refresh rotation, foreign-owner denial, secure cookies, exact origin checks, cache cleared on account switch, private journal/expense/SOS and location inaccessible to outsider. |
| Trip planning and routing | `route.service.test.ts`, `route-geometry.test.ts`, `ev-inputs.test.ts`; approved live-provider route plus outage. | Deterministic route and energy calculations; validated inputs; missing observations stay null or explicitly unknown, never fabricated zero. Distinguish live, verified, estimated, cached, stale and unavailable evidence. |
| Charging discovery and booking | `station.search.test.ts`, `station.available-filter.test.ts`, `station.slot-hold.test.ts`, guarded booking concurrency suite above; separately approve `pnpm --filter @safarai/backend sync:charging-directory`. | Check OCM licensing, provenance, retry and partial outcomes, and repeat-run idempotence. Confirm concurrent local holds respect capacity, expose no invented availability, and carry no implied operator reservation. |
| Socket.IO and Live Trip | `socket.security.test.ts`, `live-trip.routes.test.ts`, `live-trip.service.test.ts`, frontend `live-trip.test.ts`; staged polling, upgrade, reconnect and REST recovery with two accounts. | Owner-only state/location, documented transition and version checks, server-authoritative recovery, terminal location cleanup. |
| SOS | `sos.test.ts`, `sos.ownership.test.ts`, `sos.logging.test.ts`; synthetic incident browser flow. | Only documented `112` and `1033` options, no dispatch claim or live emergency call, ownership and expiry enforced, no private location in logs. |
| Rate limits and errors | `rate-limit.test.ts`, `r1e-validation.test.ts`, `redis-failure.test.ts`; repeat requests through real TLS ingress. | Correct proxy/client-IP keying, bounded 429/503 responses and no secret or location leakage. |
| Uploads / storage | No upload endpoint identified. Verify negative scope and database backup permissions. | Synthetic fixtures, staging-only access and tested restore. If uploads enter scope, add file validation, authorization, private reads and retention coverage before enabling them. |

## Priorities and approval gates

| Priority | Open item | Acceptance criteria |
| --- | --- | --- |
| P0 | Candidate and worktree | Owner confirms the exact candidate (recommend `c9e3e0e`) and the meaning of the 28-commit cutoff. Implementation begins from a clean approved checkout with existing `.gitignore` work preserved. |
| P0 | Isolation, credentials and Docker | Owner confirms staging web/API hostname, DNS/TLS and ingress permission, PostGIS-capable database and direct migration target, Redis instance and ACL, staging JWT secrets in the approved store, storage scope, and no production access. Record Ola revocation and replacements. Obtain a successful version response for the local Docker Engine before any build. |
| P1 | Container and runtime readiness | Approve Dockerfile(s), Compose and `.dockerignore` implementation. Verify hardening, approved HTTPS build inputs, exact CORS and proxy settings, secret injection, DB/Redis startup, migrations and dependency failure behavior. Record provider permission and quota for each live check. |
| P1 | Clean release evidence | Run the matrix on the approved SHA with guarded disposable targets, plus Phase 12 manual accessibility, privacy operations and restore evidence before pilot approval. |
| P2 | Repository hygiene and tooling | With separate approval, normalize environment ignore patterns and example handling, make Docker CLI discoverable on the QA PATH, and record redacted full-history scan evidence as a prerequisite to staging approval. |

First approve the candidate and identify an isolated QA checkout. Next confirm resource ownership and permissions, DNS/TLS, and revocation evidence without sending secret values. Review the proposed image and Compose changes before authorizing implementation. Only after the clean-checkout and isolation gates pass should the approved operator build and validate staging. This audit created the report only. Build, migration, service startup, database connectivity and deployment results remain pending.
