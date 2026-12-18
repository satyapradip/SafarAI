# SafarAI charging hold remediation report

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [hold management](CHARGING-HOLD-MANAGEMENT.md) and [test evidence](06-testing-evidence.md).


**Verdict — BLOCKED on disposable PostgreSQL validation.** All five review findings have a code or test change. The frontend recovery, session isolation and API logging checks passed. The real lock-wait, timestamp and capacity cases still require an approved disposable target. [Independent findings](CHARGING-HOLD-INDEPENDENT-CODE-REVIEW.md)

## What changed

- **History deadline and session refresh.** Hold history keeps its 10-second GET deadline. The API client's 401 retry now stops waiting when the individual signal expires, even if the shared refresh is still pending. A timed-out request reports a recoverable network error. A refresh that genuinely fails still reports session expiry. The shared refresh keeps its own controller and remains available to other consumers. An aborted caller cannot issue a late retry. The stalled-refresh test uses the real API client with a synthetic fetch.
- **Per-hold cancellation.** In-memory query-cache state is keyed by account and session epoch, and pending entries are keyed by hold ID. Dismissing the dialog or navigating does not release an in-flight hold. Other holds remain actionable. Settlement cancels older reads and requests a fresh history read. Each read can reconcile only the matching operations that were already awaiting a read when it started. If the read fails, the affected hold remains protected and the page offers a retry. Sign-out or sign-in clears this state through the existing auth cache reset, and old epoch completions are ignored.
- **Logging.** The shared request serializer emits `/api/v1/stations/bookings/:id` for cancellation. Unexpected error logging keeps the method, normalized path, operation and request ID while dropping the raw cancellation error object. The normal HTTP log retains status and duration. Tests cover synthetic 200, 404 and 500 responses and preserve existing query-string removal and trip-intent masking.
- **Browser coverage.** The regression holds account A's GET and DELETE responses, uses the application's sign-out and sign-in in the same document, and releases the old responses only after account B's record renders. It verifies that account B keeps its own actions and sees neither A's records nor late feedback. A separate deferred DELETE scenario navigates away, returns, and cancels a different hold while the first is still pending.
- **Guarded PostgreSQL coverage.** Added a separate lock connection and wait observation through `pg_stat_activity` and `pg_blocking_pids`. The test proves that cancellation is waiting while the slot is in the future, holds the lock through the boundary, then checks the real post-lock clock path and preserved row. The capacity cases force cancellation to commit before creation takes the station lock and force creation to check capacity while cancellation remains blocked. Real owner and outsider cases and exact PostgreSQL timestamp comparisons supplement the existing duplicate and boundary tests. Execution remains blocked.

The future-only rule, database predicate, HTTP cache policy, offline no-dispatch behavior, uncertain outcome handling, operator provenance and best-effort Socket.IO notification remain in place.

## Checks and evidence

Checks ran in temporary source snapshots with installed dependencies. Dotenv files were absent, the database opt-in was disabled, and provider calls were blocked or stubbed.

| Check | Command or scenario | Result |
| --- | --- | --- |
| Focused frontend | `node .\node_modules\vitest\vitest.mjs run --minWorkers=1 --maxWorkers=1 --reporter=dot src/lib/charging-holds.test.ts src/lib/auth-routes.test.ts src/lib/api-client.session.test.ts` | **70 passed**, 3 files. |
| Focused backend | Same Vitest invocation with `src/middleware/logging.privacy.test.ts src/routes/station.slot-hold.test.ts src/routes/r1e-validation.test.ts src/services/station.booking-concurrency.test.ts src/services/station.capacity.integration.test.ts src/routes/auth.security.test.ts` | **140 passed, 15 skipped**, five passing files and one skipped file. |
| Full frontend | `node .\node_modules\vitest\vitest.mjs run --minWorkers=1 --maxWorkers=1 --reporter=dot` | **877 passed**, 49 files, zero failures. |
| Full backend | Same full-suite command from `backend` | **1,709 passed, 28 skipped**, zero failures. 73 files passed and two were fully skipped. Skips were 4 guarded API, 9 station repository and 15 capacity/cancellation cases. |
| Typecheck and lint | `node .\node_modules\typescript\bin\tsc --noEmit --incremental false`. ESLint `src --ext .ts,.tsx` on frontend and `src --ext .ts` on backend. | Both passed for both packages. |
| Frontend production build | `node .\node_modules\next\dist\bin\next build` with loopback API and socket origins | Passed and emitted the history route. |
| Browser | Existing Chrome with `playwright-cli open about:blank --browser=chrome` and `playwright-cli run-code --filename frontend/tests/charging-holds.browser.js` against the isolated production loopback app | Passed at **375 × 812 and 1280 × 800**. Verified offline behavior, lost response, one DELETE across navigation, an independent hold, late responses during the same-document account switch, and recovery from a stalled refresh. Earlier reruns corrected the password locator and a Windows-encoded loading selector. The final run includes expected synthetic 401 errors and a missing socket fixture warning. |
| Diff and scope | `git diff --check`, index/status review, temporary source comparison, and redacted credential-pattern scan | Passed. |

