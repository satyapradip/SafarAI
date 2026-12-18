# SafarAI charging hold independent review

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [hold management](CHARGING-HOLD-MANAGEMENT.md) and [test evidence](06-testing-evidence.md).


**Verdict — BLOCKER. Hold merge approval.** The normal workflow works in the reviewed build. The cancellation confirmation can lock offline and queue a destructive request that sends on reconnect without another confirmation. The public workflow also exposes cancellation of ended `BOOKED` records under an existing backend rule that has no documented expiry decision. Fix the offline behavior, approve the historical-record policy, and run the guarded database validation before relying on the workflow for a release.

Reviewed 6 December 2026 (IST). This audit inspected source and reproduced behavior with synthetic loopback responses. It made no implementation changes.

## Git integrity

| Check | Result |
| --- | --- |
| Repository and branch | **PASS** · `E:/SafarAI` on `chore/staging-infrastructure` |
| HEAD | **PASS** · `c800fc00f87f53f1709f6021613c99d714b748bd` |
| Parent, local `main` and local `origin/main` | **PASS** · All resolve to `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. Remote tracking ref was read locally. No fetch or branch switch occurred. |
| Index and working tree | **PASS** · Index empty. Six tracked modifications and seven untracked implementation files. The prior main completeness and Vercel readiness reports are separate untracked files. This review adds one more untracked document. |
| Change scope | **PASS** · No staging Compose, gateway, Dockerfiles, app config, runtime backend, shared DTOs, dependency manifest, lockfile or dotenv changes. Backend changes are two test files. |
| Secret exposure | **PASS** for the inspected changes · Local frontend and backend dotenv paths are ignored and absent from tracked changes. Pattern scan of the implementation manifest found no private-key blocks, credentialed DB URLs or recognizable provider tokens. Browser and route tests use fixtures. No dotenv contents were read. |
| Whitespace | **PASS** · `git diff --check` exited zero on tracked changes. New implementation files passed a separate trailing-whitespace check. Git emitted Windows line-ending conversion notices. |

### Exact implementation manifest

| State | Path |
| --- | --- |
| Modified, unstaged | `backend/src/routes/station.slot-hold.test.ts` |
| Modified, unstaged | `backend/src/services/station.capacity.integration.test.ts` |
| Modified, unstaged | `frontend/src/app/(dashboard)/stations/[id]/book/page.tsx` |
| Modified, unstaged | `frontend/src/app/(dashboard)/stations/page.tsx` |
| Modified, unstaged | `frontend/src/lib/auth-routes.test.ts` |
| Modified, unstaged | `frontend/src/lib/auth-routes.ts` |
| Untracked | `frontend/src/app/(dashboard)/stations/bookings/page.tsx` |
| Untracked | `frontend/src/components/station/ChargingHoldHistory.tsx` |
| Untracked | `frontend/src/lib/charging-holds.test.ts` |
| Untracked | `frontend/src/lib/charging-holds.ts` |
| Untracked | `frontend/tests/charging-holds.browser.js` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT.md` |
| Untracked | `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md` |

## Correctness, accessibility and security

