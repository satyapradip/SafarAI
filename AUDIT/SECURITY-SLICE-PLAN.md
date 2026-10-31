# SafarAI — Security Slice: Safety Review and Implementation Plan

Date: 2026-10-31 · Branch `feat/ui-foundation` · HEAD `9de2dc9` · status: **PLAN ONLY, awaiting approval**.
Decision D7 (security before redesign, bounded slice). Nothing in this document has been implemented.

## 1. Credential and infrastructure safety review

| Item | Finding | Action owner |
|---|---|---|
| Redis credential | Exposed in the previous session's output (audit command). Not written to any file. | **You**: rotate (confirmed you will) |
| Ola credential | Committed in `128372b`; in history on every remote branch | **You**: rotate (confirmed); new browser key must be domain-restricted and separate from the backend key |
| `backend/.env` `REDIS_URL` | Holds a `redis-cli -u …` command, not a URL (established in Phase 0; **not re-inspected**) | **You**: replace with a `redis://` / `rediss://` URL when rotating. After this slice the backend refuses to start with a malformed value (§4.2) |
| `.env` files | Not read, printed or edited in this slice. Only variable *names* were listed in Phase 0 | — |
| Shared infrastructure | Backend `.env` targets remote Neon Postgres and a remote Redis. This slice does **not** start the backend against them | — |
| Local infra (D6) | `docker-compose.yml` defines `postgis/postgis:16-3.4-alpine` and `redis:7-alpine`. Docker Desktop is **not running** on this machine | **You**: start Docker Desktop when we reach live tests (not needed for this slice) |
| Database migrations | None in this slice. `initDatabase()` only calls `prisma.$connect()` (its log line "schema synchronized" is misleading) | — |
| New credentials needed | **None** for this slice | — |
| Destructive operations | **None**. Lockfile changes are reversible (§7) | — |

## 2. Advisory verification (pnpm audit --prod, 12 findings) and real exposure

Installed versions were resolved from each workspace's `node_modules`, ranges from the registry.

| Advisory | Package (installed → fixed) | Path | Exposure in SafarAI today | Compatible fix |
|---|---|---|---|---|
| GHSA-2464-fhr4-w9xw (critical) RCE via Image Optimization with SVG, glibc Linux | next 16.3.8 → ≥16.4.1; sharp 0.35.4 → ≥0.35.5 | frontend | `next/image` not used, no `images` config, SVG not enabled; `/_next/image` endpoint still exists on self-host | `next 16.4.3` (requires `sharp ^0.35.5`) |
| GHSA-673q-mjm6-r5xr (critical) RCE in `use cache` | next | frontend | No `'use cache'` in code; advisory says upgrade regardless | same |
| GHSA-p3m5-59mp-jv5r (high) DoS via Server Actions | next | frontend | No `'use server'` in code | same |
| GHSA-wq5f-xc86-pv6w (high) librsvg in sharp | sharp 0.35.4 → 0.35.5 | next>sharp | as above | via next 16.4.3 |
| GHSA-68fv-2mgg-jv7q (high) event-loop DoS | source-map-js 1.2.1 → 1.2.2 | next>postcss (build-time) | build tooling only | `postcss@8.5.23` allows `^1.2.1` → lockfile refresh |
| GHSA-jqcg-44mw-7w3h (critical) IP spoofing with IPv4-mapped/zero-prefix IPv6 trust subnets | proxy-addr 2.0.7 → 2.0.8 | backend>express | `app.set('trust proxy', TRUST_PROXY_HOPS)` uses a **hop count**, not subnets → trigger not reachable | express `4.22.3` allows `~2.0.7` → 2.0.8 |
| GHSA-27r3-jxmh-p828 (high) DoS trailing bytes | body-parser 1.20.6 → 1.20.9 | backend>express | `express.json` / `urlencoded` in use → **exposed** | express 4.22.3 allows `~1.20.5` → 1.20.9 |
| GHSA-x5fp-wj9c-mxmx, GHSA-4mjr-xmp4-gh2g, GHSA-6pq8-jhm2-2vcw (moderate) | qs 6.15.3 → ≥6.16.1 | backend>express, body-parser | `urlencoded({extended:true})` and query parsing → **exposed** | express 4.22.3 / body-parser 1.20.9 allow `~6.16.0` → 6.16.2 |
| GHSA-2gc4-cqfq-p2gv (high) Engine.IO revision mismatch → crash | engine.io 6.6.9 → ≥6.6.10 | backend>socket.io | Socket.IO server is public → **exposed** | socket.io `4.8.4` allows `~6.6.0` → 6.6.11 |
| GHSA-mrhx-c7xc-m3w5 (high) memory exhaustion on large arrays without length limit | zod 3.25.76 → ≥**4.6.6** | backend, frontend, packages/types | Request bodies capped at 1 MB (`app.ts`), routes rate-limited; 9 request-facing array schemas have no `.max()` | **No compatible fix**: requires zod 4 (major, API changes across all shared schemas). See decision S1 |

