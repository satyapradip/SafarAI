# Charger discovery and route checks

SafarAI lists possible public chargers separately from its energy plan. A location on a map does not prove that the charger is working, reachable with the current battery, open to the driver, or bookable. Local operators may be missing. Always check access and a backup with the operator before a long trip.

## Server setup

Deploy the API before the web client. Existing database tables through migration 0007 suffice. Use the backend environment for every provider credential. Keep the Vercel rewrite from `/api/v1/:path*` to the API with the same path. The web client needs `NEXT_PUBLIC_API_URL=/api/v1` for this setup. Remove the former public Ola key and revoke any credential previously exposed. Never place provider keys in a browser, test fixture or log.

| Setting on the backend | Behavior |
|---|---|
| `OLA_MAPS_API_KEY` | Routing and place input lookup. Photon is the secondary geocoder. |
| `OPEN_CHARGE_MAP_API_KEY` | Nearby and route searches through the existing license checks. [OCM API and attribution](https://openchargemap.org/develop) |
| `OLA_DISCOVERY_ENABLED=true` | Optional [place searches](https://maps.olakrutrim.com/docs/places-apis/place-types), place details and driving matrices. Check account access and request costs first. |
| `ELEVATION_FALLBACK_URL` | Optional approved [OpenTopoData](https://www.opentopodata.org/api/) HTTPS dataset endpoint supporting POST with up to 100 points. Verify the dataset, coverage, attribution and quota before deployment. A partial or misaligned response leaves terrain unknown. |
| `INDIA_DIRECTORY_ENABLED=true` | Optional historical BEE mirror. See permissions and limits below. |
| `OSM_OVERPASS_URL` | Optional licensed or self-hosted Overpass HTTPS interpreter. Shows [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) attribution. |
| `OCPI_LOCATIONS_URL` and `OCPI_TOKEN` | Optional partner-provided, bounded OCPI Locations snapshot. Set both together. Supply the authorization value without the Token prefix. Only published Indian locations are considered. One snapshot of at most 500 locations per request, no pagination. Partner onboarding is separate. |
| `CHARGING_SYNC_ENABLED=true` | Optional database writes on startup and every 15 minutes while the API is running. Requires the OCM key, PostGIS and shared Redis. Use a separate scheduled worker for hosts that sleep. |

The three switches default to false. Omitting optional endpoints disables those feeds. In a dedicated worker run `pnpm --filter @safarai/backend sync:charging-directory` after building the backend. The CLI and in-process worker share a Redis lease. Each bounded scan reads up to four pages of 25 rows. A completed sample never proves full coverage. A failed scan retains its prior cursor. Disable scheduling to stop future scans. No destructive cleanup is necessary.

## Checking a release

Deploy the API before the UI. Send an empty JSON object to `POST /api/v1/stations/discover` on staging. Expect HTTP 400 with `VALIDATION_ERROR` before any provider lookup. A 404 means the route is missing or the proxy points to a different build. Check the backend commit and the Vercel rewrite. Readiness checks cover the database and Redis only.

## What the driver sees

- With a plug filter, the server returns reported matches in `items` and up to ten current listings with missing plug information in `unverifiedPlugs`. It samples up to 25 additional directory entries separately. Unverified listings never enter the stop plan, road distance lookup or coverage calculation. A missing source can make results incomplete.
- A missing elevation profile leaves the formal charging requirement unknown. The server still reports `belowReserveEstimate` using unrounded battery estimates. A reserve breach or projected depletion prompts a charging warning. The optional backup elevation service must supply aligned measurements for the entire trip.

- The wizard asks the backend for a rough preview and labels it as an estimate. Road distance and drive time come from the route provider. The EV plan adds vehicle consumption, battery, payload, climate settings, terrain when available and the reserve policy. Itinerary cost uses the driver's rates.
- With a route, the API reuses the routing service. It queries the saved PostGIS corridor and sends a buffered, simplified [route line to OCM](https://github.com/openchargemap/ocm-docs/blob/master/Model/schema/ocm-openapi-spec.yaml). Large lines beyond four chunks fall back to at most five nearby searches. All hits are checked against the original line. Local OCM searches use a rounded centre and recheck the exact radius. The server may send location searches or route geometry to enabled providers. No account profile is sent.
- Directory, OCM, OpenStreetMap, Ola and partner listings have independent failure handling. Overpass uses the buffered simplified line with up to four overlapping chunks, falling back to samples for longer lines. Ola uses sample points. The server filters by reported plug, merges close same-name matches and returns up to 50 results. A gap is measured on the map line between displayed unambiguous listings, including the start and destination. It can change with radius, source outages or filters. It is not a measured driving range.
- The backend checks road distance for up to ten nearby candidates or four candidates spread along a trip. Route access requires both outbound and return legs to the projected point. Round-trip access excludes charging time and does not prove a legal turn or a reachable entrance. Other results retain straight-line distances. Availability is unknown unless a qualifying operator observation was at most two minutes old when checked. Read the observation time and refresh before relying on a site.
- Signed-in suggestions enter the existing review queue. Review public access, location, duplicate identity, operator permission and plugs before any separate directory publication. No automatic promotion or hold is performed.

## Render and Vercel integration checks

1. Leave the production service on `main`. Create a separate Render web service from the reviewed candidate revision. Set the root to the repository root. [Render PR previews copy the base service's settings](https://render.com/docs/service-previews), so avoid cloning a service that holds production credentials.
2. Use a separate staging PostGIS database with migrations 0001–0007, separate Redis and unique staging JWT secrets. Verify the database host and branch in Neon. A pooled hostname alone does not identify the branch. If the database is empty, run the reviewed migrations against that isolated database with its direct migration URL and migration role. Keep the migration password out of the running API. See the [staging runbook](STAGING-RUNBOOK.md) for isolation and privileges.
3. Configure the API with `NODE_ENV=production`, staging `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `COPILOT_PROVIDER=local`, and `CORS_ORIGIN` set to the staging web origin. Use the staging provider keys. Set `OLA_DISCOVERY_ENABLED=true` after confirming Ola plan access. Initially leave `CHARGING_SYNC_ENABLED=false` and `INDIA_DIRECTORY_ENABLED=false`. Omit unused URL and token fields.
4. Use the build command below, start with `node backend/dist/index.js`, and set the health check to `/api/v1/health/ready`. Allow Render to supply the port. Check the log entry `Configured discovery sources` for configuration flags. A true flag indicates configuration only.

```sh
corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm --filter @safarai/types build && pnpm --filter @safarai/backend db:generate && pnpm --filter @safarai/backend build
```

5. Use a separate Vercel staging project at the same revision as the staged API. Use the same frontend build settings and a stable staging domain. Set `NEXT_PUBLIC_API_URL=/api/v1` and `NEXT_PUBLIC_WS_URL` to the staging API HTTPS origin. Route `/api/v1/:path*` to the staging API origin plus `/api/v1/:path*`. Verify the destination before testing. Keep the production project's routing unchanged. Never copy backend credentials to Vercel.
6. From the candidate checkout with Node 24 and dependencies installed, run the following commands, replacing the sample origin with the staging API. These checks make public location lookups that can consume provider quota. They require no tokens, create no accounts or bookings and do not test the sync worker.

```sh
pnpm --filter @safarai/types build
node backend/test-support/check-charging-staging.mjs https://YOUR-STAGING-API.onrender.com
```

7. Review the counts and longest gap. A passing check means the required services responded. Verify actual plugs, access and backup stops with operators. Repeat against the staging web origin if it permits anonymous traffic. For a protected frontend use a signed-in browser and check the Network tab for requests to the staging API through the rewrite. Compare with the direct API and check staging logs.
8. For production, remove `NEXT_PUBLIC_OLA_MAPS_API_KEY` from every web environment. The frontend uses backend lookup. Replace exposed credentials at the provider, update every consumer and verify the previous credentials are revoked. Use [Render's environment settings](https://render.com/docs/configure-environment-variables) to save values. Saving alone applies them on the next deploy. Roll back an optional feed by turning off its flag or removing its URL and token together, then redeploying.

## Optional India snapshot

The [independent mirror](https://ev-charging-stations-api.vercel.app/status) republishes the Bureau of Energy Efficiency, Ministry of Power, Government of India data through 26 October 2025. The mirror reports no published data licence. Confirm permission, terms and privacy requirements before enabling this for users. The [API](https://ev-charging-stations-api.vercel.app/docs) receives centres rounded to 0.05 degrees, a radius and optionally a connector. Each search uses at most eight sample areas of up to 100 car listings. Queries coalesce and cache for 15 minutes. Each process budgets 45 new lookups per 15 minutes, with at most one retry each. Multiple instances behind one outbound IP need coordinated quotas.

Historical results fill spare display slots. The server discards flagged or conflicting coordinates within a page and rechecks distance against the original geometry. Some positions can still be approximate. These results never contribute to gap estimates, road lookups, charging plans, holds or the saved station directory. Source changes, quota exhaustion and timeouts leave other providers usable.

## Verification

Run `pnpm typecheck`, `pnpm test`, `pnpm lint` and `pnpm build` on Node 24. The browser checks in `frontend/tests/charging-discovery.browser.js` and `frontend/tests/release-planner.browser.js` use the local web build on port 3196 with the same-origin API path. The planner check also uses `backend/test-support/planner-browser-api.ts` on port 3197. Use disposable PostGIS for integration tests. Never use a production URL for a test run.

After deploying to staging, POST the following body to `/api/v1/stations/discover`. Omit destination to check local results. Inspect sources, failedSources, largestGapKm, reported connectors and missing road distances. Check Lucknow, Howrah, Bengaluru, Delhi and Mumbai with and without plug filters. Verify sample locations against the operator's own directory.

```json
{"kind":"chargers","origin":{"latitude":26.85,"longitude":80.9995},"destination":{"latitude":22.5892,"longitude":88.3433},"radiusKm":25,"connectors":[]}
```

Read-only checks for the configured database follow. Readiness alone says nothing about station coverage.

```sql
SELECT source_type, status, count(*) AS listings,
       count(location) AS mapped, count(*) FILTER (WHERE expires_at <= now()) AS expired
FROM charging_stations GROUP BY source_type, status;

SELECT started_at, outcome, records_observed, records_created, records_updated,
       records_quarantined, failure_category
FROM provider_sync_scans ORDER BY started_at DESC LIMIT 10;

SELECT provider, reason, count(*) FROM station_quarantine_records
WHERE resolution_state = 'PENDING_REVIEW' GROUP BY provider, reason;
```
