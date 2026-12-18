# SafarAI staging runtime validation

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the staging runbook](STAGING-RUNBOOK.md) and [test evidence](06-testing-evidence.md).


2026-12-05 · Phase 2 · Isolated local runtime verified after Engine recovery

## Latest result after Docker Desktop recovery

Docker Desktop 4.101.0 returned Linux Engine 29.10.1 in the `desktop-linux` context. Compose v5.8.1 and the approved source SHA `c9e3e0e43efad0a01dcbd678965de830c7b6ab07` were used throughout. The earlier failed attempt is recorded below for traceability. The final stack is running at `http://localhost:3000`, bound to host IPv4 loopback. The separate restore database is stopped with its disposable volume retained.

| Check | Runtime evidence |
| --- | --- |
| Staging credentials and isolation | Generated six independent 32-byte random values. Stored each as hex in a separate file under a dedicated `%LOCALAPPDATA%\SafarAI-Staging-c9e3e0e-*` directory. Verified the protected Windows ACL allows only the current user and SYSTEM, and checked the running Docker backend ownership. Compose resolved the six exact paths from that directory. Disconnected mount probes proved readability for the intended API, migrator, PostgreSQL and Redis users. No production credential or environment file was read. The exact target volume names, project container inventory and gateway port were checked before startup. Both target volumes were absent immediately before creation. |
| Images | Built web, API and migrator locally with the frozen workspace lockfile and pnpm 11.22.0. Tagged all three with the full approved SHA. Network-disabled checks verified Node 24.22.1, non-root runtime and absence of active dotenv files under the copied workspace. The credential directory was external and never mounted during a build. Docker reported sizes of 395,740,935 bytes (web), 523,800,283 bytes (API) and 1,303,756,711 bytes (migration tooling). The web generated standalone output, and the API image constructed the generated Prisma client and loaded argon2. |
| Startup and health | Gateway, web, API, PostgreSQL and Redis started. Web, API and data-service probes were healthy. The migration container exited 0 before API startup. Gateway frontend and API liveness/readiness returned 200. Runtime inspection confirmed no PostgreSQL or Redis host-port bindings. Nginx configuration passed its in-container syntax check. |
| PostgreSQL/PostGIS and migration roles | PostgreSQL 16.16 and PostGIS 3.7.0 answered spatial queries, and the charging-station GiST index was present. Migrator and runtime roles lacked superuser, create-database and create-role capabilities. Runtime lacked schema CREATE and migration-ledger read permission and had trip INSERT permission. Migrations 0001 through 0006 completed. A second deploy reported no pending migrations and an up-to-date schema. Stopping PostgreSQL yielded liveness 200 and readiness 503, with readiness back to 200 after restart. |
| Redis | Verified password-authenticated read/write, AOF enabled, fsync every second and no-eviction. A disposable test key survived restart. The API returned liveness 200 and readiness 503 during the Redis outage and recovered to readiness 200. Synthetic token refresh also passed against the running API. |
| HTTP and Socket.IO | Synthetic registration, authenticated profile, missing-token denial, exact allowed CORS origin, unapproved-origin rejection on auth writes and refresh rotation passed. The refresh response had Secure, HttpOnly and SameSite=Strict attributes. Verified Socket.IO polling and two WebSocket connections. A separate explicit-origin check initially found that a disallowed origin could upgrade. Added a local gateway-only origin check, ran `nginx -t`, recreated only the gateway and confirmed the approved browser origin still upgrades, a disallowed browser origin is rejected, disallowed polling returns 403, and clients without an Origin still work. SOS response contained 112 and 1033. |
| PostgreSQL backup and recovery | Created and listed a custom-format backup from synthetic staging data. Host and restore-container SHA-256 matched `37C207E0E643E8EFBB224F524B356E2A9AC52AD69E1D44DF08DAFF99952D182D`. Initialized fresh restore project `safarai-restore-c9e3e0e-147f7ee27a89` with different generated PostgreSQL credentials. The first single-transaction restore hit the already-installed PostGIS topology schema. Verified application tables were still absent, excluded only confirmed preinstalled schema definitions/comments from the reviewed TOC, and successfully retried. Verified one synthetic account, six migration entries, a PostGIS spatial query, migration-ledger isolation, and a TCP query by the restored runtime role. Source database was never used as the restore target. Backup artifacts were retained in a restricted external Windows folder. |
| Provider-free regression | After generating Prisma in the disposable, network-disabled test container, **284 tests in 9 suites passed** for routing, itinerary narrative integrity, charging search, local slot holds, Live Trip, trip and SOS ownership, SOS, and Socket.IO access. The first invocation omitted Prisma generation and eight suites could not initialize. The corrected run passed without source changes. |

