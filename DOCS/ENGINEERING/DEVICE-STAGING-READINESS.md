# SafarAI staging readiness on this Windows device

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the staging runbook](STAGING-RUNBOOK.md) and [test evidence](06-testing-evidence.md).


2026-12-05 · Local tool remediation and verification · Implementation approval pending

## Checkout

- Repository path `E:\SafarAI`, branch `main`, HEAD `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`, upstream `origin/main`, remote `https://github.com/satyapradip/SafarAI.git`. Local ahead/behind counts are 0/0. A fresh read-only GitHub lookup returned the same SHA for the live default branch and `refs/heads/main`.
- The checkout contains the documented passing CI checkpoint `994e3d2d857fda2c9ff00ab50624ec4f8aba3311`. Current remote main is one commit ahead. Owner approval for `c9e3e0e` as the staging candidate remains unverified. [Release baseline reconciliation](RELEASE-BASELINE-RECONCILIATION.md)
- HEAD remained `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. Both engineering reports remain untracked. The reconciliation report and the unstaged `.gitignore` modification were preserved byte for byte. This readiness report was the only repository file updated during remediation.

## Tools and Windows setup

| Tool | Observed on this device | Setup or acceptance step |
| --- | --- | --- |
| Windows | Windows x64, OS build 26300 | Use Windows x64 installers and a fresh PowerShell session after setup. |
| Node.js | **`v24.21.0`**, confirmed from `C:\Program Files\nodejs\node.exe`. This is within the declared Node 24 range. The exact CI pin in `.nvmrc` is `24.22.1`. | The Node version check remains open for exact CI parity. Install or select `24.22.1` using the official Windows x64 release, then verify `node --version` and rerun `corepack.cmd pnpm --version` in the new shell. [Node release files](https://nodejs.org/download/release/v24.22.1/) |
| Package manager | **pnpm `11.22.0` verified.** Ran `corepack.cmd install` from the repository, which added the manifest-pinned version to the Windows user cache. Then `corepack.cmd pnpm --version` returned `11.22.0` with network access disabled for Corepack. Corepack is `0.36.0`. | Run pnpm through `corepack.cmd pnpm` from the checkout. [Corepack instructions](https://github.com/nodejs/corepack) |
| Docker Desktop | Installed at the standard Windows path. Desktop and backend processes are running. | Installation already present. Check Desktop's Engine status and Windows account permissions if the Engine remains inaccessible. [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) |
| Docker CLI and Compose | CLI `29.10.1` and Compose `v5.8.1` respond using `C:\Program Files\Docker\Docker\resources\bin\docker.exe`. Docker is outside this shell's PATH. Context is `desktop-linux`. | Use the full path or add Docker's `resources\bin` directory to the Windows user PATH and open a fresh shell. Verify `docker --version` and `docker compose version`. |
| Docker Engine | **No Engine response.** Inside the sandbox the named pipe denied access. Outside the sandbox, `docker version` timed out after 15 seconds. A separate read-only probe connected to the local Linux Engine pipe and sent `GET /_ping`, but received no HTTP status within four seconds. | The failure persists with access to the pipe. The evidence does not establish whether the Engine itself or Docker Desktop's proxy/backend is stalled. Use the checks below from a normal logged-in Windows PowerShell session. [Docker Windows permissions](https://docs.docker.com/desktop/setup/install/windows-permission-requirements/) |

Run these read-only checks from a regular PowerShell session outside the sandbox. A server version from the last command clears the Engine check. If it hangs, interrupt it with Ctrl+C and check the Engine indicator and troubleshooting panel in Docker Desktop.

```powershell
Set-Location -LiteralPath 'E:\SafarAI'
node --version
corepack.cmd pnpm --version
$dockerExe = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
& $dockerExe --version
& $dockerExe compose version
& $dockerExe --context desktop-linux version --format '{{.Server.Version}}'
```

## Staging configuration

Inspected `.env.example` and `backend/.env.example` by variable name. The root `.env` is absent. Both per-service `.env` files exist and are ignored. The checks below use presence and target classification only. Credentials, certificates, database volumes, images, caches, and service availability from the previous device are outside the evidence for this device.

| Stage | Required settings and evidence |
| --- | --- |
| Frontend build | `NEXT_PUBLIC_API_URL` must use the approved HTTPS API base ending in `/api/v1`. `NEXT_PUBLIC_WS_URL` is optional when sockets use the API origin. Both local values currently point to HTTP loopback. `NEXT_PUBLIC_OLA_MAPS_API_KEY` exists and needs a restricted staging browser credential for live provider checks. |
| Backend runtime | Set `NODE_ENV=production` for staged acceptance and keep `DEMO_MODE` off. Supply exact HTTPS `CORS_ORIGIN`, `DATABASE_URL`, `REDIS_URL`, separate `JWT_SECRET` and `JWT_REFRESH_SECRET`, and `TRUST_PROXY_HOPS` as appropriate for the ingress. Local mode is non-production and local CORS points to loopback. JWT variables are present but provenance is unverified. `PORT` has a default and is present locally. |
| Migration and dependency isolation | Supply a dedicated PostgreSQL/PostGIS staging database and a direct `DIRECT_URL` for migrations. Approve the runtime and migration identities and confirm a separate Redis service with staging-only access. All three local connection variables are present and point away from loopback. Those observations establish neither staging ownership nor isolation. Use new disposable fixtures and staging-only credentials. |
| Optional live provider checks | `OLA_MAPS_API_KEY`, `OPEN_CHARGE_MAP_API_KEY` and `GEMINI_API_KEY` are present, with authorization and scope unverified. `OPENWEATHER_API_KEY` is absent. Confirm provider access before live checks and record revocation of the historical Ola credential before using staging replacements. Core staging readiness does not require optional AI or weather acceptance. |
| Host and storage | Confirm the staging hostname, TLS/ingress permissions and database backup scope. No file-upload storage requirement was identified in the baseline audit. `.dockerignore` is still absent. Review and approve a build-context exclusion plan before any image work. |

## Approval gate

Local tool checks still open are exact Node.js CI parity and a responding Docker Engine. Staging approval remains separate and includes the source SHA, clean checkout, isolated resources, TLS, and provider credential gates documented above. Dockerization, builds, database connections, migrations, commits, pushes and deployment await approval.

## Approved staging infrastructure implementation

This addendum supersedes the earlier approval and tool status notes above. The owner approved source commit `c9e3e0e43efad0a01dcbd678965de830c7b6ab07` on `main` and authorized infrastructure definitions and static checks. Runtime execution remains a separate approval. This checkout has the approved source plus an uncommitted infrastructure diff.

| Change | What was implemented |
| --- | --- |
| `frontend/Dockerfile`, `frontend/next.config.mjs` | Production multi-stage Next image and opt-in workspace-aware standalone tracing. Ordinary Next configuration uses its previous output mode. |
| `backend/Dockerfile`, `infra/staging/copy-prisma-client.cjs` | Non-root API image with pruned runtime dependencies and generated Prisma client, plus a separate non-root migration image. |
| `compose.staging.yaml`, `infra/staging/nginx.conf` | Loopback-only gateway, two private networks, health and migration dependencies, restart rules, resource limits and staging-only named volumes. |
| `infra/staging/postgres-init.sh`, `migrate.sh`, `runtime-grants.sql` | PostgreSQL 16/PostGIS 3.7 bootstrap, separate administration/migration/runtime roles, immutable six-migration deploy, then restriction of migration metadata privileges. |
| `infra/staging/redis.sh`, `api.sh`, `read-secret.sh` | Authenticated Redis 7.4.12 with AOF and no eviction, scoped secret mounts, fixed internal targets and exec-form API launch. |
| `.dockerignore`, `.gitattributes`, `infra/staging/validate-config.cjs` | Build context exclusions, Linux shell-script line endings on Windows, and a daemon-free configuration check. |
| `DOCKER-ARCHITECTURE.md`, `DATABASE-STAGING-ARCHITECTURE.md`, `STAGING-RUNBOOK.md` | Design, environment inventory, startup and acceptance steps, isolated migration upgrade, backup, archive integrity, and restore rehearsal. |

The runtime inputs are `STAGING_SECRETS_DIR` and the optional local `STAGING_ORIGIN`. Web/API origins and existing runtime settings are derived from those and the configured internal service names. The API receives existing `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` and `JWT_REFRESH_SECRET` from authorized file mounts. Prisma receives migration-only `DIRECT_URL` and `DATABASE_URL`. No secret file was created or read for the implementation checks. The validator used a synthetic directory path, no dotenv import, and inspected the normalized topology without printing the model.

### Verification evidence

- `git rev-parse HEAD '@{u}'`, `git branch --show-current`, and `git status --short -uall` confirmed the approved base and the existing dirty paths. `git ls-remote --heads origin main` returned the approved SHA. The reconciliation report, existing `.gitignore` edit, and this report's original content were verified byte for byte. This report received this addendum. No Prisma schema, migration, business logic or development Compose change was made.
- The portable Node toolchain verified `v24.22.1` and `corepack.cmd pnpm --version` returned `11.22.0`; system Node remains `24.21.0`. The portable executable is in `%LOCALAPPDATA%\SafarAI\toolchains\node-24.22.1-bb136066\node-v24.22.1-win-x64`. Prepend that directory to PATH in the staging-validation shell for exact tool parity.
- Docker CLI `29.10.1` and Compose `v5.8.1` responded by installed path. `docker compose --env-file NUL -f compose.staging.yaml config --quiet` and `node infra/staging/validate-config.cjs <docker-exe>` passed. Git for Windows `sh -n` passed on all five shell scripts outside the sandbox. JavaScript syntax checks covered the Next config, Prisma relocation utility and validator. A Node import check verified the default and opt-in Next config states. `git diff --check` passed.
- `docker --context desktop-linux version` still did not return an Engine server version in the bounded check outside the sandbox. Prior evidence includes a successful named-pipe connection with no HTTP ping response, and Docker backend deadline errors. Windows reports WSL absent. Docker Desktop's selected backend remains unconfirmed, so the Windows prerequisites for the selected backend should be checked before changing it. Exact verification and approved-admin commands are in the [runbook](STAGING-RUNBOOK.md#windows-engine-and-static-checks).
- No image build or container start was attempted. Deferred checks include actual Dockerfile execution and artifact contents, BuildKit context exclusion, image/runtime compatibility and secret readability, Nginx startup, data-port isolation at runtime, Prisma migration/role verification, application readiness, backup/restore, and product workflow acceptance. No database or Redis connection was attempted. Static checks provide no runtime compatibility evidence.

| Priority | Remaining gate |
| --- | --- |
| P0 | Restore Engine response, approve the isolated runtime and secret directory, and confirm staging-only identities and volume ownership. Obtain separate approval before any build or runtime command. |
| P1 | Resolve image digests, verify secret mounts as the intended UIDs, clean and 0005-upgrade migrations, PostgreSQL/PostGIS compatibility, Redis restart, gateway routing, and backup restore on synthetic records. Decide the future HTTPS ingress, hostname and trusted proxy chain. |
| P2 | Approve provider scopes and rotation evidence before enabling provider traffic. Verify full-image vulnerability and supply-chain review, browser accessibility and privacy workflows, monitoring, and public release operations. Confirm shared Socket.IO delivery and rate-limit storage before increasing replicas. |