| Classification | Finding |
| --- | --- |
| **BLOCKER** | **Offline DELETE queues and locks the modal.** `ChargingHoldHistory.tsx:44–72,121–148` uses the default TanStack mutation network mode. That mode pauses a mutation started offline even with `retry: false`. The submission ref remains held, both actions are disabled and Escape is ignored. In Chrome, no DELETE was sent while offline. One DELETE was sent on reconnect without asking again. A related initial history query can remain pending offline, leaving the loading message on screen until reconnect. |
| **PASS** | **Auth and isolation.** The static App Router route inherits `AppShell` and `RequireAuth`. The exact route guard preserves guest station discovery and redirects guests to sign-in with a return path. The page mounts the private query only for a user, keys it to that user, and rejects mismatched owner IDs before caching. Existing AuthProvider clears cache and changes the session epoch. Both API endpoints authenticate independently. |
| **PASS** | **Online confirmation and race handling.** The shared dialog supplies names, initial focus, Tab containment, Escape and focus restoration. A synchronous ref guards same-tick clicks. The handler rechecks the stored status and active list, requires explicit success from the DELETE, then resets the exact account query on either outcome. Browser replay verified that a rejected DELETE does not show success. Its independent fault probe also verified that a successful DELETE followed by a failed GET does not restore the stale cancel action. |
| **WARNING** | **Navigation and slow responses.** The mutation is not cancelled on route unmount. The auth epoch prevents an old result from applying after identity change, while a same-account navigation can still allow the request and exact-key reset to finish. The departed component's feedback has no visible consumer. A slow or stalled connection has no request deadline and can leave the modal locked even outside the offline-queue case. Provide bounded failure or a recoverable dismissal state. Treat transport failure as an uncertain outcome until a fresh GET. |
| **PASS** | **Accurate record data.** The UI uses backend station/vehicle fields, server status, start/end, creation timestamp and reference. Missing dates and names render unavailable. It does not derive a connector, physical bay, energy, payment or availability from the record. Unexpected status is labelled unknown and cannot be cancelled. |
| **WARNING** | **Historical operator wording is too strong.** The API supplies `operatorConfirmed: null` and `holdKind: UNKNOWN`, but the reused copy in `slot-hold.ts` says the record “has not been confirmed by a charging operator.” The data supports saying SafarAI cannot verify operator confirmation. Keep that uncertainty explicit in history. |
| **WARNING** | **Private HTTP cache policy.** The history client uses `cache: 'no-store'` and a bearer token. The station history controller does not explicitly send `Cache-Control: private, no-store`; server and ingress caching behavior was not tested. Set a private no-store response policy before exposing this data through a shared proxy. |
| **WARNING** | **Write can succeed before an HTTP failure.** The service updates the row and then reads station data and broadcasts. Failure during follow-up can produce an error after cancellation committed. The client correctly shows an unconfirmed result and reloads, but availability of an accurate response depends on follow-up work. Treat occupancy notification as best-effort after an authoritative write, and add a regression test for follow-up failure. |
| **PASS / NOT VERIFIED** | **Responsive and theme scope.** Chrome replay at 375 px showed no horizontal overflow, correct focus and navigation. The desktop offline investigation exercised the new route at 1280 px. The new UI uses existing theme classes and does not edit theme infrastructure. Full dark-theme visual acceptance, assistive technology and hosted device coverage remain unverified. |

## Backend contracts

Both endpoints are mounted at `/api/v1`. Source inspected in `backend/src/routes/station.routes.ts`, `backend/src/controllers/station.controller.ts` and `backend/src/services/station.service.ts`.

| Endpoint | Verified behavior |
| --- | --- |
| `GET /stations/bookings/my` | Authenticated GET, no body or required query. The service takes the token subject as `userId` and uses it in the DB filter. A supplied user ID in the URL does not alter ownership. Returns HTTP 200 with a success envelope containing `ChargingSessionDto[]`, sorted by descending slot start. Persisted provenance is `UNKNOWN` and operator confirmation is `null`. |
| `DELETE /stations/bookings/:id` | Authenticated DELETE with a validated session UUID. A conditional update matches the row ID, owner and `BOOKED` and writes `CANCELLED`. Malformed, missing and other-account IDs yield 404. An owned non-`BOOKED` row yields 400. Success is HTTP 200 with the inner acknowledgement and message, without the updated row. Repeats are **state-safe**; the second request is rejected and the response is not idempotently identical. |
| Concurrent duplicate DELETEs | The single conditional write prevents a second transition according to the source predicate. Independent PostgreSQL execution was blocked. The new disposable integration case checks one success, one 400 and one final `CANCELLED` state. Its test does not establish a race between cancellation and a new hold. |

## Past BOOKED records

