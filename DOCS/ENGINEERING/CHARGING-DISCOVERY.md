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
| `OSM_OVERPASS_URL` | Optional licensed or self-hosted Overpass HTTPS interpreter. Shows [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) attribution. |
| `OCPI_LOCATIONS_URL` and `OCPI_TOKEN` | Optional partner-provided, bounded OCPI Locations snapshot. Set both together. Supply the authorization value without the Token prefix. Only published Indian locations are considered. One snapshot of at most 500 locations per request, no pagination. Partner onboarding is separate. |
| `CHARGING_SYNC_ENABLED=true` | Optional database writes on startup and every 15 minutes while the API is running. Requires the OCM key, PostGIS and shared Redis. Use a separate scheduled worker for hosts that sleep. |

The two switches default to false. Omitting optional endpoints disables those feeds. In a dedicated worker run `pnpm --filter @safarai/backend sync:charging-directory` after building the backend. The CLI and in-process worker share a Redis lease. Each bounded scan reads up to four pages of 25 rows. A completed sample never proves full coverage. A failed scan retains its prior cursor. Disable scheduling to stop future scans. No destructive cleanup is necessary.

## What the driver sees

- The wizard asks the backend for a rough preview and labels it as an estimate. Road distance and drive time come from the route provider. The EV plan adds vehicle consumption, battery, payload, climate settings, terrain when available and the reserve policy. Itinerary cost uses the driver's rates.
- With a route, the API reuses the routing service. It queries the saved PostGIS corridor and sends a buffered, simplified [route line to OCM](https://github.com/openchargemap/ocm-docs/blob/master/Model/schema/ocm-openapi-spec.yaml). Large lines beyond four chunks fall back to at most five nearby searches. All hits are checked against the original line. Local OCM searches use a rounded centre and recheck the exact radius. The server may send location searches or route geometry to enabled providers. No account profile is sent.
- Directory, OCM, OpenStreetMap, Ola and partner listings have independent failure handling. Overpass and Ola use sample points on trips. The server filters by reported plug, merges close same-name matches and returns up to 50 results. A gap is measured on the map line between displayed unambiguous listings, including the start and destination. It can change with radius, source outages or filters. It is not a measured driving range.
- The backend checks road distance for up to ten nearby candidates or four candidates spread along a trip. Route access requires both outbound and return legs to the projected point. Round-trip access excludes charging time and does not prove a legal turn or a reachable entrance. Other results retain straight-line distances. Availability is unknown unless a qualifying operator observation was at most two minutes old when checked. Read the observation time and refresh before relying on a site.
- Signed-in suggestions enter the existing review queue. Review public access, location, duplicate identity, operator permission and plugs before any separate directory publication. No automatic promotion or hold is performed.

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
