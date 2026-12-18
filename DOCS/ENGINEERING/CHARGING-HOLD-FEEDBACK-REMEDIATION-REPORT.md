# Charging hold feedback reconciliation

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [hold management](CHARGING-HOLD-MANAGEMENT.md) and [test evidence](06-testing-evidence.md).


**Verdict — READY FOR INDEPENDENT REVIEW**

Verified on 9 December 2026 against `70bf9b6d1b52ec56ac44db35d368b0d9ffed74ab` on `chore/staging-infrastructure`. This verdict covers cancellation feedback in the frontend. Production release requires the checks below.

## Root cause and fix

A history GET and its corresponding DELETE answer different questions. History can show that a hold has been cancelled while the original cancellation response is still in flight. The prior coordinator removed the guard on terminal history and then discarded the later acknowledgement because the guard no longer existed. Its uncertainty notice could outlive both responses.

The coordinator now gives each request a stable operation ID. The guard for each hold tracks whether another DELETE may be sent. A separate ID determines which operation may publish feedback. The query cache keys include user and session epoch. A history request reconciles only the operation revision it observed when the read started.

| Event | User-visible result |
| --- | --- |
| Deadline passes and fresh history repeatedly returns `BOOKED` | The original action remains protected across route navigation. The uncertainty notice stays visible. Other holds remain actionable. |
| Fresh history reports `CANCELLED` before the DELETE returns | The row shows Cancelled, the guard retires and the matching uncertainty disappears. There is no success banner yet. |
| The original DELETE later returns a valid acknowledgement | The current operation can show “Hold cancelled” without restoring the guard. A newer confirmation or account takes precedence. An ambiguous late failure cannot reinstate old uncertainty. |
| Acknowledgement arrives first | Success is visible. A contradictory `BOOKED` read retains the guard until terminal history. The final row is ineligible and the acknowledgement remains visible. |
| A recognized rejection arrives | The user sees the rejection. Another confirmation becomes possible only after fresh history and only for a still-eligible future `BOOKED` hold. |

## Git state and exact remediation scope

The original implementation pass began at `c800fc00f87f53f1709f6021613c99d714b748bd` with an empty index, 17 modified tracked files and 17 untracked files. The inventory is the final manifest in the [timeout remediation report](CHARGING-HOLD-TIMEOUT-REMEDIATION-REPORT.md) plus `DOCS/ENGINEERING/CHARGING-HOLD-TIMEOUT-INDEPENDENT-REVIEW.md` as an untracked file.

