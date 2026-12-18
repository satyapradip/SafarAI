# SafarAI Phase 3 staging acceptance

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the staging runbook](STAGING-RUNBOOK.md) and [test evidence](06-testing-evidence.md).


2026-12-05 · Approved application source `c9e3e0e43efad0a01dcbd678965de830c7b6ab07` · Existing local infrastructure diff

**Local security and synthetic API acceptance passed in the tested scope. Full staging acceptance remains blocked on TLS inputs and live-provider approval.** The stack remains at `http://localhost:3000`. The database and Redis have no host ports. No application or infrastructure configuration was changed during Phase 3. Only this report was added to the repository.

Evidence distinguishes fresh runtime tests, network-disabled fixtures, and prior Phase 2 runtime verification. [Phase 2 runtime report](STAGING-RUNTIME-VALIDATION.md)

## A. HTTPS and ingress

| Test | Status | Evidence |
| --- | --- | --- |
| Certificate chain, expiry, hostname and client trust | BLOCKED | No approved hostname, certificate/key reference or trust chain was supplied. Current gateway serves HTTP. |
| HTTP-to-HTTPS redirect | BLOCKED | The isolated HTTPS listener has no approved inputs. No redirect was enabled. |
| Secure refresh cookie attributes | PASS | Phase 2 HTTP response set Secure, HttpOnly and SameSite=Strict. This checks the attributes only. |
| Browser sign-in and refresh over HTTPS | BLOCKED | Requires a trusted staging certificate and HTTPS origin. |
| Exact CORS and Socket.IO over HTTPS, including reconnect | BLOCKED | HTTP CORS and direct WebSocket controls passed. WSS and browser reconnect over HTTPS remain unverified. |
| Mixed-content check | BLOCKED | Needs the approved HTTPS URL and a frontend build targeting it. |
| Data-port isolation and public access | PASS | Current Docker inspection showed PostgreSQL and Redis with zero host-port bindings and sole gateway publication on `127.0.0.1:3000`. No public listener was added. |

### Isolated HTTPS configuration to apply after inputs are approved

1. Get the exact approved hostname, TLS certificate chain and private-key reference from the owner. Require the hostname in the certificate SAN and a chain trusted by the QA client. Get the intended local host port and private access model. Do not copy key material into Git or the image context.
2. Use a separate Compose overlay with loopback-only HTTP and TLS publications. Mount the certificate chain and key read-only at runtime and grant read access to the Nginx process identity only. Keep app/data networks and database/Redis exposure unchanged. Reject unknown Host headers. Configure an HTTP redirect to the fixed approved HTTPS origin, independent of the request Host header.
3. Use the same exact HTTPS origin for the frontend build API base and Socket.IO origin, API `CORS_ORIGIN`, and gateway WebSocket allowlist. TLS termination sets the actual forwarded scheme and preserves WebSocket upgrade headers. Revalidate the trusted proxy hop count if there is another proxy. Keep current token, cookie, and owner-access behavior.
4. Verify the trusted certificate and SAN without bypassing validation. Check the redirect, browser cookie set/send/refresh, exact allowed and rejected origins, WSS connect/reconnect, and absence of HTTP/WS requests in the HTTPS browser session. Check published ports again from the host. The current HTTP stack remains available until an approved isolated overlay passes.

## B. Security

