# SafarAI isolated staging runbook

Record the exact candidate with `git rev-parse HEAD`. Use matching API and web builds and verify migrations through `0007_password_recovery`. See [release checks](07-mvp-and-release.md) for a functional hosted setup. Confirm the infrastructure diff before building and record it with the eventual image digests. The commands under runtime require separate approval for image builds, container startup, volumes, service connections and migrations. Public ingress, real provider calls, credentials and DNS have their own approval gates.

## First free frontend preview

For a personal, non-commercial evaluation, use a Vercel Hobby project and its generated HTTPS address. A domain purchase and a Cloudflare account are optional. Keep the full traveler journey on the local fixtures until the backend has an approved staging host. [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines) · [Generated domains](https://vercel.com/docs/domains/working-with-domains)

1. Review the candidate diff and confirm CI for that revision. In Vercel choose Add New → Project, select only the SafarAI repository and check the settings before the first deployment.
2. Choose Next.js, root directory `frontend` and Node 24.x. Enable including files outside the root so the shared types package and root lockfile are available. Use Corepack with the root packageManager pin; confirm pnpm 11.22.0 in the build log. [Vercel package managers](https://vercel.com/docs/package-managers)
3. Set the install command to `pnpm --filter @safarai/frontend... install --frozen-lockfile` and the build command to `pnpm --filter @safarai/types build && pnpm --filter @safarai/frontend build`. Keep the framework output directory default.
4. For this frontend-only project, set `NEXT_PUBLIC_API_URL=/api/v1` and `NEXT_PUBLIC_WS_URL=/` for every environment you intend to preview before building. These relative paths keep requests on the preview host. Leave the standalone Docker build flag unset. Keep all backend credentials out of Vercel.
5. On the generated HTTPS address, test the landing page, mobile and desktop layouts, and From/To handoff to the planner. Use only synthetic input. The preview has no authentication API, database, real route calculation, reservations, recovery delivery or live model service. Use the Network panel to confirm that no request targets localhost. Share it as a frontend preview only.

**Historical frontend-only rehearsal.** the frontend-scoped build commands above succeeded using the installed frozen workspace and the two relative settings. Chromium preserved the guest trip inputs; a synthetic sign-in returned a same-origin 404 and displayed the error state. Zero foreign requests were observed during that check. Hosted build and browser verification remain pending.

For full staging, first approve a stable HTTPS origin and ingress for both REST and Socket.IO, an isolated API service, PostGIS with separate migration/runtime identities, persistent Redis, and a recovery transport supported by the host. Obtain synthetic test accounts and mount references through the host's secret store. Keep local CoPilot and provider-free directions while the budget is zero. Render Free blocks Gmail SMTP on port 465, expires free Postgres after 30 days, and loses free Key Value data on restart. A Cloudflare Quick Tunnel ends when the process on your PC stops. [Render free limits](https://render.com/docs/free) · [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

## Configuration inventory

Use a dedicated shell with an external secret directory. The existing project templates remain reference material. Compose does not import the local frontend or backend environment files. Examples below contain placeholders only.

| Setting | Purpose and safe example |
| --- | --- |
| `STAGING_SECRETS_DIR` | Absolute host directory outside the checkout. Must contain six independent single-line, 64-character random hex files named `postgres-bootstrap`, `postgres-migrator`, `postgres-runtime`, `redis-password`, `jwt-access`, and `jwt-refresh`. Store via the approved secret workflow and keep host directory access restricted. |
| `STAGING_ORIGIN` | Local default `http://localhost:3000`. Use this exact origin for local browser checks. The gateway separately rejects Socket.IO requests with other explicit browser origins. For hosted staging, set the explicitly approved canonical HTTPS origin before building the web image. The gateway derives its host and socket origin allowlist from that value. Configure the TLS ingress to preserve the approved Host. No trailing slash. The public API origin is derived from this input, with no separate backend application setting. |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL` | Frontend build inputs derived as `<staging-origin>/api/v1` and `<staging-origin>`. Rebuild when changing them. Direct Next builds may omit the socket override if the API serves Socket.IO on the same origin. |
| `NODE_ENV`, `DEMO_MODE`, `PORT`, `CORS_ORIGIN`, `TRUST_PROXY_HOPS` | API runtime sets production mode, demo off, port 5000, exact `<staging-origin>`, and one trusted local gateway hop. Review the hop chain before changing ingress. |
| `DATABASE_URL` | Composed inside API and migration containers. API example `postgresql://<runtime-role>:<secret>@postgres:5432/<staging-db>?schema=public`. Migration uses the separate migration identity. External URL input is not accepted by the staging wrappers. |
| `DIRECT_URL` | Dedicated migration job only, same direct PostgreSQL service and migration identity in this topology. Example `postgresql://<migrator-role>:<secret>@postgres:5432/<staging-db>?schema=public`. |
| `REDIS_URL` | Assembled in the API from the staged secret. Example `redis://:<secret>@redis:6379/0`. Redis is private. |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | API runtime only. Distinct mounted values. Do not put them in Compose interpolation, build inputs, or frontend variables. |
| Optional Gmail overlay | Add compose.staging.gmail.yaml after the base file. Mount gmail-user, gmail-app-password and recovery-email-from on the API. Recovery links use the approved STAGING_ORIGIN. Provision authorized SMTP egress to smtp.gmail.com on TCP 465 and approve one test recipient before attempting delivery. |
| Optional AI overlay | Add compose.staging.ai.yaml after the base file. Mount mistral-api-key and gemini-api-key on the API. Separately authorize TLS egress on TCP 443 to api.mistral.ai and generativelanguage.googleapis.com and agree on the request budget. |
| Routing and discovery | Street tiles load in the browser from tile.openstreetmap.org. These Compose overlays supply no routing or station provider credentials. Request separate approval for live directions and verify the approved station source before making availability claims. |

Local Compose mounts file-backed secrets. It cannot reliably remap their UID/GID/mode for bind-mount sources. Verify via a read-permission test that the designated non-root container user can read its mounted files, with no secret contents in output. On Linux use restricted host-directory traversal and explicit access for the relevant image UIDs. Prefer the platform's secret mechanism for a future shared deployment. Never set permissive access on a shared parent directory, copy secrets into the context, or use the same material across services or environments.

## Windows Engine and static checks

From regular PowerShell:

```powershell
Set-Location -LiteralPath 'E:\SafarAI'
$docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
& $docker --version
& $docker compose version
& $docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
& $docker --context desktop-linux version
wsl.exe --status
```

Require both client and server sections. Verify the selected backend in Docker Desktop Settings. If WSL 2 is selected and absent, an administrator can run `wsl.exe --install --no-distribution` after explicit device approval, restart Windows if prompted, then verify `wsl.exe --status` and select the WSL 2 engine. If Hyper-V is selected, use an elevated shell to inspect `Get-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V-All` and `Get-Service vmcompute,vmms,com.docker.service`. Enable a missing feature only with explicit device approval and supported Windows edition and firmware virtualization. The Hyper-V enable command is `Enable-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V-All -All`. Inspect Docker Desktop Troubleshoot and local backend startup logs before choosing a recovery path. Avoid factory reset and data cleanup. Contact the device owner before restarting Desktop if it could affect existing containers. [Docker Desktop diagnostics](https://docs.docker.com/desktop/troubleshoot-and-support/troubleshoot/) · [Install WSL](https://learn.microsoft.com/en-us/windows/wsl/install)

Static validation needs no Engine or actual secret files:

```powershell
node infra/staging/validate-config.cjs --offline
node infra/staging/validate-config.cjs $docker
node --check frontend/next.config.mjs
node --check infra/staging/copy-prisma-client.cjs
```

The validator uses synthetic secret paths and forces Compose to ignore the root dotenv file. Do not render real compose model output into logs. Verify exact Node `24.22.1` and `corepack.cmd pnpm --version` returns `11.22.0`. The installed side-by-side toolchain can be selected for a dedicated PowerShell session using the path in the device report.

## Runtime acceptance after separate approval

Provision the new isolated secrets, choose a clean checkout, and preflight the exact local context. Confirm neither `DOCKER_HOST` nor a remote context will redirect commands. The following are planned, not executed:

```powershell
$env:STAGING_SECRETS_DIR = '<absolute external staging secret directory>'
$env:STAGING_ORIGIN = 'http://localhost:3000'
$stack = @('--context', 'desktop-linux', 'compose', '--env-file', 'NUL', '-f', 'compose.staging.yaml', '-p', 'safarai-staging')
& $docker @stack config --quiet
if ($LASTEXITCODE) { throw 'Compose model invalid' }
& $docker @stack build web api migrate
if ($LASTEXITCODE) { throw 'Image build failed' }
& $docker @stack up -d --wait --wait-timeout 180
if ($LASTEXITCODE) { throw 'Staging startup failed. Review migration and readiness evidence.' }
& $docker @stack ps -a
Invoke-RestMethod 'http://localhost:3000/api/v1/health/live'
Invoke-RestMethod 'http://localhost:3000/api/v1/health/ready'
& $docker @stack exec -T web id -u
& $docker @stack exec -T api id -u
& $docker @stack exec -T postgres psql -X -v ON_ERROR_STOP=1 -U safarai_bootstrap -d safarai_staging -c "SELECT version(), postgis_full_version(); SELECT has_schema_privilege('safarai_runtime','public','CREATE') AS runtime_can_create, has_table_privilege('safarai_runtime','public._prisma_migrations','SELECT') AS runtime_can_read_migrations;"
& $docker @stack logs --tail 80 migrate
```

Expect green probes, nonzero application UIDs, both PostgreSQL privilege checks false, seven completed migrations through 0007_password_recovery, no published data ports and a successful one-shot migration exit. Run `nginx -t -c /tmp/safarai-nginx.conf` in the gateway and validate polling and WebSocket upgrades from the browser. Verify restart with Redis AOF recovery and API readiness dropping while a dependency is unavailable. Run static checks, unit checks and the disposable integration suite listed in the [release validation matrix](RELEASE-BASELINE-RECONCILIATION.md#release-validation-matrix). The plain HTTP stack does not substitute for HTTPS cookie and exact-origin CORS acceptance. Use fixture-backed journeys for the local beta, and verify trip planning, owner-scoped data, Live Trip recovery, null/unknown metrics, local hold semantics and SOS numbers 112 and 1033.

For normal shutdown use `& $docker @stack down` and preserve named volumes. Review the [restore rehearsal](DATABASE-STAGING-ARCHITECTURE.md#backup-and-restore-rehearsal) before a separate approved upgrade or recovery. If the same volume has an interrupted initialization or migration, stop and inspect the logs and migration ledger. Do not reset it or attach an existing development or production volume to this stack.