## 3. Proposed changes — dependencies
Exact edits:
| File | Change |
|---|---|
| `frontend/package.json` | `"next": "16.3.8"` → `"16.4.3"` (stays exact-pinned) |
| `backend/package.json` | `"express": "^4.19.2"` → `"^4.22.3"`, `"socket.io": "^4.7.5"` → `"^4.8.4"` |
| `pnpm-lock.yaml` | Regenerated for the above plus range-respecting refresh of `proxy-addr`, `body-parser`, `qs`, `engine.io`, `source-map-js`, `sharp` |

Commands (pnpm 11.22, verified against pnpm docs):
```sh
pnpm --filter @safarai/frontend add next@16.4.3
pnpm --filter @safarai/backend add express@^4.22.3 socket.io@^4.8.4
pnpm -r update proxy-addr body-parser qs engine.io source-map-js sharp   # within declared ranges, no overrides
pnpm audit --prod                                                          # expect only the zod advisory left
```
No `overrides` are added unless a transitive package does not move; if that happens I stop and ask. `socket.io-client`, React, Prisma and lint plugins are not touched.

## 4. Proposed changes — Redis

### 4.1 Problems (from code)
1. `REDIS_URL: z.string()` accepts any text (`config/index.ts:30`).
2. `db/redis.ts` falls back to an in-process `Map` in **every** environment, and on any command error even while connected → security state fails **open** in production (a revoked/denylisted token is checked against an empty map).
3. `/health` reports `"in-memory fallback"` with HTTP 200 and `status: "UP"`.

### 4.2 Fix
| File | Change |
|---|---|
| `backend/src/config/index.ts` | `REDIS_URL` must parse as a URL with protocol `redis:` or `rediss:` (credentials allowed in the URL, value never echoed — same pattern as `providerBaseUrl`, error names the variable only). In production, `REDIS_URL` must be set explicitly (added to the names-only refusal list like `DATABASE_URL`). |
| `backend/src/db/redis.ts` | Keep the exported interface (`get`, `set`, `del`, `exists`, `isConnected`) so the 15 test files that mock it are unaffected. In development/test: unchanged in-memory fallback. In production: **no in-memory fallback** — when Redis is not connected or a command fails, throw a `ServiceUnavailableError` (existing error → 503 envelope). Add `waitUntilReady(timeoutMs)`. |
| `backend/src/index.ts` | In production only: `await redis.waitUntilReady(5000)` before `listen`; on failure log names-only reason and exit 1 (fail fast at deploy). Fix the misleading "schema synchronized" log text. |
| `backend/src/controllers/health.controller.ts` | Same response shape. `services.redis`: `healthy` / `unavailable` / `in-memory (development only)`. In production, `status: "DEGRADED"` and HTTP 503 when DB or Redis is unavailable (decision S3). |

Effect on auth (fail closed in production): refresh, logout denylist and revocation checks return 503 during a Redis outage instead of silently accepting tokens. Trip intents return 503 instead of being stored in one process.

## 5. Tests to add/update
| File | Cases |
|---|---|
| `backend/src/config/index.test.ts` (update) | malformed `REDIS_URL` (a CLI string, `http://…`, empty) rejected with the name only, value absent from message; `redis://` and `rediss://` with credentials accepted (built at runtime with `credentialUrl()` from `middleware/__fixtures__/dummy-credentials.ts`, per GitGuardian rule); production requires explicit `REDIS_URL`; `strongEnv` gains a `REDIS_URL` |
| `backend/src/db/redis.test.ts` (new) | ioredis mocked: dev falls back to memory; production throws `ServiceUnavailableError` when disconnected and when a command rejects; TTL behaviour of memory store; `waitUntilReady` resolves/rejects |
| `backend/src/routes/auth.security.test.ts` (extend) | production + Redis failure → refresh and authenticated request answer 503, never 200 |
| `backend/src/controllers/health.controller.test.ts` (new) | shape preserved; 503 + DEGRADED in production when Redis unavailable; 200 in development |
| `frontend` | none new; existing 496 must pass on next 16.4.3 |