Commands included the full-path Docker `version`, `volume ls`, `ps` and `inspect`; Compose `config`, `build web api migrate`, `pull --ignore-buildable`, `up --wait`, `run --no-deps migrate`, and staging-only `stop/start`; network-disabled image and mount probes; `nginx -t`; local HTTP/WebSocket probes; Redis authenticated configuration and fixture queries; PostgreSQL `psql`, `pg_dump -Fc`, `pg_restore --list` and `pg_restore --exit-on-error --single-transaction` against the new restore project; and the targeted Vitest run with no mounted secrets. The credential setup and checks emitted no credential values.

**Remaining validation.** This run used local HTTP with synthetic data. It did not validate a deployed HTTPS redirect/cookie flow, upgrade from a separate 0005 database, real provider availability or location inputs, public ingress/DNS, or production. The mocked routing and booking regressions complement the runtime smoke checks. They do not establish live routing-provider or charger-operator acceptance. Keep the staging gateway limited to loopback until separately approved.

The existing Git paths listed at the end remain the exact path inventory. This pass updated this report, the two runbooks, the gateway configuration, and its static validator. The prior `.gitignore` change and reconciliation report were preserved.

## Earlier attempt · Docker Engine gate

## Passed

- The checkout is `E:\SafarAI` on `main`. HEAD, the local upstream `origin/main`, and the live remote branch all resolve to the approved SHA `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The local ahead/behind count is 0/0.
- Docker CLI `29.10.1` and Compose `v5.8.1` responded by full executable path. The active context is `desktop-linux` and its endpoint is the local Windows Linux Engine named pipe.
- Reviewed the two Dockerfiles, the Docker ignore rules, the staging Compose definition, the infrastructure scripts and the staging documentation before attempting runtime work. Daemon-free Compose parsing and the repository's static validator passed with synthetic paths and `--env-file NUL`. They confirmed the declared staging build inputs, scoped secret mounts, internal networks, API readiness check and migration dependency. Static review found PostgreSQL and Redis have no host port mappings. The gateway publishes only `127.0.0.1:3000`, routes API and health paths, forwards WebSocket upgrade headers, and sets a 75-second socket read timeout. Redis is configured for AOF and no eviction. These findings apply to the definitions.

## Failed

**Gate A · Local Docker Engine unavailable.** A single bounded `docker --context desktop-linux version` query outside the sandbox printed the client section and then reported that Windows could not find `//./pipe/dockerDesktopLinuxEngine`. No server version was returned. Docker Desktop is installed, but both the Desktop and backend process counts were zero during this check. The `com.docker.service` and `vmcompute` services were stopped. The recent backend log contained repeated historical deadline errors and did not identify the active backend. Windows reported WSL is not installed. Available Docker Desktop settings did not identify WSL 2 or Hyper-V as selected. This is an environment failure. The earlier timeout and current missing pipe are separate observations. No Docker settings or Windows features were changed.

## Blocked and not tested

