# SafarAI Vercel frontend readiness

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the staging runbook](STAGING-RUNBOOK.md) and [test evidence](06-testing-evidence.md).


**Verdict — BLOCKED for functional hosted testing.** The Next.js production build passed at `c800fc00f87f53f1709f6021613c99d714b748bd`. An authenticated preview needs a reachable HTTPS staging API and a frontend hostname on the same HTTPS site as that API, or a verified same-origin API proxy. A Vercel preview hostname and an unrelated API domain fail the current refresh-cookie contract. The local Docker staging stack can stay as it is.

**Audit date** 6 December 2026 (IST). **Source branch** `chore/staging-infrastructure`. **Parent** `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`.

| Status | Meaning |
| --- | --- |
| PASS | Confirmed in source, a local build, or the explicitly identified platform documentation. |
| FAIL | The current implementation fails the stated hosting case. |
| BLOCKED | Acceptance requires an approved environment, credential decision, or integration. |
| NOT TESTED | The hosted behavior or platform setting has yet to be exercised. |

## 1. Repository and build

| Finding | Status | Evidence |
| --- | --- | --- |
| Framework and scripts | PASS | `frontend/package.json` pins Next.js 16.4.6 and uses React 19. Scripts run `next dev -p 3000`, `next build` and `next start -p 3000`. The root scripts use Turborepo. Vercel should use the Next.js preset and its managed runtime. |
| Workspace | PASS | The root declares pnpm 11.22.0, lockfile format 9.0, and a workspace with `frontend`, `backend` and `packages/*`. `@safarai/types` exports compiled `dist` and must build before the frontend. `@safarai/config` provides workspace configuration. |
| Node | PASS | The root engine requires Node ≥24 and <25. `.nvmrc` and Docker specify 24.22.1. Select Vercel Node 24.x, which follows the platform's patch version. The audit device used Node 24.14.1. [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) |
| Local normal production build | PASS | Built shared types and ran the installed Next.js production build entry point in a temporary snapshot of the audited commit, with existing dependencies copied and workspace links resolved inside the snapshot. Turbopack compiled successfully, TypeScript passed and page generation completed. The snapshot contained no active dotenv files. An initial junction-based attempt failed because Turbopack resolves within the snapshot root. |
| Vercel install and build | NOT TESTED | The local check reused installed packages. A clean hosted install must confirm pnpm 11.22.0 and the frozen lockfile. Vercel's package-manager docs list pnpm 11 support, but automatic detection for a version-9 lockfile can select pnpm 9 or 10. Use Corepack to honor the repository pin. [Vercel package managers](https://vercel.com/docs/package-managers) · [Build configuration](https://vercel.com/docs/builds/configure-a-build#corepack) |
| Standalone output | PASS | `frontend/next.config.mjs` enables standalone output and workspace file tracing only when Docker sets `SAFARAI_NEXT_STANDALONE`. The Dockerfile copies the generated server, static files and public assets and starts that server directly. Leave the flag unset on Vercel and leave the Output Directory override disabled. |
| App Router | PASS | The build includes the landing, privacy and terms pages, login/register and dashboard pages, station lookup and holds, trip planner and journal flows, and dynamic station/trip routes. There is no frontend API route, auth middleware, or same-origin rewrite. Client-side guards control UI, and Express checks permissions on requests. The dynamic routes require normal Next.js hosting. |
| Public-page network behavior | FAIL | The public landing and legal pages render independently, but `app/layout.tsx` mounts the global auth, Socket.IO and CoPilot providers. The auth provider tries session restore and the socket provider opens a connection even on public pages. The fallback would generate local API/socket traffic in an unconfigured hosted build. |

### Proposed Vercel build settings

| Setting | Selection |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `frontend`. Enable inclusion of source files outside that directory so the workspace root, shared packages and lockfile remain available. |
| Node.js | 24.x |
| Package manager | Enable the documented Corepack setting and verify pnpm 11.22.0 in the build log. |
| Install Command | `pnpm --filter @safarai/frontend... install --frozen-lockfile` |
| Build Command | `pnpm --filter @safarai/types build && pnpm --filter @safarai/frontend build` |
| Output Directory and start | Keep the Next.js defaults. No custom start command. |