## 6. Verification gates
`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm --filter @safarai/frontend build`, `pnpm --filter @safarai/backend build`, `pnpm audit --prod`, a GitGuardian-style self-check (`git diff | grep` for credential patterns), and a browser smoke of the production frontend build (390/1440) for Next regressions. Optional, only if you start Docker Desktop: backend against local compose Redis to prove connect, fail-closed on `docker stop safarai_redis`, and recovery.

## 7. Rollback
- Dependencies: `frontend/package.json`, `backend/package.json` and `pnpm-lock.yaml` are clean in git today (last lockfile commit `3272c37`). Rollback = revert those three files to HEAD **only with your approval** (no `git restore` without it), then `pnpm install --frozen-lockfile`.
- Redis/config/health: isolated to 4 source files + tests; reverting them restores today's behaviour. No data, schema or `.env` change to undo.
- Nothing is committed; you review the diff before any commit.

## 8. Risks
| Risk | Mitigation |
|---|---|
| Next 16.3.8 → 16.4.3 minor-level behaviour changes | Read the 16.4 upgrade notes in `node_modules/next/dist/docs/` (frontend/AGENTS.md rule) before upgrading; full build + browser smoke |
| express 4.22.3 / qs 6.16 stricter parsing | Backend 1,143 tests incl. validation suites |
| Your local backend stops starting until `REDIS_URL` is a real URL | Intended; you are rotating it anyway. Development keeps the memory fallback once the URL is valid |
| Production outage of Redis now returns 503 for auth | Intended fail-closed posture; visible in `/health` |
| Zod advisory remains | Decision S1 |

## 9. Decisions needed
| # | Question | Recommendation |
|---|---|---|
| S1 | Zod advisory: no 3.x patch exists | **This slice**: add `.max()` to the 9 request-facing arrays (`dietaryPreferences` and `interests` in `itinerary/index.ts:171-172`, `plan/trip-plan.ts:112-113`, `trip/index.ts:179-180`; `supportedConnectorsSchema` `plan/charging.ts:35`; station `connectorTypes` `station/index.ts:69,90`) with limits far above legitimate use (enum arrays ≤ 32). This tightens validation only for abusive payloads. **Separate later slice**: migrate to zod 4 across `packages/types`, backend and frontend |
| S2 | Fail closed in production when Redis is unavailable | Yes (as above) |
| S3 | `/health` returns 503 + `DEGRADED` in production when a dependency is down | Yes (shape unchanged; only status code and value in production) |
| S4 | `@next/eslint-plugin-next` is `^15.5.27` while Next is 16 | Leave for now (not a security issue); note for Phase 2 |

---

## 10. Implementation results (2026-10-31)

Approved: S1, S2, S3 (with liveness/readiness split), S4 deferred. Not committed or staged.

### 10.1 Deviations from the plan, with reasons
| Plan | Implemented | Reason |
|---|---|---|
| `.max()` on 9 arrays | `boundedRequestList()` length gate before element validation | Measured: in zod 3 an array's `.max(32)` still produced 10,001 issues for 10,000 invalid elements; the gate yields 1 |
| Production: exit if Redis not ready at startup | Process stays alive; `/health/ready` is 503 until Redis answers; client reconnects with backoff | S3 condition: Redis must affect readiness, not liveness (an exit would restart-loop during an outage) |
| `/health` 503 + DEGRADED in production | `/health` keeps 200 and its shape; new `/health/live` and `/health/ready` carry the status codes | Preserves the existing contract; `/health` may already be a liveness probe |
| — | `optionalAuthenticate` passes 503 on (`auth.middleware.ts`) | Otherwise a signed-in caller is silently downgraded to a guest during an outage |
| — | `backend/vitest.config.ts` pins `REDIS_URL` to `redis://127.0.0.1:1` | Tests load `backend/.env`; with a valid URL there they would contact the shared Redis (D6). Same pattern as the existing `DATABASE_URL` pin |

