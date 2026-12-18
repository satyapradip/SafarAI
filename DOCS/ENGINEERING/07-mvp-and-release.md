# Release and deployment checks

The current application supports guest planning, EV estimates, multi-source charger discovery, account and garage management, local holds, live tracking, trip records, expenses, CoPilot and private SOS records. See [feature boundaries](04-feature-dossiers.md) and [latest local checks](06-testing-evidence.md). A release decision needs deployment-specific evidence.

## Before deployment

1. Record the reviewed commit and lockfile. Build the API and frontend from the same commit. Use the pinned Node 24 release and pnpm version in the root manifest. Follow the [test procedure](06-testing-evidence.md).
2. Select an isolated staging database, Redis instance and separate signing keys. Compare the actual branch and database with the intended target. A pooled hostname only identifies the connection mode.
3. Review migrations [0001 through 0007](../../backend/prisma/migrations), migration history and recovery options. Keep migration credentials separate from the running service. Verify PostGIS and the application role. Use the [staging runbook](STAGING-RUNBOOK.md) for the isolated stack.
4. Configure [provider settings](../DATA-SOURCES.md) on the API. Verify provider permissions independently. Enable additional sources only when the data and quota terms are understood.

## Deploy the API first

Use the repository root as the working directory. A hosted Node service can build the shared package, generate Prisma and compile the API with this build command.

```sh
corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm --filter @safarai/types build && pnpm --filter @safarai/backend db:generate && pnpm --filter @safarai/backend build
```

Use `node backend/dist/index.js` as the **start command**. The compiled entry point only exists after a successful build. Respect the host’s port setting. Set the health path to `/api/v1/health/ready`. A live process can still fail readiness when PostgreSQL or Redis is unavailable.

## Connect the web app

For a same-origin deployment set `NEXT_PUBLIC_API_URL=/api/v1`. Rewrite `/api/v1/:path*` to the matching API origin with `/api/v1/:path*` preserved. Verify the resulting path has no literal trailing asterisk. Set `NEXT_PUBLIC_WS_URL` to the endpoint used for Socket.IO. Check the server’s `CORS_ORIGIN` against the actual web origin. Rebuild after changing public build-time values.

## Verify in staging

| Request or action | Expected observation |
| --- | --- |
| GET `/api/v1/health/live` and `/api/v1/health/ready` | Process responds and dependency checks pass. |
| POST `/api/v1/stations/discover` with JSON `{}` directly and via the web domain | Both return 400 with `VALIDATION_ERROR` before provider calls. A 404 suggests a missing route or a proxy mismatch. |
| GET `/api/v1/stations/bookings/my` without a token | API returns 401. Repeat through an authenticated account to check access. |
| Submit a [valid corridor request](02-api-contracts.md#discovery-and-cost-examples) | Review sources, failures, limits and connector evidence. A successful empty result alone does not prove coverage. |
| Sign in, refresh, reconnect during a live test and log out | Cookie scope, socket permissions and revocation work through the deployed origins. |

Record the revision, origin, migration level, status and sanitised request IDs. If a feed fails, disable its flag or remove its paired configuration and retest. If builds diverge, restore the last compatible application pair after checking schema compatibility. Treat database recovery as a separate reviewed operation.

## Production readiness monitor

[SafarAI production readiness](https://github.com/satyapradip/SafarAI/actions/workflows/production-readiness.yml) checks the public Render API every ten minutes. Select **Run workflow** on `main` to check before a demo. The job requires HTTP 200, JSON status `READY` and `ok` for both PostgreSQL and Redis. It retries twice to allow a cold start and marks the run failed if all three attempts fail. It uses no secrets and never signs in or deploys.

If a run fails, compare [Render readiness](https://safarai-api.onrender.com/api/v1/health/ready) with the [Vercel route](https://safar-ai-seven.vercel.app/api/v1/health/ready). Check Render Events, logs and [platform status](https://status.render.com/) for backend failures. If only Vercel fails, check the API rewrite.

[GitHub schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) may run late or skip runs. Public repositories lose scheduled runs after 60 days of inactivity. [Render Free](https://render.com/docs/free) can sleep after 15 idle minutes. Continuous operation can consume 744 of the workspace’s 750 shared free hours in a 31-day month. Monitor usage across services. To pause, select **Disable workflow** from this workflow’s menu in Actions.

## Remaining engineering work

Evaluate source coverage against known stations, obtain operator confirmation where available, coordinate process-local quotas across replicas and test sustained sync on hosts that sleep. Keep emergency dispatch, verified bay guarantees and turn-by-turn navigation outside current release claims.
