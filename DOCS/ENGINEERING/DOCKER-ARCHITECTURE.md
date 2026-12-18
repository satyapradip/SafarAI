# SafarAI Docker architecture

This is the isolated Compose topology. The [hosted topology](01-system-architecture.md#runtime-boundaries) has a different ingress path. For either topology check the API and web revisions together, the seven [migrations](../../backend/prisma/migrations), Redis readiness and a discovery request. The directory timer runs in the API only when enabled.


The local staging definitions use application source at the approved base `c9e3e0e43efad0a01dcbd678965de830c7b6ab07` plus the infrastructure diff. This is an isolated QA topology. The existing development `docker-compose.yml` remains separate.

```mermaid
flowchart LR
  browser["QA browser · localhost:3000"] --> gateway["Gateway · loopback HTTP only"]
  subgraph app["Internal app network"]
    gateway --> web["Web · Next standalone"]
    gateway --> api["API · Express + Socket.IO"]
  end
  subgraph data["Internal data network"]
    api --> postgres["PostgreSQL 16 + PostGIS 3.7"]
    api --> redis["Redis 7.4 · AOF"]
    migrate["One-shot Prisma"] --> postgres
  end
```

| Definition | Responsibilities |
| --- | --- |
| [frontend/Dockerfile](../../frontend/Dockerfile) | Installs from the workspace lockfile on Node 24.22.1 with Corepack reading pnpm 11.22.0 from the root manifest. Builds shared types and the standalone web server. Copies static/public files explicitly. Runs as `node`. Standalone tracing is opt-in through `SAFARAI_NEXT_STANDALONE`, with the monorepo as tracing root. The ordinary Next config keeps its existing mode. |
| [backend/Dockerfile](../../backend/Dockerfile) | Builds shared types, generates Prisma and builds the API. Deploys production dependencies and relocates the generated Prisma client into the deployed tree. Uses the same Debian/OpenSSL base across stages for Prisma and argon2. The API image has no migration CLI or start-time migration. The separate `migrate` target retains the CLI and unchanged migrations. Both run as `node`. |
| [compose.staging.yaml](../../compose.staging.yaml) | Docker-only dependencies, four health probes, named data volumes, resource limits and private networks. API startup is gated on successful migration and healthy PostgreSQL/Redis. Gateway startup waits for web and API health. Later outages are reflected in API readiness. Compose startup dependencies alone do not remove existing requests or restart a running unhealthy container. |
| [nginx.conf](../../infra/staging/nginx.conf) | Fixed upstreams for web, `/api/v1/` and `/socket.io/`. Supports polling and WebSocket upgrade on the same origin. The sole host publication is IPv4 loopback. No request access log. Incoming forwarding headers are replaced with the local gateway's trusted-hop perspective. |
| [.dockerignore](../../.dockerignore) | Excludes recursive environment files, keys, generated dependencies, data, private evidence and developer artifacts. The lockfile, workspace configuration, source, Prisma history and assets remain available. [.gitattributes](../../.gitattributes) preserves LF for container shell scripts on Windows checkouts. |

The API mounts only its database password, Redis password and two JWT secret files. Its wrapper constructs fixed internal database and Redis URLs, exports the existing application variables, then replaces itself with Node so SIGTERM reaches the server. The migration container mounts only the migration password. PostgreSQL and Redis have separate volume and credential lifecycles. The gateway, web, API, migrator and Redis drop Linux capabilities and prohibit privilege escalation. Application health checks use Node HTTP requests and real application routes. API readiness uses dependency checks, while `/api/v1/health/live` is a process probe. The API has 20 seconds to stop for its 10-second application shutdown budget.

This stack has no provider credentials or provider egress path from the application containers. Browser-side provider configuration has a separate approval boundary because browser traffic is outside Docker networking. Use fixtures for route and charging acceptance on this topology. Next image optimization from external hosts is likewise outside this isolated smoke topology. A later approved HTTPS ingress must route both API and Socket.IO, replace or correctly compose forwarding headers, set the exact proxy hop count and preserve the same-site secure refresh cookie. The loopback stack cannot provide HTTPS cookie acceptance evidence. See [runbook](STAGING-RUNBOOK.md) and [database design](DATABASE-STAGING-ARCHITECTURE.md).

References for build layout and compatibility. [Next standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) · [pnpm deploy](https://pnpm.io/cli/deploy) · [Node image tags](https://hub.docker.com/_/node/tags?name=-bookworm-slim)