| Test | Status | Evidence |
| --- | --- | --- |
| Authentication, denial without token, refresh | PASS | Two synthetic accounts and a real sign-in passed. Unauthenticated profile returned 401. Prior live-stack refresh rotated the cookie. |
| Expired JWT | PASS | A correctly signed, already-expired synthetic access token sent inside the staging container returned 401 with the expiry response. The token and signing key were kept out of output. |
| Owner scope and cross-user denial | PASS | The owner could read their vehicle, trip intent, Live Trip, and SOS. A second signed-in synthetic account received 404 on foreign resources. Traveler access to station-admin data returned 403. |
| Database role privilege boundaries | PASS | Fresh SQL check showed the runtime role cannot CREATE in public or read the migration ledger and can INSERT trips. Phase 2 also verified no superuser, create-role, or create-database privilege for migrator and runtime. |
| Rate limiting | PASS | A bounded local login request series reached 429 with the expected error code and a positive Retry-After. This verifies one process. |
| Input validation and sampled error leakage | PASS | Invalid vehicle capacity and missing station search inputs returned 400. The tested validation error had no stack, internal ORM identifier or connection URL. The network-disabled auth, rate-limit, privacy-log and request-validation tests also passed. |
| Staging credential leakage into frontend assets, image layers, and logs | PASS | Compared the six exact disposable credential values in memory against 44 saved OCI blobs, including 28 decompressed layers across the three application images and their frontend assets, and the six current service logs. No exact match was found. This scoped check does not replace a full-history or generalized secret scan. |
| WebSocket origin restrictions | PASS | From the running loopback gateway, the approved HTTP browser origin upgraded and the unapproved origin was rejected. Phase 2 also verified unapproved polling received 403. |
| Upload security | NOT TESTED | No upload route or configured object-store implementation was identified in the inspected application. Reopen this gate if uploads enter scope. |

## C. Providers and resilience

| Test | Status | Evidence |
| --- | --- | --- |
| Ola Maps rotation and permission approval | BLOCKED | Project records document a historical key exposure and a required revocation. No provider-side completion evidence or approved replacement scope was found in the inspected documents. [Repository credential gate](../../CLAUDE.md) |
| Live Ola geocoding and directions | BLOCKED | Requires recorded revocation or rotation evidence, an approved restricted browser credential, a separate routing credential, and permission to use each. |
| Live charging-provider discovery | BLOCKED | No approved configured provider endpoint, credential scope or quota was supplied. Local PostgreSQL discovery was checked separately. |
| Live timeout, quota, outage, cache and stale behavior | BLOCKED | Do not induce real provider outages or quota exhaustion. Approve bounded live checks and use fixtures for injected failures. No provider calls were made. |
| Fixture timeout/retry, rate-limit and cache handling, unavailable results, and OCM partial scans | PASS | Network-disabled Vitest run passed 231 tests across 10 suites, including Ola adapter, routing fallback, route cache, OCM adapter and charging-directory sync. Staging station tests also preserved unknown availability as null. |

## D. Product journeys

These checks used the real local API, PostgreSQL and Redis with synthetic accounts and fixtures. They are API acceptance evidence. A full HTTPS browser click-through remains blocked by Phase A.

| Journey step | Status | Evidence |
| --- | --- | --- |
| 1. Sign in | PASS | Synthetic traveler registration and login succeeded. |
| 2. Select EV and verify available data | PASS | Created and retrieved a synthetic saved EV with the supplied 54 kWh. An outsider received 404. |
| 3. Plan a route | BLOCKED | Redis-backed EV trip intent passed, and its estimated distance stayed an estimate. Full route calculation against an approved live provider could not run. |
| 4. Evaluate range and charging requirements | BLOCKED | Provider-free deterministic routing and charging regressions passed in Phase 2. Full evaluation against a live route remains unverified. |
| 5. Discover stations | PASS | Real staging search found a labeled synthetic CCS2 station through PostgreSQL/PostGIS. Available-only search excluded it because availability remained unknown. Live discovery remains blocked under Phase C. |
| 6. Select a charging stop | PASS | Fetched the selected synthetic station and verified an explicitly reported synthetic capacity of one and null available slots. |
| 7. Reservation behavior | PASS | Two simultaneous requests for one local bay produced 201 and 409. The successful hold reported `LOCAL_HOLD`, operator confirmation false, and null cost/energy. History and cancellation worked. No operator was contacted or reservation claimed. |
| 8. Start and pause Live Trip | PASS | Created `PLANNED` from an owned intent, then moved to `ACTIVE` and `PAUSED`. |
| 9. Resume and complete | PASS | `PAUSED → ACTIVE → COMPLETED` passed with state versions. Completion cleared retained location. Without telemetry, live battery remained unknown. |
| 10. Recovery | PASS | Re-read paused state and state version through REST, retaining its location before completion. HTTP runtime WebSocket connection and API restart recovery passed. HTTPS browser-level recovery remains blocked. |
| 11. Trip history | PASS | Completed synthetic trip was present in owner history. Foreign Live Trip read returned 404. |
| 12. SOS | PASS | Created and retrieved a private synthetic incident, denied foreign reads, and verified exactly 112 and 1033 with dispatch `NOT_CONNECTED`. No call or dispatch occurred. |