| Gate or check | Status | Evidence or remaining requirement |
| --- | --- | --- |
| B · Secret provenance, permissions and volumes | Blocked | `STAGING_SECRETS_DIR` was unset in this process. No secret content or directory permissions were inspected. Compose resolves the default names to `safarai-staging_postgres_data` and `safarai-staging_redis_data`. Existing volumes and contents could not be verified. Use fresh project-scoped staging volumes after checking the Engine inventory and verify the six staging-only secret files and ACLs before startup. |
| C · Static Compose validation | Passed | Configuration rendered to the validator with synthetic paths. No actual secret mounts, in-container file permissions, or effective network isolation were tested. |
| D · Images | Blocked | No builds, image tags, layer and context inspection, runtime UID, size, Next standalone launch or Prisma client artifact checks. |
| E–F · Startup, database roles and migrations | Blocked | No containers or volumes created. PostgreSQL version, PostGIS extension and queries, role permissions, Prisma ordering and repeat deploy, Redis persistence and health are unverified at runtime. |
| G · Gateway, Socket.IO and SafarAI regressions | Not tested | No frontend/API request, authentication, CORS, health, socket/reconnect, Redis recovery, trip planning, reservation, Live Trip, owner-access or SOS workflow was exercised. No provider was called. |
| H · PostgreSQL backup/restore and Redis recovery | Not tested | No backup, restore target, archive checksum, spatial restore or Redis recovery test was run. |

The first failure was environmental. No infrastructure or application correction was applied because the Engine gate failed before any build. This report is the only new file from Phase 2.

## Commands executed

- `git rev-parse --show-toplevel HEAD '@{u}'`, `git branch --show-current`, `git rev-list --left-right --count HEAD...origin/main`, `git ls-remote --heads origin main`, `git status --short -uall`, and `git diff --check`.
- Docker by full path with `--version`, `compose version`, `context show`, `context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'`, and one bounded `--context desktop-linux version`.
- `wsl.exe --status`, targeted process/service status checks, and filtered Docker Desktop settings and backend log checks. No raw settings or credential values were emitted.
- `node infra/staging/validate-config.cjs <docker-exe>` using portable Node 24.22.1. Also ran daemon-free `compose --env-file NUL -f compose.staging.yaml config --quiet` and extracted only volume names from the synthetic normalized model.

## Resume conditions

Open Docker Desktop on the Windows device and inspect its selected backend. If a Windows administrator must enable a missing feature, use the matching branch in the [staging runbook](STAGING-RUNBOOK.md#windows-engine-and-static-checks). For an approved WSL 2 setup, the admin install command is `wsl.exe --install --no-distribution`. If Hyper-V is selected, inspect it first using elevated `Get-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V-All`. Enable a missing feature only with separate device approval and after confirming Windows edition and virtualization support. [Docker Desktop backend requirements](https://docs.docker.com/desktop/setup/install/windows-install/#system-requirements) · [Microsoft WSL commands](https://learn.microsoft.com/en-us/windows/wsl/basic-commands)

Re-run from regular PowerShell after Desktop reports that it is running:

```powershell
$docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
& $docker --context desktop-linux version
```

Require both Client and Server sections. Then verify the dedicated staging secret directory and check the Engine for existing containers and volumes before the approved isolated build/start sequence. Do not reuse or delete any unknown volume. The Phase 2 approval already covers local runtime validation and disposable backup/restore. Public staging and production release remain separate.

## Final Git status

```text
 M .gitignore
 M frontend/next.config.mjs
?? .dockerignore
?? .gitattributes
?? DOCS/ENGINEERING/DATABASE-STAGING-ARCHITECTURE.md
?? DOCS/ENGINEERING/DEVICE-STAGING-READINESS.md
?? DOCS/ENGINEERING/DOCKER-ARCHITECTURE.md
?? DOCS/ENGINEERING/RELEASE-BASELINE-RECONCILIATION.md
?? DOCS/ENGINEERING/STAGING-RUNBOOK.md
?? DOCS/ENGINEERING/STAGING-RUNTIME-VALIDATION.md
?? backend/Dockerfile
?? compose.staging.yaml
?? frontend/Dockerfile
?? infra/staging/api.sh
?? infra/staging/copy-prisma-client.cjs
?? infra/staging/migrate.sh
?? infra/staging/nginx.conf
?? infra/staging/postgres-init.sh
?? infra/staging/read-secret.sh
?? infra/staging/redis.sh
?? infra/staging/runtime-grants.sql
?? infra/staging/validate-config.cjs
```
