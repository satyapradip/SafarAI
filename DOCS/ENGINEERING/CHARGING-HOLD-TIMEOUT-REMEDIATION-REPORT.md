# SafarAI charging hold timeout remediation

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [hold management](CHARGING-HOLD-MANAGEMENT.md) and [test evidence](06-testing-evidence.md).


**Verdict — READY FOR INDEPENDENT REVIEW.** The provider-free and browser checks passed. The guarded PostgreSQL tests are ready for a separately approved disposable target. They remain skipped.

## Finding and fix

The prior code grouped every failed or timed-out DELETE into one non-acknowledged state. A successful history read then removed that state's guard. PostgreSQL can still return the committed `BOOKED` row while a cancellation is pending, so the user could send another DELETE. [Final independent review](CHARGING-HOLD-FINAL-INDEPENDENT-REVIEW.md)

| State | UI and request behavior |
| --- | --- |
| Pending | Confirmation reserves the hold in the account- and session-scoped in-memory query cache before dispatch. Dismissing the dialog or navigating keeps that guard. |
| Unknown | At 10 seconds the UI reports that confirmation has not arrived and refreshes history. A transport failure, unexpected response or server error also leaves the outcome unknown. The deadline closes the authorization retry window while allowing an already dispatched response to arrive. Repeated `BOOKED` reads retain protection. Other holds remain independently actionable. A manual status refresh sends GET. |
| Confirmed | An explicit cancellation acknowledgement shows success and requests a fresh read. A still-`BOOKED` result retains the guard. An authoritative `CANCELLED`, `ACTIVE` or `COMPLETED` row settles it. The same recognized states can settle an unknown operation without a success banner. |
| Definitively rejected | A recognized API status and error code show that the request was declined. A fresh read settles the guard and restores the action only if the hold remains eligible. |

Each read reconciles the same guarded operation it observed at start. It cannot settle a newer operation for the same hold. Sign-in and sign-out clear the cache and advance the epoch. Late results from the previous epoch cannot update current account state. The controller still checks eligibility at confirmation time. The atomic backend cancellation implementation and API contract are unchanged.

The scope of the in-memory guard is the current document and session. Reloading the document, another tab or another device relies on the existing backend conditional update. An unresolved `BOOKED` hold stays protected within the session. Once the displayed slot begins, the cancellation action is unavailable even if history still reports `BOOKED`. Hosted proxy behavior and real database lock, role and timestamp evidence remain outstanding.

## Regression coverage

- **Browser.** Deferred the first eligible hold's DELETE through the actual frontend deadline at **375 × 812** and **1280 × 800**. Verified a subsequent history response still returned `BOOKED`, the action stayed disabled across navigation, a click could not send another DELETE, and success had not been shown. Cancelled a separate eligible hold while the first stayed protected. Released the first response, observed the authoritative `CANCELLED` row, and confirmed one DELETE per fixture hold. The fixture also checked a definitive rejection and restored eligibility, same-document account switching with deferred old responses, offline no-dispatch, lost-response reconciliation, and recovery from a stalled session refresh.
- **Frontend unit tests.** Exercised the actual operation coordinator with a real query cache. Covered repeated `BOOKED` reconciliation, remount-equivalent creation of the coordinator, independent holds, late acknowledgement and rejection, authoritative cancellation with no acknowledgement, and late reads and writes across account epochs. The API-client test verifies a timed-out DELETE does not send a new request when a shared refresh eventually resolves, and a separate consumer can still use that refresh.
- **Guarded backend assertions.** The real-row concurrency case still checks one fulfilled operation, one 400 rejection and persisted `CANCELLED`. It now also asserts exactly one station notification attempt. A new Supertest case uses the app's bearer authentication, real Prisma persistence and synthetic accounts. It checks unauthenticated 401, outsider/missing/malformed 404, owner 200 and repeat 400. It compares stored status and PostgreSQL timestamp text before and after rejected requests. Redis and notification delivery use the existing test doubles. The suite remains behind the disposable opt-in.

## Verification

All checks used dotenv-free copies of the current source and existing installed dependencies. The frontend config in the temporary copy used the same source alias and Node test settings with the installed Vitest executable. Missing packaged files in the temporary copy caused setup failures in the first attempts. The reruns used the existing repository package files and succeeded. Live database and provider configuration were absent. The browser intercepted the synthetic API responses from the loopback production build.

