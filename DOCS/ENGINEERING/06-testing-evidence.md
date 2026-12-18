# Test evidence and verification procedure

## Local check on 18 December 2026

Source revision `87aaab8`, based on `main`. The documentation worktree used an offline frozen install, the shared type build and Prisma generation. These results describe the source tree and local test doubles. They do not establish the state of any hosted deployment.

| Check | Observed result |
| --- | --- |
| `pnpm build` | Passed |
| `pnpm typecheck` | Passed after the build generated the frontend declarations |
| `pnpm lint` | Passed |
| Frontend tests | 49 files, 892 passed |
| Backend tests | 79 files passed, four skipped. 1,805 tests passed and 35 skipped. |
| Combined | **2,697 passed, 35 skipped** |

A clean pre-build typecheck initially lacked generated frontend image declarations. Use the [CI order](../../.github/workflows/ci.yml) when reproducing from a fresh checkout.

## Repeat the checks

Use the pinned Node and pnpm versions in [the root setup](../../README.md#local-development). Run from the repository root with isolated local configuration.

```sh
pnpm install --frozen-lockfile
pnpm --filter @safarai/types build
pnpm --filter @safarai/backend db:generate
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

The database-backed suites cover [garage scale](../../backend/src/routes/garage-scale.integration.test.ts), [password recovery](../../backend/src/routes/password-recovery.integration.test.ts), station repository behaviour and station capacity races. The ordinary test result excludes the skipped cases. Inspect the [disposable PostGIS job](../../infra/staging/verify-ci-postgis.sh) for its exact selection, upgrade path and cleanup. Run only against disposable infrastructure. Do not count the CI configuration as a local pass.

## Regression checks to record separately

| Area | Exercise | Evidence to retain |
| --- | --- | --- |
| Identity | Sign in, refresh, simulate 24 hours idle, sign out, attempt to read another fixture user’s trip | Status and expiry behaviour without tokens |
| Planning | Select two places, compare preview with road result, omit elevation and request a day plan | Provider, input provenance and correct warning |
| Discovery | Run a point search, then a corridor with and without plug filters. Simulate a failed source. | Counts, source status, gaps and separate unknown plugs |
| Holds | Race requests against one available slot, simulate a lost response and cancel | One committed hold and reconciled owner view |
| Live | Start twice, submit stale version, deny GPS, reconnect, finish | Stable trip ID, conflict and cleared location |
| Deployment | Test direct API and web proxy, refresh cookie and authenticated socket | Matching revisions and sanitised HTTP results |

The most recent local run did not verify hosted provider entitlements, delivered recovery mail, a real device GPS session, production secret rotation or hosted migrations. Older dated reports retain their own test counts. See [release checks](07-mvp-and-release.md).
