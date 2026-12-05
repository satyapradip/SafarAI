# SafarAI

<img src="frontend/public/favicon.svg" alt="SafarAI route mark" width="48" height="48">

SafarAI helps travelers plan electric road trips in India. Start with two places, add vehicle and battery details, then review the route, estimated energy use, and compatible charging candidates.

[Latest CI for `main`](https://github.com/satyapradip/SafarAI/actions/workflows/ci.yml?query=branch%3Amain) · [Engineering docs](DOCS/ENGINEERING/README.md) · [Release status](AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md)

## What you can do

| Area | Current behavior |
| --- | --- |
| Trip planning | Plan as a guest. Search for route endpoints and review deterministic energy estimates with input assumptions and unknowns labeled. |
| Charging | Search stations by location and connector. A local hold records a slot inside SafarAI. Charger availability and operator confirmation require a source that supplies those observations. |
| Live Trip | Start, pause, resume, and finish a planned trip after signing in. Device location requires permission. The server confirms lifecycle changes and recorded measurements. |
| Account and trip records | Manage a vehicle garage, view recorded trips, add a private journal note and expenses, and submit an account deletion request for review. |
| CoPilot and SOS | CoPilot explains supported journey information. SOS offers emergency calling and can save a confirmed private incident. Emergency dispatch is outside the service. |
| Interface | The landing uses beige, deep blue, and black, with a responsive EV hero and frosted panels. The sun or moon toggle remembers the selected theme, and scroll motion respects reduced-motion preferences. |

## Architecture

`frontend/` runs the web app on Next.js 16.4.6 and React 19 with Tailwind CSS. `backend/` serves the Express REST API and Socket.IO events. PostgreSQL with PostGIS stores accounts, trips, and spatial station data through Prisma. Redis supports session revocation, rate limiting, and cache. `packages/types/` holds shared TypeScript and Zod contracts.

[Architecture](DOCS/ARCHITECTURE.md) · [Routes and screens](DOCS/PAGES.md) · [API inventory](AUDIT/FINAL-BACKEND-VERIFICATION.md) · [Design system](DOCS/DESIGN.md)

## Local development

Use Node `24.22.1` from `.nvmrc` and pnpm `11.22.0` from `package.json`.

```sh
pnpm install --frozen-lockfile
```

For a fresh isolated development database, the Compose file provides PostgreSQL 16 with PostGIS and Redis 7. Start these from the machine where you intend to run development infrastructure.

```sh
docker compose up -d --wait
```

Create `backend/.env` from [the backend example](backend/.env.example). Set `DATABASE_URL` and `DIRECT_URL` to the local database in [Docker Compose](docker-compose.yml), `REDIS_URL` to the local Redis service, `CORS_ORIGIN` to `http://localhost:3000`, and distinct local values for `JWT_SECRET` and `JWT_REFRESH_SECRET`. Remove the example database URL’s hosted-SSL setting for the local Compose database. Configure providers only for the workflows you plan to use.

The frontend defaults to `http://localhost:5000/api/v1`. Set `NEXT_PUBLIC_API_URL` or `NEXT_PUBLIC_WS_URL` in `frontend/.env.local` when using a different origin. Public variables are included in the browser bundle. A browser-facing Ola Maps key, when used, must be separate from the backend key. [Environment variable names](.env.example)

After confirming both database URLs point to the isolated local database, apply the committed schema and start the app.

```sh
pnpm --filter @safarai/backend exec prisma migrate deploy --schema prisma/schema.prisma
pnpm dev
```

| Service | Local address |
| --- | --- |
| Frontend | [localhost:3000](http://localhost:3000) |
| API | `http://localhost:5000/api/v1` |
| Liveness | [GET /api/v1/health/live](http://localhost:5000/api/v1/health/live) |
| Readiness | [GET /api/v1/health/ready](http://localhost:5000/api/v1/health/ready) |

## Verification

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

GitHub Actions also checks the frozen lockfile. Database integration tests are opt-in. Use the [disposable infrastructure runbook](AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md) to prepare an isolated target and run those cases.

## Next phase

The `main` checkpoint at `994e3d2` passed CI. The next milestone is **Phase 12 production hardening**. Start on the designated QA device with a fresh migration through `0006`, an upgrade from `0005` with existing fixtures, and real database and Redis workflow checks. Capture live provider, HTTPS, accessibility, and privacy operations evidence before the Phase 13 pilot. [Phase 12](DOCS/PHASES.md#15-phase-12--production-hardening) · [Passing CI run](https://github.com/satyapradip/SafarAI/actions/runs/47433744600)