Run the frontend-scoped build to avoid the root Turbo build's backend Prisma generation task. Confirm from the hosted log that the commands run with workspace context and the frontend's dev dependencies available. [Vercel monorepos](https://vercel.com/docs/monorepos) · [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs)

## 2. Frontend environment and local endpoints

Names only are recorded for environment settings. The localhost column identifies the current local dotenv configuration by category and identifies source defaults separately. No dotenv values were printed.

| Name | Purpose and visibility | Build or runtime requirement | Localhost and exposure | Status |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Browser REST base, including the `/api/v1` prefix | Compiler accepts omission. Required for functional Vercel testing and enforced by the Docker frontend build. | Local dotenv points to loopback. Public endpoint metadata. A credential-bearing URL would be exposed. | FAIL |
| `NEXT_PUBLIC_WS_URL` | Browser Socket.IO endpoint origin | Optional when the API URL is absolute and Socket.IO uses the same origin. Set explicitly for a dedicated socket hostname or a relative API proxy. | Local dotenv points to loopback. Public endpoint metadata with the same exposure rules as the REST base. | FAIL for the current local value on Vercel |
| `NEXT_PUBLIC_OLA_MAPS_API_KEY` | Browser credential for direct Ola autocomplete/geocoding | Optional. Place search also has Photon and a limited local place list. Route planning still needs its own backend provider configuration. | Configured locally. This is a credential, so localhost is inapplicable. Any configured browser value is visible in bundles and provider requests. | BLOCKED pending provider approval and restrictions |
| `NEXT_PUBLIC_APP_NAME` | Public name declared in dotenv and the template | Unused by this frontend. Branding is in source. Omit on Vercel. | Set locally as text. No secret role. | PASS |
| `SAFARAI_NEXT_STANDALONE` | Server/build-only switch read by Next config | Docker build only. Leave unset for the managed Vercel build. | Unset in the audited local frontend and shell. No secret role. | PASS |
| `NODE_ENV` | Framework-managed mode. Controls development demo branches. | Next sets production mode for build/start. No project override needed. | Not a URL or secret. | PASS |
| `NEXT_TELEMETRY_DISABLED` | Build/runtime telemetry control set by the frontend Dockerfile | Optional, no application dependency. | Docker setting. Not a URL or secret. | PASS |
| `HOSTNAME` and `PORT` | Standalone Docker listener binding | Managed by the hosted runtime on Vercel. App scripts use a fixed local port. | Docker binds inside the container. No secret role. | PASS |
| `ENABLE_EXPERIMENTAL_COREPACK` | Vercel build-only switch for honoring the package-manager pin | Needed for the proposed pinned Vercel install. | Platform setting. Not a URL or secret. | NOT TESTED |

**Required Vercel settings by name** — `NEXT_PUBLIC_API_URL` and `ENABLE_EXPERIMENTAL_COREPACK` for the proposed build. `NEXT_PUBLIC_WS_URL` is conditional. `NEXT_PUBLIC_OLA_MAPS_API_KEY` is optional and should be omitted until approved. Backend credentials, provider server keys, database URLs, Redis URLs, and JWT signing secrets belong on the backend only. Next.js embeds referenced public variables at build time, so a changed endpoint or browser key needs a new build. [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables)

| Loopback literal or default | Status and disposition |
| --- | --- |
| `frontend/src/lib/api-client.ts:3` has an HTTP localhost REST fallback on port 5000 with the versioned API path. `realtime.ts` derives the same loopback origin when no socket override is supplied. | FAIL for hosted use without configuration. Set an explicit HTTPS API base. Consider a production configuration check that fails clearly if the base is missing or loopback. Keep the local development default. |
| `frontend/src/lib/realtime.test.ts:11–12` uses HTTP localhost port 5055. `frontend/src/lib/trip-navigation.test.ts:111,120` uses HTTP localhost to parse relative navigation URLs. | PASS. Unit-test fixtures only. |
| Root `.env.example` lists loopback defaults for the frontend API/socket and backend CORS/database/Redis. Backend `config/index.ts` has local CORS and Redis fallbacks. | PASS as development defaults. Supply the dedicated values on the respective hosts and keep the template and local env files out of the hosted deployment. |
| `compose.staging.yaml` defaults to an HTTP loopback gateway. `infra/staging/nginx.conf` identifies a local-only server and WebSocket origin, while the Docker frontend binds to all interfaces inside its container. | PASS for isolated Docker staging. BLOCKED as a remote Vercel backend. A separately approved HTTPS ingress is needed. Keep the existing stack configuration intact. |

## 3. Split-host compatibility and security

| Finding | Status | Impact and follow-up |
| --- | --- | --- |
| Reachable HTTPS API | BLOCKED | The browser makes credentialed requests directly through `api-client.ts`. A remote tester cannot reach the Docker loopback gateway or internal service DNS. An HTTPS page must use HTTPS REST and WSS for live traffic. Public origin metadata is visible. Keep private network paths and signed access URLs out of frontend variables. |
| Credentialed CORS | PASS in source | `backend/src/app.ts` uses a single `CORS_ORIGIN`, credentials, standard HTTP methods and explicit headers including Authorization and Content-Type. Auth write routes also reject a different supplied Origin before mutation. Set the exact stable frontend origin at the staging backend and verify the browser preflight. Arbitrary generated preview URLs will not match one fixed origin. |
| Unrelated-domain auth | FAIL | Express issues a host-only `safarai_refresh` cookie with `HttpOnly`, `Secure` in production, `SameSite=Strict`, and path `/api/v1/auth`. An unrelated frontend domain cannot use it for cross-site refresh, even with correct CORS and `credentials: include`. A login response can provide an in-memory access token, masking the failure until reload or expiry. Prefer sibling HTTPS hostnames under one registrable domain. A same-origin REST proxy is an alternative if cookie path, Origin handling, non-caching and forwarding behavior are verified. Keep the existing cookie policy. [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie#samesitesamesite-value) |
| Token storage and refresh | PASS in source | Access JWT is held in memory, sent as Bearer, and shared with the socket handshake. Refresh is single-flight per page, rotates the HttpOnly cookie, and retries an eligible 401 once. Logout clears local state, aborts pending refresh and calls the API. Auth responses carry `Cache-Control: no-store`. Hosted reload, refresh, cross-tab behavior, logout and account switching remain NOT TESTED. |
| Persistent Socket.IO | PASS as a split design | The client points to the backend origin and configures WebSocket and polling. The server attaches to the persistent Express HTTP server. The bearer token is in Socket.IO handshake auth, and private trip rooms verify ownership and session state. Keep this server separate. Vercel documents WebSocket support in public beta for Functions, which does not validate SafarAI's current persistent server or room model on that platform. [Vercel WebSocket support](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections) |
| Origin restriction on direct WebSocket upgrades | FAIL if Express is exposed directly | Socket.IO's CORS settings cover HTTP polling. `backend/src/realtime/socket.ts` has no `allowRequest` origin check. Docker Nginx explicitly checks upgrade origins, but only for its local gateway. The approved hosted ingress must enforce the exact frontend origin at upgrade, or the backend needs an equivalent check. Keep room authorization and test both allowed and rejected handshakes. [Socket.IO CORS guidance](https://socket.io/docs/v4/handling-cors/) |
| Backend and demo secrets | PASS for audited source and build | No backend secret is referenced through a frontend `NEXT_PUBLIC_` variable. A redacted scan covered 197 tracked frontend text files, 47 browser JS files and 272 server JS files from the isolated build. Checked private-key/provider-token patterns, configured credential strings, credentialed database URLs and the development fixture password. No matches were found in compiled JS. Do the same scan against the exact configured hosted artifact before sharing. |
| Browser Ola key | BLOCKED | The local browser key differs from the local backend key. The browser key's scope, domain restrictions and quota were not verified. Repository records a previous credential exposure and a revocation/rotation gate. Keep provider-side evidence before granting live Ola access. A client key, if approved, needs the smallest browser-only scope and restrictions supported by the provider. [Repository credential gate](../../CLAUDE.md) |
| Site privacy and security headers | NOT TESTED | Frontend Next config adds no custom security headers. Express Helmet applies to the API. Inspect actual frontend HTTPS, referrer policy, CSP and preview access on Vercel. A CSP must account for the inline theme/rail scripts and configured API, socket, tile, image and search destinations. Use synthetic accounts and locations and avoid sharing guest links or location-bearing requests in logs or screenshots. |
| Images | PASS in source | Landing imagery and fonts are bundled. `next/image` allows HTTPS Unsplash `/photo-*` for corridor photos. Leaflet fetches HTTPS map tiles directly from external hosts, outside Next image optimization. Verify the deployed image optimizer and tile attribution, quotas and failure states. |
| File uploads | PASS for current scope | No file input, upload route, multipart transport or object-store integration was identified in the active app. Inline forms use JSON or read text fields locally. Express JSON and form parsers are limited to 1 MB. Direct browser-to-API traffic does not pass through a Vercel Function body limit. A later upload feature needs durable object storage with signed direct uploads and server-side validation. Vercel documents a 4.5 MB default Function request limit. [Vercel Function limitations](https://vercel.com/docs/functions/limitations) |

## 4. Feature dependencies

PostgreSQL and Redis are operational dependencies of the staging API. The table distinguishes feature-level dependencies. PostGIS is specifically relevant to geospatial queries. **BLOCKED** rows may have passing local evidence and still require a hosted check.

| Feature | Dependencies | Hosted status and synthetic test scope |
| --- | --- | --- |
| Landing, privacy, terms, theme and navigation | Frontend only for rendering. Browser storage for preferences. | PASS for build. FAIL as a fully disconnected preview until global auth/socket traffic and backend actions are disabled or addressed. |
| Login, register, profile, privacy and account management | HTTPS API, PostgreSQL users/session data, Redis rate limits and revocation/refresh controls. | BLOCKED pending a same-site browser session. Use disposable accounts only. |
| Vehicles, dashboard, battery/fleet, trip history, summaries, journals and expenses | API and PostgreSQL records. Redis participates in authenticated access and applicable rate limits. | BLOCKED for hosted acceptance. Battery data must remain absent when no data was recorded. |
| Planner form, input validation and place suggestions | Input editing, static place choices and draft storage can run locally. Remote autocomplete depends on browser Ola or Photon. | PASS for local form logic. BLOCKED for live provider evidence. Local matches remain local matches. |
| Guest trip intent, route planning, saving and itinerary | API and Redis for guest intent, itinerary cache and rate limiting. PostgreSQL/PostGIS for saved trips and station/corridor lookups. Ola routes, configured elevation/weather services and optional Gemini narrative. | BLOCKED. Leave route, weather, charging or provider actions out of a provider-free demo or show unavailable states. No synthetic geometry presented as a real route. |
| Station discovery, details, admin and local holds | API, PostgreSQL/PostGIS, role checks and authenticated Redis controls. Socket.IO supplies occupancy updates. Charging-directory ingestion is separate and provider-dependent. | BLOCKED for hosted testing. Use an isolated fixture directory. Disable public station writes and real operator reservations. An internal hold stays an internal hold. |
| Live Trip lifecycle and location sharing | API, PostgreSQL, Redis and browser geolocation permission on HTTPS. Socket.IO for realtime room updates and reconnect; REST is authoritative. Basemap requires an external tile provider. | BLOCKED. Test two fixture accounts and private room isolation. Disable real location sharing and disclose any synthetic coordinates. |
| CoPilot, safety/corridor and SOS | API for CoPilot/context and safety data. Gemini is optional for enhanced answers. SOS uses API helplines and persists authenticated incidents in PostgreSQL. Some map and corridor features use external imagery/data. | BLOCKED for live provider and external effects. Demo SOS records only in isolated fixtures, with no emergency calls or dispatch. Show actual capability and provenance. |
| Live providers and real-world effects | Approved scope, credentials, licensing, quotas and evidence for each service. | BLOCKED. Keep real dispatch, operator booking, unapproved provider requests, production data, and public demo accounts disabled. The existing dev demo is disabled in production builds. |

## 5. Deployment plan for approval

1. **Choose the test scope.** A visual-only review needs a restricted route set and a way to stop global API/socket activity before it can be shared as a clean backendless preview. For a functional preview, choose a dedicated web and API HTTPS origin on the same registrable domain. Confirm the test hostnames, ingress ownership, audience and access controls before changing anything.
2. **Prepare a separate, approved staging ingress.** Keep the current Docker definitions, data and secrets intact. The hosted browser needs a reachable TLS endpoint for REST and Socket.IO. Allow the exact frontend origin for CORS and upgrades. Confirm API readiness with isolated PostgreSQL/PostGIS and Redis and use synthetic accounts. Use HTTPS-only URLs without credentials. If only an unrelated API domain is available, stop before enabling auth until an approved same-origin proxy is proven.
3. **Set the frontend platform configuration after approval.** Pick the reviewed SHA. The staging branch is local, so a Git-based import would require a separate approved push and integration, or an approved clean CLI deployment from a snapshot of the repository root. Use the build settings above and configure only the approved names. Keep Docker standalone disabled in the Vercel build. Confirm test access protection, including the chosen custom hostname, before sharing. [Vercel deployment protection](https://vercel.com/docs/deployment-protection)
4. **Inspect the first Preview build.** Verify Node/pnpm versions, the frozen lockfile, both build steps and a clean browser artifact scan. Load the landing, legal and dynamic URLs. Check both desktop and mobile, image requests and absence of loopback or mixed-content calls.
5. **Verify the real browser boundary.** Check exact CORS preflights, register/login, reload, expiry and refresh, logout and cross-tab behavior. Check WSS upgrade origin rejection, polling, owner/outsider permissions and reconnect-to-REST reconciliation. Test with an actual HTTPS hostname and document the approved outcomes. Run provider tests only with separate approval and budget. Keep transferred HTTPS and live-provider acceptance BLOCKED until those checks are evidenced. [Staging acceptance report](STAGING-ACCEPTANCE-REPORT.md)
6. **Keep the preview temporary.** Record the SHA, deployment ID, front/API origins and the approved environment names. Give only designated testers access and keep the live-provider and production gates separate.

**Required change decisions.** FAIL for the unrelated-domain cookie topology and direct unguarded WebSocket ingress. Both can be addressed at deployment configuration/ingress for a same-site preview. FAIL for the current backendless public experience. If that scope is selected, prepare an approved frontend change to gate backend-dependent routes and global providers and show their unavailable state. No application changes are required to prove the normal build.

## 6. Rollback

1. Before publishing, record the last verified preview deployment ID and SHA, stable hostname binding and corresponding staging API origin. Use a protected deployment for each revision.
2. If a preview breaks, stop distributing its URL and remove its test hostname binding or restrict access. Reassign the test hostname to the prior verified preview if supported, or share that earlier protected URL. For a first preview, remove access and leave the local stack available.
3. Recheck the frontend hostname, exact API CORS/socket origin and auth lifecycle. Public config is built into assets, so verify the previous deployment still points at the correct API. An older Vercel frontend cannot roll back the API schema or data. Confirm backend compatibility before rebinding.
4. Vercel Instant Rollback applies to eligible deployments previously aliased to a production domain. Ordinary previews should use the previous verified deployment or a rebuild of its SHA with the approved configuration. [Vercel Instant Rollback](https://vercel.com/docs/deployments/instant-rollback)

## 7. Estimated free-tier limits

**PASS for published plan figures. NOT TESTED for actual project usage.** At the audit date, Vercel Hobby listed 100 GB Fast Data Transfer, 1 million CDN requests and 1 million Function invocations per usage period, up to 100 deployments per day, and up to 45 minutes per build. Image optimization listed 5,000 transformations, 300,000 cache reads and 100,000 cache writes. Dynamic pages and the image optimizer contribute to usage, and external tile/provider and backend traffic have separate quotas. This looks sufficient for a light personal test, subject to actual traffic and Hobby's personal, non-commercial eligibility. Confirm that eligibility for the intended audience and test. Database, Redis, backend hosting, provider quotas, and custom domain ownership are separate from the Vercel frontend plan. [Hobby plan](https://vercel.com/docs/plans/hobby) · [Platform limits](https://vercel.com/docs/limits) · [Image optimization limits](https://vercel.com/docs/image-optimization/limits-and-pricing) · [Fair use](https://vercel.com/docs/limits/fair-use-guidelines)

**Audit boundary.** This audit did not run a Vercel build or live browser session, call a live provider, start Docker, run migrations, install packages, change environment values or deploy. The production build was local and isolated. Deployment and any application or infrastructure changes require separate approval.