## E. Operations

| Test | Status | Evidence or next action |
| --- | --- | --- |
| Container restart and API recovery | PASS | Restarted only the label-verified staging API. Its structured graceful-drain record appeared and readiness recovered to 200. |
| Dependency recovery and Redis persistence | PASS | Phase 2 runtime rehearsals showed liveness 200 and readiness 503 during PostgreSQL and Redis outages, recovery to 200, and a Redis fixture surviving restart under AOF. |
| Backup schedule and retention | BLOCKED | Manual backup and restore are evidenced. No active schedule, retention owner, encrypted off-device destination or recovery objectives were approved. Proposed owner decision: daily backups and a retained pre-upgrade copy with the retention examples in the database runbook. |
| Restore procedure | PASS | Phase 2 checksum and separate disposable PostGIS restore verified preserved fixture data, migration ledger, spatial query and limited-role access. |
| Structured logs and probes | PASS | Parsed runtime JSON and confirmed the graceful-drain event. Fresh readiness and staged secret exact-match log checks passed. |
| Monitoring and alerting | BLOCKED | Thresholds, routing and ownership lack approval. Minimum proposed signals: liveness/readiness, sustained 5xx, migration failure, database/Redis capacity, backup freshness, and restore drill failures. Validate alert delivery in staging before exposing ingress. |
| Incident ownership | BLOCKED | No named staging incident owner and backup operator were confirmed. Assign and rehearse handoff before public access. |
| Rollback procedure | NOT TESTED | Retain exact previous image IDs and a verified pre-migration backup. Rehearse an image-only rollback only with verified schema compatibility. If incompatible, restore to a separate disposable project, compare health/data, then approve a cutover. No in-place schema reversal or volume reset was run. |

## Corrections and release gate

- The first directory test omitted required search inputs and correctly returned 400. The coordinate query passed. A later fixture expected connector quantity to set capacity. The application correctly left capacity unknown until a separate, labeled synthetic capacity observation was added with availability still unknown. The rerun passed. No application change was required.
- An optional Docker inspect format string hit a PowerShell quoting error. The exact project-label and container-name check passed before the scoped restart.
- Remaining release risks are missing TLS and browser acceptance, unverified live providers and external charging behavior, unscheduled backup/monitoring, and no rehearsed deployment rollback. Current per-process rate limits need a separate shared-state review before scaling.
- Next inputs are the approved TLS hostname/certificate reference and trust path, provider rotation record and allowed scopes, and operational owners. Keep current staging loopback-only. Public deployment and production release each require separate approval.

## Approval input review

The approval submission contained bracketed placeholders. It supplied no configured hostname, certificate, rotation record, or provider authorization. The test classifications above remain unchanged. No new runtime tests, configuration changes, credential reads, or external requests were made during this review.

| Existing gate | Status | Inputs still needed |
| --- | --- | --- |
| A · HTTPS, redirects, browser cookies, CORS, WSS and mixed content | BLOCKED | Actual staging hostname, issued certificate chain and key reference, QA client trust path, approved ingress method, and selected private access restriction. Provide references only. |
| C · Provider rotation and replacement access | BLOCKED | Provider name, prior credential status, redacted revocation or rotation evidence, and the staging secret-manager reference. Keep private provider credentials server-side and outside Git and images. |
| C–D · Live provider and browser journey | BLOCKED | Explicit yes/no for geocoding, autocomplete, directions, charging discovery and live external requests. For any approved charging scope, identify the provider. Supply request quota and cost caps. A denied scope stays outside execution. |
| E · Backup schedule, monitoring and incident ownership | BLOCKED | Approved backup and retention settings, alert destination and thresholds, and named staging incident and backup owners. |
| E · Rollback rehearsal | NOT TESTED | No rollback was executed. A rehearsal needs a designated prior image and confirmed compatibility or a separate disposable restore target. |

The approved application SHA remains `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. This approval review does not authorize public ingress, production use, or Git publication.