1. **Time check.** Cancellation does not inspect `slotStartTime` or `slotEndTime`. In `station.service.ts:415–437`, `BOOKED`, row ID and owner are the only update predicates. The enum has no `EXPIRED` state.
2. **Capacity.** For a genuinely future interval beginning at or after the cancellation time, an already-ended hold cannot overlap the half-open window. Station capacity reduction also filters out ended rows. Cancelling a past record does not free a bay in those future windows. The slot-grid query can change historical local counts after a cancellation. A new hold can start up to five minutes before server time, and its overlap check can still see the tail of a recently ended hold. Cancelling that ended row can change the result for the backdated slice. It supplies no information about physical charger occupancy.
3. **Concurrency.** Hold creation and capacity changes serialize on the station row. Cancellation updates the session row, outside that station-lock transaction, and only subtracts occupancy. A racing request can see the old hold and reject, or see cancellation and admit a hold consistent with the then-visible rows. The inspected path cannot create future overbooking solely by cancelling a past row. No cross-operation DB race was executed in this audit. There is no operator reservation to cancel.
4. **History.** A late cancellation changes stored status and Prisma `updatedAt`. It retains the original interval and identity fields but shows a new terminal status for an ended interval, with no separate late-cancellation event in this flow.
5. **Intent.** This is confirmed pre-existing behavior. Old tests show that the predicate is status-based. They do not establish a deliberate business requirement to allow after-the-fact edits. The historical mutation is a product-policy gap surfaced by the new UI.
6. **Recommended rule, for approval.** Allow cancellation only of an owned `BOOKED` hold whose start is strictly in the future at server decision time. Reject requests once the interval starts or ends, preserve stored history, and communicate why the option is unavailable. Put the temporal check in the atomic backend predicate and add before/start/end boundary and concurrent-write tests. If an explicit product decision permits cancelling during an interval, use a strict end-time cutoff instead and document the impact on historical reporting. Do not add an `EXPIRED` persisted state or migrate data without a separate decision.

## Regression and test evidence

| Evidence | Result |
| --- | --- |
| Full frontend unit suite | **Passed in retained log** · 871 tests, 49 files. The audit verified the tested snapshot's feature-source hashes after LF normalization. The unit suite was not rerun during this review. |
| Full backend unit/Supertest suite | **Passed in retained log** · 1,702 tests, 73 passing files and two fully skipped files. Confirmed both changed backend test files match the tested snapshot. The suite was not rerun during this review. |
| Guarded DB cases | **Skipped / BLOCKED** · 16 in the retained backend log. No approved disposable PostGIS target was used. No Docker, DB, Redis or migration process was started. |
| Typecheck and lint | **Passed independently** · Both package typechecks and lint commands exited zero in the dotenv-free snapshots. |
| Next.js production build | **Passed in retained build evidence** · Verified the compiled hold route in the App Router manifest and served it successfully with `next start`. Incremental review did not run a new production build. |
| Chrome 375 px saved scenario | **Passed independently** · Verified guest redirect, history/error/retry, legacy values, dialog focus, single online DELETE, refetch, error handling, second account isolation and booking success navigation. A loopback Socket.IO warning occurred because the fixture does not provide a socket server. |
| Chrome 1280 px offline scenario | **Failed expected product behavior** · Reproduced locked dialog and automatic send on reconnect. The post-ack failed-GET sub-check passed. The transport probe intentionally produces blocked network responses. |
| Live provider, hosted TLS and DB end-to-end | **Not executed** · Out of scope for this audit. |

Station discovery search, filters and result APIs are unchanged. Its header now adds an authenticated entry point. Station detail source is unchanged. The booking request and capacity calculations are unchanged. Booking confirmation now uses the shared dialog and routes users toward hold history. The auth change adds only the protected history path. Trip planning, dashboard, Live Trip, trip history, SOS, CoPilot, shared auth/refresh implementation and themes have no source changes in the manifest. The baseline frontend and backend regression evidence supports these checks, while full manual testing of every route was outside the review.

## Documentation and next steps

- **PASS** · The feature and implementation documents correctly describe the endpoints, enum, ownership, unknown provenance, status-only cancellation, follow-up notification risk and guarded DB limitation. The reported counts and 375 px scope match the retained evidence. [Feature documentation](CHARGING-HOLD-MANAGEMENT.md) · [Implementation report](CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md)
- **WARNING** · The documentation's progress, retry and confirmation claims cover observed online behavior. Add the offline limitation now or update the documents when it is fixed. Document the approved interval policy and distinguish stored status from time-based eligibility.
- **Required before merge** · Disable queued destructive cancellation and provide offline/failure recovery. Test no DELETE on reconnect unless the user confirms again, modal dismissal and recovery, an offline history load, session changes, and successful acknowledgement with a failed follow-up GET. Scope changes to the hold feature so the shared query defaults remain intact.
- **Required product decision** · Approve the cancellation cutoff and whether legacy ended records may be edited. Apply the decision in the API and UI with guarded PostGIS tests before enabling public hold management.
- **Before production** · Validate real concurrent cancellation and booking/capacity behavior with a disposable database, add the private cache policy, and verify post-write notification failures and HTTPS/browser behavior at the chosen ingress.

**Approval state.** Stop with the report. No files were staged, committed, pushed or merged. The only new working-tree file from this audit is this report.
