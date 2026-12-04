# Final offline test evidence

Verification ran with Node 24 and pnpm 11.22.0. Project environment files were excluded and database test opt-in was disabled. The browser used a local production Next.js build, intercepted API fixtures and blocked external requests.

| Check | Result |
| --- | --- |
| Shared types | 20 suites, 445 tests passed |
| Backend | 73 suites passed and 2 had skipped cases. 1,700 tests passed. 15 guarded database cases are deferred. |
| Frontend | 48 suites passed. 851 tests covered app shells, account ownership, saved data, route and station truth states, and UI contracts. |
| TypeScript and builds | All workspace packages typechecked. Shared types, backend and production frontend builds passed. |
| Lint and whitespace | Workspace lint passed with zero warnings. `git diff --check` passed. |
| Production dependencies | The final registry audit reported zero advisories. Zod, Engine.IO and ws were updated to addressed versions. |
| Browser fixture run | Tested 24 paths or error states in light and dark modes at 375 and 1440 px. Landing also ran at 320, 768, 1024 and 1920 px. |
| Browser workflow checks | The local hero image loaded. The browser exercised the unchecked registration acknowledgement, privacy navigation, confirmed deletion requests, journal save and reload, expenses add and remove, and recorded zero energy. |

Windows blocked replacement of the in-use native Prisma engine. The offline build generated Prisma types with `prisma generate --no-engine`, which does not start PostgreSQL. The other device should use normal generation in a clean checkout.

The first GitHub test run exposed source checks that still read a locally retained landing illustration. The follow-up commit updates those checks to cover the committed landing components and the current reduced-motion rules. The original illustration remains in the feature workspace. [First GitHub run](https://github.com/satyapradip/SafarAI/actions/runs/47427259962)

```powershell
pnpm.cmd --filter @safarai/types build
pnpm.cmd --filter @safarai/backend exec prisma generate --schema prisma/schema.prisma --no-engine
pnpm.cmd --filter @safarai/types typecheck
pnpm.cmd --filter @safarai/backend typecheck
pnpm.cmd --filter @safarai/frontend typecheck
pnpm.cmd --filter @safarai/backend build
pnpm.cmd --filter @safarai/frontend build
pnpm.cmd lint
pnpm.cmd --filter @safarai/types exec vitest run --minWorkers=1 --maxWorkers=1
pnpm.cmd --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=1
pnpm.cmd --filter @safarai/frontend exec vitest run --minWorkers=1 --maxWorkers=1
```

The new migration, real PostgreSQL and Redis behavior, external providers, complete assistive-technology coverage and deployment are deferred. Phase 3 disposable evidence predates this candidate. [Other-device runbook](OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md)