### 10.2 Dependency versions (lockfile)
| Package | Before | After |
|---|---|---|
| next | 16.3.8 | 16.4.3 |
| sharp (via next) | 0.35.4 | 0.35.5 |
| source-map-js (via postcss) | 1.2.1 | 1.2.2 |
| express | 4.22.2 (range ^4.19.2) | 4.22.3 (range ^4.22.3) |
| body-parser | 1.20.6 | 1.20.9 |
| qs | 6.15.3 | 6.16.2 (express, body-parser); 6.17.1 (superagent, dev) |
| proxy-addr | 2.0.7 | 2.0.8 |
| socket.io | 4.8.3 (range ^4.7.5) | 4.8.4 (range ^4.8.4) |
| engine.io | 6.6.9 | 6.6.11 |
| base64id | 2.0.0 | removed (no longer a socket.io dependency) |
| zod | 3.25.76 | 3.25.76 (unchanged; S1 mitigation) |

`pnpm audit --prod`: before 12 advisories (3 critical, 6 high, 3 moderate); after 1 (high, zod GHSA-mrhx-c7xc-m3w5, mitigated). The lockfile contains no version inside any fixed advisory's vulnerable range.

### 10.3 Verification
- Tests: backend 1,184 passed / 12 skipped (was 1,143); frontend 496; `packages/types` 414. New: `db/redis.test.ts` (11), `routes/redis-failure.test.ts` (8), `routes/health.routes.test.ts` (12), `config/index.test.ts` (+10 cases), `request-list-limits.test.ts` (20).
- Typecheck and lint: clean (frontend: the 4 pre-existing `<img>` warnings).
- Builds: backend `tsc`, frontend `next build` (Next 16.4.3, 17 routes).
- Browser smoke on the 16.4.3 production build (390 / 1440, backend not running): 9 routes each, one `<main>`, no horizontal overflow, menu sheet, stations empty state, SOS share control; `/_next/image` refuses SVG (400); no unexpected console errors.
- Credential-pattern scan of the slice diff: no new credential; the only match is the unchanged dummy `db.internal` URL in the existing config test.
- **Not run (needs infrastructure you have not configured):** a live Redis outage/recovery test against the local Docker Compose Redis (Docker Desktop is not running). Failure and recovery are verified with a test double of the ioredis connection.

## 11. Review follow-up (2026-10-31): M1, M2, L7

The independent review found no Critical or High issue. Approved fixes:

| Finding | Fix | Evidence |
|---|---|---|
| **M1** Two request lists missed by S1: `CreateExpenseRequestSchema.shares` (`expense/index.ts`) and `CompleteTripSchema.scenicStops` (`analytics/index.ts`) had a plain `.max(50)`; 10,000 invalid entries produced 30,003 and 10,001 issues | Both use `boundedRequestList(list, 50)`; the helper takes an optional limit so their existing limit of 50 is unchanged. **The request-facing list count is 11, not 9** (§2 row and S1 above were written before this was found) | `request-list-limits.test.ts`: 50 accepted, 51 rejected, 0 shares rejected, item rules kept, 10,000 invalid entries → 1 issue |
| **M2** A Redis that stops answering without closing the connection left commands pending indefinitely (reproduced with a local stand-in server: still pending after 8 s, client still `ready`) | `REDIS_COMMAND_TIMEOUT_MS = 2000`: every client operation is time-limited (503 in production, memory in development), and ioredis `commandTimeout` releases the command inside the library too | `redis.test.ts` (hung → 503 within the timeout, recovery; development falls back), `redis-failure.test.ts` (hung → `/auth/me`, refresh, logout, trip saving all 503 promptly, then recovery); real ioredis against the stand-in server now rejects with "Command timed out" after 2 s |
| **L7** Docs said 9 request lists | `DOCS/MEMORY.md` DEC-058 lists all 11 and records the command timeout; this section corrects §2/§9/§10 | — |

### 11.1 Results after the follow-up
- Tests: backend 1,188 passed / 12 skipped; frontend 496; `packages/types` 417. Typecheck and lint clean (4 pre-existing frontend `<img>` warnings).
- Builds: backend `tsc`; frontend `next build` (Next 16.4.3, 17 routes).
- `pnpm audit --prod`: 1 advisory (zod GHSA-mrhx-c7xc-m3w5, mitigated on all 11 request lists). Lockfile unchanged by the follow-up; no version inside a fixed advisory's range.
- Secret-pattern scan: no new credential (only the unchanged dummy `db.internal` URL in the existing config test).
- Still open from the review (not in this follow-up): L1 event-driven connection flag, L2 development retry gives up after 3 attempts, L3 production connection failures not logged, L4 development split state, L5 production semantics read from the fallback mode, L6 health probes uncached; pre-existing refresh rotation is not atomic.