At resumption, the worktree and index were clean. Commit `9b1ff3cf8c09d854b998d2d22522d246fa005144` already contained the charging-hold changes. Its successor `70bf9b6` added the main-branch and hosting audits. Local `main` and the locally recorded `origin/main` pointed to `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The current branch had three commits beyond that base and no configured upstream. This verification used local refs.

| Path | Scope and final state |
| --- | --- |
| `frontend/src/lib/charging-hold-operations.ts` | Stable request identity, independent feedback and history reconciliation. Already committed at resumption. |
| `frontend/src/lib/charging-hold-operations.test.ts` | Coordinator and QueryClient regression cases. Already committed at resumption. |
| `frontend/tests/charging-holds.browser.js` | Independent server-commit and response gates were committed at resumption. This pass also held the lost-response history read until the browser observed uncertainty. This fixture edit is unstaged. |
| `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT.md` | Updated feature guide, unstaged. |
| `DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md` | Updated current behavior and linked fresh verification, unstaged. Historical counts retained. |
| `DOCS/ENGINEERING/CHARGING-HOLD-FEEDBACK-REMEDIATION-REPORT.md` | This report, untracked. |

The API helper validates the response and the page uses the per-hold guard and the time/record eligibility check. Both were inspected. The existing route entry in `DOCS/PAGES.md` already links to the feature guide. Backend production files and the staging stack fell outside this feedback fix.

## Verification

Tests ran in a temporary frontend snapshot without active dotenv files. Compared frontend source, public assets, shared type source, package metadata, lockfile and relevant frontend configuration with the checkout. The production frontend used loopback endpoints. Chrome intercepted API requests and used synthetic records.

| Check | Observed result |
| --- | --- |
| Focused Vitest | 93 passed in five files, including eight coordinator tests. Zero failures. |
| Full frontend Vitest | 892 passed in 50 files. Zero failures. The focused cases are included in this total. |
| TypeScript and ESLint | Both exited 0. |
| Next.js 16.4.6 production build | Passed. Generated 22 static pages and included `/stations/bookings`. Earlier build attempts found missing files in the temporary copies of Next.js, engine.io-client and react-transition-group. Restoring files from locally installed packages resolved the build. |
| Chrome, 375 × 812 and 1280 × 800 | PASS at both sizes. Two `BOOKED` reads, the committed `CANCELLED` row, removal of uncertainty, absence of premature success, then a valid late acknowledgement were observed. Exactly one DELETE per timed hold. Independent actions, navigation, account switch and offline recovery also passed. |
| Git and whitespace | Tracked diffs and the new report passed whitespace checks. Final status is three unstaged tracked paths and one untracked report, with an empty index. |
| Backend and PostgreSQL/PostGIS | No backend files changed in this remediation. Backend tests and database integration were outside the run. |

On the first Chrome run, the older lost-response assertion timed out while waiting to observe uncertainty. Its GET could already have delivered terminal history and cleared that transient message. The fixture now holds this GET, checks uncertainty, releases the GET, and requires the notice to clear. This change is confined to the browser harness.

The coordinator tests cover the real deadline callback with fake timers, two successive `BOOKED` reads, each ordering of history and acknowledgement, a definitive rejection, an ambiguous failure after terminal history, a newer operation and a changed account. The Chrome fixture waits for the actual 10-second deadline. It gates the server-side row change independently of releasing the DELETE response. It checks row state, feedback and per-hold request counts through navigation, and exercises another hold independently.

### Commands

From the snapshot frontend using the installed packages on this machine. The isolated Vitest config resolves the source alias to the checked snapshot. For Chrome, use the repository fixture path and the named browser session.

```powershell
$vitest = 'E:\SafarAI\frontend\node_modules\vitest\vitest.mjs'
node $vitest run --config ./hold-timeout-vitest.mjs --minWorkers=1 --maxWorkers=1 --reporter=dot src/lib/charging-hold-operations.test.ts src/lib/charging-holds.test.ts src/lib/slot-hold.test.ts src/lib/auth-routes.test.ts src/lib/api-client.session.test.ts
node $vitest run --config ./hold-timeout-vitest.mjs --minWorkers=1 --maxWorkers=1 --reporter=dot
node .\node_modules\typescript\bin\tsc --noEmit --incremental false
node ..\node_modules\eslint\bin\eslint.js src --ext .ts,.tsx
node .\node_modules\next\dist\bin\next build
node .\node_modules\next\dist\bin\next start --hostname 127.0.0.1 --port 3187
playwright-cli -s=hold-feedback-final open about:blank --browser=chrome
playwright-cli -s=hold-feedback-final run-code --filename E:\SafarAI\frontend\tests\charging-holds.browser.js
git diff --check
```

## Remaining gates before deployment

1. **Review the release candidate.** Independently review both response orderings and the existing server changes in the charging-hold commit. Include the approved staging and feature changes in the release PR. Require green CI on the exact integrated SHA before deploying from `main`.
2. **Prove the database behavior.** Run the 16 guarded capacity and HTTP cases on an explicitly approved disposable PostgreSQL 16/PostGIS target matching staging. Verify lock waits and cutoff precision, both creation/cancellation orderings, owner isolation, one committed transition, one notification attempt and fixture cleanup. Rehearse migration from representative populated data. [Independent timeout review](CHARGING-HOLD-TIMEOUT-INDEPENDENT-REVIEW.md)
3. **Verify the hosted journey.** Supply trusted HTTPS ingress and frontend/API hostnames compatible with the Strict refresh cookie, or validate a same-origin proxy. Set hosted API/socket endpoints, restrict HTTP and WebSocket origins, then test sign-in, refresh, two accounts, reconnect and create → list → cancel on the deployed staging candidate. [Vercel readiness](VERCEL-FRONTEND-READINESS.md)
4. **Approve external features and public claims.** Confirm provider credential rotation, scopes, licensing and quotas and exercise only approved integrations. A local hold does not reserve a physical charger. Keep operator booking, payments and emergency dispatch outside public claims. Close the privacy, contact, retention and accessibility decisions for public launch. [Main readiness](../../AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md)
5. **Rehearse recovery.** Set backup schedule and retention, verify off-device restore, assign incident and backup owners, exercise alerts and rehearse rollback to a known release with compatible data. Validate shared rate limiting and socket fan-out before using multiple API instances. Earlier staging evidence records 25 PASS, 14 BLOCKED and 2 NOT TESTED on an older baseline. [Staging acceptance](STAGING-ACCEPTANCE-REPORT.md)

The in-memory guard covers route navigation in the same browser document and authenticated session. A full reload, a different tab or another device has its own cache. The server's conditional write protects persisted state across clients. Synthetic browser checks cannot establish hosted cookie behavior, real database contention, operator capacity or live provider availability.