Final Vitest and browser logs are retained as `hold-remediation-focused.log`, `hold-remediation-full.log` and `hold-remediation-browser.log` in the isolated validation directories.

## Starting and final Git state

The work started and finished on `chore/staging-infrastructure` at `c800fc00f87f53f1709f6021613c99d714b748bd`. HEAD's parent, local `main` and tracking ref `origin/main` are `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The index was empty and remains empty.

The starting feature manifest contained 12 tracked modifications and seven untracked feature paths. The existing tracked changes were the modified paths in the table below except for `backend/src/middleware/error.middleware.ts`, `backend/src/middleware/logging.privacy.test.ts`, `frontend/src/lib/api-client.session.test.ts` and `frontend/src/lib/api-client.ts`. The starting untracked set was the seven feature paths without the Added this pass label, plus the four separate audit reports listed below. The following is the exact final manifest, with paths marked “this pass” if this remediation created or modified them.

| Git state | Path | Scope |
| --- | --- | --- |
| Modified | `backend/src/middleware/error.middleware.ts` | This pass |
| Modified | `backend/src/middleware/logging.privacy.test.ts` | This pass |
| Modified | `backend/src/repositories/station.repository.ts` | Prior |
| Modified | `backend/src/routes/r1e-validation.test.ts` | Prior |
| Modified | `backend/src/routes/station.routes.ts` | Prior |
| Modified | `backend/src/routes/station.slot-hold.test.ts` | Prior |
| Modified | `backend/src/services/station.booking-concurrency.test.ts` | Prior |
| Modified | `backend/src/services/station.capacity.integration.test.ts` | This pass |
| Modified | `backend/src/services/station.service.ts` | Prior |
| Modified | `frontend/src/app/(dashboard)/stations/[id]/book/page.tsx` | Prior |
| Modified | `frontend/src/app/(dashboard)/stations/page.tsx` | Prior |
| Modified | `frontend/src/lib/api-client.session.test.ts` | This pass |
| Modified | `frontend/src/lib/api-client.ts` | This pass |
| Modified | `frontend/src/lib/auth-routes.test.ts` | Prior |
| Modified | `frontend/src/lib/auth-routes.ts` | Prior |
| Modified | `frontend/src/lib/slot-hold.ts` | Prior |
| Untracked | `frontend/src/app/(dashboard)/stations/bookings/page.tsx` | Prior |
| Untracked | `frontend/src/components/station/ChargingHoldHistory.tsx` | This pass |
| Untracked | `frontend/src/lib/charging-hold-operations.ts` | Added this pass |
| Untracked | `frontend/src/lib/charging-holds.test.ts` | Prior |
| Untracked | `frontend/src/lib/charging-holds.ts` | Prior |
| Untracked | `frontend/tests/charging-holds.browser.js` | This pass |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md` | This pass |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT.md` | Prior |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-REMEDIATION-REPORT.md` | Added this pass |

The four pre-existing untracked documents outside that manifest were `CHARGING-HOLD-INDEPENDENT-CODE-REVIEW.md`, `CHARGING-HOLD-INDEPENDENT-REVIEW.md`, `MAIN-BRANCH-FEATURE-COMPLETENESS-AUDIT.md` and `VERCEL-FRONTEND-READINESS.md`, all under `DOCS/ENGINEERING`. There were no deletions, dependency or schema changes, dotenv reads, staging infrastructure changes, commits, pushes, merges, branch switches or deployments. Docker, PostgreSQL and Redis were never started and no migrations were run.

## Remaining release gate

Use an approved disposable PostgreSQL/PostGIS instance and the staging runtime role to verify both capacity orderings, the real clock after the lock wait, observed isolation, ownership and exact timestamps. Review ingress cache and logging policies separately before public deployment. Provider-free checks establish the frontend and route behavior covered here. The skipped database tests leave the end-to-end transaction behavior unverified.
