# Failure handling and security

## Diagnose from the request

| Symptom | First check | Recovery |
| --- | --- | --- |
| The web app shows its own 404 page for an API request | Inspect content type and compare the web path with the API origin. | Repair the rewrite and preserve the suffix once. |
| JSON 404 for station discovery | Check the method, path, trailing characters and deployed API revision. | Compare the same empty POST on staging through both origins. See [release checks](07-mvp-and-release.md). |
| 401 on My Charging Holds | Direct navigation normally lacks the bearer header. | Sign in through the app and verify the authenticated request. |
| Readiness returns 503 | Inspect the database and Redis statuses. | Check target, connectivity and credentials without logging connection strings. |
| No road route | Inspect the validated cache, Ola response category and input coordinates. | Preserve the draft and allow retry. No OSRM failover is registered. |
| Terrain missing | Check primary and configured fallback profile alignment. | Preserve the estimate, mark terrain unavailable and display any reserve warning. |
| Station list empty or incomplete | Inspect radius, plug filter, source failures and coverage limits. | Keep usable results and separate unverified connectors. Report unavailable search separately. |
| Forecast unavailable | Check provider and date window. | Leave weather unknown for that day. |
| Text provider timeout or invalid output | Inspect sanitised provider outcome. | Preserve server-calculated facts and the deterministic schedule. |
| Intent expired | Check its 24-hour lifetime and access scope. | Replan from available inputs. Avoid disclosing another user’s records. |
| Live transition conflict | Compare the version with the authoritative snapshot. | Reload, then evaluate whether the action is still valid. |
| Hold request times out | The database may already have committed. | Read My Charging Holds before attempting another write. |

## Authentication and ownership

- [Authentication middleware](../../backend/src/middleware/auth.middleware.ts) verifies bearer signatures, expiry, idle deadline and revocation. Check ownership again when resolving a resource. Private resources can return 404 to avoid disclosing their existence.
- Passwords use Argon2id. The browser keeps its short-lived access token in memory. The rotating refresh token travels in an HttpOnly, SameSite Strict cookie scoped to `/api/v1/auth`, secure in production. Default token lifetimes are 15 minutes and seven days respectively.
- The [idle policy](../../backend/src/services/session-idle.ts) caps both token types at 24 hours from issuance and honours an earlier idle deadline. Older claims fall back to issuance time. Closing a tab does not log out. Refresh rotation checks for replay. Check idle expiry separately from explicit logout.
- A same-origin web rewrite supports cookie delivery. A separate API origin requires reviewing browser cookie rules as well as CORS. Restrict the allowed origin and validate the Socket.IO connection independently.
- Optional authentication permits guest workflows. A guest intent ID can grant access to the temporary plan. Keep IDs, coordinates, reset links, journals, cookies and tokens out of screenshots and logs.

## Storage and concurrency

Use the [data lifetime table](01-system-architecture.md#data-ownership) when debugging a restart. Private SOS incidents live in PostgreSQL and expire after 24 hours. Cleanup runs every 15 minutes. Process-local intent expenses can disappear on restart. Durable expenses belong to recorded trips.

A unique source intent constrains live starts. An expected version prevents conflicting state updates. The local hold transaction locks station capacity before committing. Recheck a cancelled or expired hold from server state. Never infer an operator’s availability from a socket update.

[Request budgets](../../backend/src/middleware/rate-limit.middleware.ts) are per process. Size and coordinate them before increasing replicas. An optional directory sync uses a shared Redis lease. Production revocation and readiness require Redis. A development memory fallback cannot establish production reliability.

## Configuration and incident response

Validate settings through the [backend config](../../backend/src/config/index.ts). Separate environments and database roles. Keep provider keys, signing secrets, database and Redis URLs on the server. Browser-prefixed values are public. If a secret was exposed, replace it at the provider, update consumers, redeploy, revoke the old credential and verify revocation. Source review cannot establish rotation status.

Use an isolated database for adversarial ownership, replay and concurrency tests. Record only the commit, environment class, request ID, status and sanitised outcome. See [test evidence](06-testing-evidence.md) for the scope of the last local check.