| Check | Command and result |
| --- | --- |
| Focused frontend | `node E:\SafarAI\frontend\node_modules\vitest\vitest.mjs run --config ./hold-timeout-vitest.mjs --minWorkers=1 --maxWorkers=1 --reporter=dot src/lib/charging-hold-operations.test.ts src/lib/charging-holds.test.ts src/lib/slot-hold.test.ts src/lib/auth-routes.test.ts src/lib/api-client.session.test.ts` — **89 passed**, 5 files. |
| Focused backend | `node .\node_modules\vitest\vitest.mjs run --minWorkers=1 --maxWorkers=1 --reporter=dot src/middleware/logging.privacy.test.ts src/routes/station.slot-hold.test.ts src/routes/r1e-validation.test.ts src/services/station.booking-concurrency.test.ts src/db/target-guard.test.ts src/routes/auth.security.test.ts` — **212 passed**, 6 files. |
| Full frontend | Same frontend Vitest command without file filters — **888 passed**, 50 files. |
| Full backend | Same backend Vitest command without file filters — **1,709 passed, 29 skipped**, 73 passing files and 2 skipped files. Skips include 16 capacity/guarded HTTP cases, 9 repository integration cases and 4 API integration cases. Zero failures. |
| TypeScript | `node .\node_modules\typescript\bin\tsc --noEmit --incremental false` — passed in both packages. |
| ESLint | `node ..\node_modules\eslint\bin\eslint.js src --ext .ts,.tsx` for frontend and `--ext .ts` for backend — passed in both packages. |
| Frontend build | `node .\node_modules\next\dist\bin\next build` — passed and emitted `/stations/bookings`. API and Socket.IO origins targeted the isolated loopback frontend fixture. |
| Chrome | `next start --hostname 127.0.0.1 --port 3187` with the installed Next executable, then `playwright-cli -s=hold-timeout-final open about:blank --browser=chrome` and `playwright-cli -s=hold-timeout-final run-code --filename E:\SafarAI\frontend\tests\charging-holds.browser.js` — passed at both requested viewports. |
| Git and scope | `git -c core.safecrlf=false diff --check` and independent whitespace checks over the new files passed. |

## Git and exact scope

Repository `E:/SafarAI` started and finished on `chore/staging-infrastructure` at `c800fc00f87f53f1709f6021613c99d714b748bd` with no upstream configured. Local `main` and the local `origin/main` ref both resolve to `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The index was empty before and after this pass. The working tree started with 16 tracked modifications and 14 untracked files. Its final count is 17 tracked modifications and 16 untracked files. There were zero deletions.

### Files edited in this pass

| Path | Purpose |
| --- | --- |
| `frontend/src/lib/api-client.ts` | Allow a caller to close the auth retry window independently of already dispatched responses. |
| `frontend/src/lib/api-client.session.test.ts` | Cover the bounded retry window and independent refresh consumer. |
| `frontend/src/lib/charging-holds.ts` | Classify the response and report the deadline while preserving late results. |
| `frontend/src/lib/charging-holds.test.ts` | Cover deadline, late acknowledgement, terminal rejection and transport ambiguity. |
| `frontend/src/lib/charging-hold-operations.ts` | Keep per-hold operation identity in the existing account and epoch cache. |
| `frontend/src/lib/charging-hold-operations.test.ts` | Add operation-state regression checks. |
| `frontend/src/components/station/ChargingHoldHistory.tsx` | Show pending, unknown and declined outcomes and preserve per-hold action availability. |
| `frontend/tests/charging-holds.browser.js` | Exercise the delayed-write race and recovery at both viewport sizes. |
| `backend/src/services/station.capacity.integration.test.ts` | Strengthen guarded notification and authenticated real-row assertions. |
| `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT.md` | Explain the current protection and settlement rules. |
| `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md` | Link the current behavior and checks while preserving historical results. |
| `DOCS/PAGES.md` | Record the existing authenticated charging hold history route. |
| `DOCS/ENGINEERING/CHARGING-HOLD-TIMEOUT-REMEDIATION-REPORT.md` | Add this report and final worktree manifest. |

### Full final manifest

The starting manifest consists of the paths below except `DOCS/PAGES.md`, the new operation test, and this report. Previous reviews and validation counts were preserved.


| State | Path |
| --- | --- |
| Modified | `DOCS/PAGES.md` |
| Modified | `backend/src/middleware/error.middleware.ts` |
| Modified | `backend/src/middleware/logging.privacy.test.ts` |
| Modified | `backend/src/repositories/station.repository.ts` |
| Modified | `backend/src/routes/r1e-validation.test.ts` |
| Modified | `backend/src/routes/station.routes.ts` |
| Modified | `backend/src/routes/station.slot-hold.test.ts` |
| Modified | `backend/src/services/station.booking-concurrency.test.ts` |
| Modified | `backend/src/services/station.capacity.integration.test.ts` |
| Modified | `backend/src/services/station.service.ts` |
| Modified | `frontend/src/app/(dashboard)/stations/[id]/book/page.tsx` |
| Modified | `frontend/src/app/(dashboard)/stations/page.tsx` |
| Modified | `frontend/src/lib/api-client.session.test.ts` |
| Modified | `frontend/src/lib/api-client.ts` |
| Modified | `frontend/src/lib/auth-routes.test.ts` |
| Modified | `frontend/src/lib/auth-routes.ts` |
| Modified | `frontend/src/lib/slot-hold.ts` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-FINAL-INDEPENDENT-REVIEW.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-INDEPENDENT-CODE-REVIEW.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-INDEPENDENT-REVIEW.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-REMEDIATION-REPORT.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-TIMEOUT-REMEDIATION-REPORT.md` |
| Untracked | `DOCS/ENGINEERING/MAIN-BRANCH-FEATURE-COMPLETENESS-AUDIT.md` |
| Untracked | `DOCS/ENGINEERING/VERCEL-FRONTEND-READINESS.md` |
| Untracked | `frontend/src/app/(dashboard)/stations/bookings/page.tsx` |
| Untracked | `frontend/src/components/station/ChargingHoldHistory.tsx` |
| Untracked | `frontend/src/lib/charging-hold-operations.test.ts` |
| Untracked | `frontend/src/lib/charging-hold-operations.ts` |
| Untracked | `frontend/src/lib/charging-holds.test.ts` |
| Untracked | `frontend/src/lib/charging-holds.ts` |
| Untracked | `frontend/tests/charging-holds.browser.js` |
