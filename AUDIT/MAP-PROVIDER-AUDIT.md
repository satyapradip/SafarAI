# SafarAI — Map Provider Audit (Phase 0)

Date: 2026-10-31 · Branch `feat/ui-foundation` · HEAD `9de2dc9` (+ uncommitted app-shell work)
Scope: every map, tile, geocoding, routing and location dependency. Read-only audit; nothing changed.

Requirement under review: **Ola Maps is the only approved map provider; no unintended OSM rendering or fallback.**

## 1. Verdict

The requirement is **not met today**, and it **cannot be met without a decision and a new dependency**:

| Capability | Current provider | Ola-only? |
|---|---|---|
| Map rendering + tiles | Leaflet + **OpenStreetMap raster tiles** | **No** |
| Place search / autocomplete | Ola Places, called **from the browser**, then **Photon (komoot, OSM data)** fallback, plus a hand-coded city list | **No** |
| Geocoding (address → point) | Ola Geocode from the browser, then Photon | **No** |
| Reverse geocoding | Not implemented anywhere | n/a |
| Directions / route geometry | Backend: Ola Routing (primary) → **OSRM public demo server** (secondary, configured in `backend/.env`) | **No** |
| Distance / ETA | From the routing provider response (deterministic, backend) | follows routing |
| Traffic | Not implemented | n/a |
| Elevation | Backend: Open-Elevation public API | not a map provider; out of the Ola rule |
| Charging-station markers | Leaflet markers on OSM tiles; data from SafarAI DB (PostGIS) | rendering not Ola |
| User location | Browser Geolocation API, opt-in | provider-independent |
| Live trip / route progress | Leaflet on OSM tiles; route from stored provider route; no map matching | rendering not Ola |

## 2. Inventory (source of truth: the code)

### 2.1 Rendering
| File | What it does |
|---|---|
| `frontend/src/components/map/StationLocatorMap.tsx:137-140` | `TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"` |
| `frontend/src/components/map/LeafletRouteMap.tsx:328-332` | Same OSM tile URL ("OpenStreetMap Basemap — 100% Reliable"). Used by planner, trip results, live trip |
| `frontend/src/components/map/DynamicStationMap.tsx`, `DynamicRouteMap.tsx` | `next/dynamic` `ssr:false` wrappers |
| `frontend/src/app/layout.tsx:3`, `StationLocatorMap.tsx:6` | `leaflet/dist/leaflet.css` imported globally (and again in the component) |
| `frontend/src/components/map/MapSkeleton.tsx:68` | Visible text "LEAFLET v1.9 • POSTGIS" |
| `frontend/src/lib/olamaps.ts:4-5` | Comment: "Ola documents no z/x/y raster tile endpoint (only vector styles for MapLibre…), so the Leaflet maps use OpenStreetMap raster tiles." |
| `frontend/src/lib/olamaps.ts:23-35` | `OLA_MAPS_ATTRIBUTION`, `FALLBACK_MAP_ATTRIBUTION`, `getFallbackTileUrl()` (CartoDB) — **dead code**, no importers |
| `frontend/package.json` | `leaflet ^1.9.4`, `react-leaflet ^4.2.1`; no `maplibre-gl`, no `olamaps-web-sdk` |

### 2.2 Place search / geocoding (`frontend/src/lib/geocoding.ts`, `frontend/src/lib/olamaps.ts`)
1. Local `COMPREHENSIVE_INDIAN_HUBS` dictionary (hand-entered coordinates, unsourced) — returned first; ≥3 local matches short-circuit any provider call (`geocoding.ts:151-161`).
2. Ola `GET https://api.olamaps.io/places/v1/autocomplete?input=…&api_key=…` from the **browser** (`olamaps.ts:125`).
3. Ola `GET https://api.olamaps.io/places/v1/geocode?address=…&api_key=…` from the **browser** (`olamaps.ts:140`).
4. Photon `https://photon.komoot.io/api/` from the **browser** (`geocoding.ts:187`) — OSM-based geocoder.

Violations: `DOCS/PAGES.md` §11 rule 4 ("No browser calls to private providers. Place search, geocoding and routing go through the SafarAI backend"), `CLAUDE.md` non-negotiable 3 (adapter, timeout, Zod validation, provenance — none on this path: no timeout, response read with hand-written type guards, no provenance on returned places), and the new Ola-only rule (Photon).

There is **no backend place-search or geocoding endpoint** (`backend/src/routes/*`: only `/places/corridor`, which serves curated records).

### 2.3 Routing (backend)
| File | Notes |
|---|---|
| `backend/src/services/routing.service.ts:241-244` | Provider order: `OlaMapsRouteProvider`, then `OsrmRouteProvider` |
| `backend/src/providers/routing/ola-maps.provider.ts` | Ola Routing v1 adapter: timeout, retry, Zod, provenance, Redis cache (DEC-048) |
| `backend/src/providers/routing/osrm.provider.ts:74-77` | Disabled only when `OSRM_API_URL` is empty |
| `backend/.env` | `OSRM_API_URL` **is set** to host `router.project-osrm.org` (the public OSRM demo server: OSM data, no SLA, usage policy forbids heavy/production use) |
| `backend/src/config/index.ts:60` | `OLA_MAPS_BASE_URL` default `https://api.olamaps.io/routing/v1` |

So when Ola Routing fails, routes silently come from OSRM/OSM. This is a provider fallback the Ola-only rule forbids. Provenance does record `provider: 'osrm'`, so it is not hidden from the data model, but the UI does not name the source.

### 2.4 Credentials (names only; no values recorded)
| Variable | Where | State |
|---|---|---|
| `OLA_MAPS_API_KEY` | `backend/.env` | set |
| `NEXT_PUBLIC_OLA_MAPS_API_KEY` | `frontend/.env` | set — ships to every browser |
| `OSRM_API_URL` | `backend/.env` | set (public demo host) |
| `OPEN_ELEVATION_API_URL` | `backend/.env` | set |
| `OPEN_CHARGE_MAP_API_KEY` | `backend/.env` | empty |
| `OPENWEATHER_API_KEY` | `backend/.env` | **absent** → weather is UNKNOWN everywhere |

Known blocker (CLAUDE.md): an Ola key was committed in `128372b`; treat as exposed, rotate at Krutrim Cloud. Not re-verified here whether rotation happened.

## 3. What Ola Maps documentation confirms

Sources checked 2026-10-31:
- `maps.olakrutrim.com/docs` and `/apidocs` are client-rendered; a fetch returns only navigation. Products listed: Routing, Roads, Places, Geocoding, Maps, Map SDKs, Web SDK, Navigation SDKs, Street View. Auth mentions "API key and OAuth 2.0 client key and secret".
- npm `olamaps-web-sdk` 1.4.0 (modified 2026-01-20), maintainer `olamapsteam <admin@olamaps.io>`, repo `github.com/ola-maps/olamaps-web-sdk`. README: `new OlaMaps({ apiKey })`, `olaMaps.init({ style: <tiles style JSON link>, container, center, zoom })`. The README does **not** state the style URL, whether it is MapLibre-based, or which overlays (markers, GeoJSON lines) it supports.
- Context7 has no Ola Maps library.

**Confirmed:** an official web SDK exists and renders from a vector "tiles style JSON". **Not confirmed from documentation available to this audit:** the exact style URL, the overlay API (markers, polylines), raster tiles, reverse geocoding endpoint, traffic. The repo's own note (`olamaps.ts:4`) and commit `37dab12` ("remove undocumented Ola raster tile helper") agree that Ola offers no documented raster z/x/y tiles, so **Leaflet cannot render Ola maps**; Ola rendering needs the Ola Web SDK or MapLibre GL with Ola's style.

## 4. Capability matrix for an Ola-only design

| # | Capability | Ola product (per docs nav) | Status for SafarAI | Needed |
|---|---|---|---|---|
| 1 | Map rendering | Web SDK / Map SDKs | Not integrated | New dependency (`olamaps-web-sdk` or `maplibre-gl`), confirmed style URL, browser key restricted by domain |
| 2 | Tiles / vector style | Maps (vector) | Not integrated | Same |
| 3 | Geocoding | Geocoding | Integrated **in browser** | Move behind backend adapter (Zod, timeout, provenance) |
| 4 | Reverse geocoding | Geocoding (listed; endpoint not verified) | None | Verify endpoint before building |
| 5 | Place search | Places | Integrated **in browser** + Photon + local list | Backend adapter; remove Photon; decide on local list |
| 6 | Directions | Routing | Backend adapter (good) + OSRM fallback | Unset `OSRM_API_URL` (config only) or remove provider |
| 7 | Route geometry | Routing | Backend (good) | Keep |
| 8 | Distance / time | Routing | Backend (good) | Keep |
| 9 | Traffic | not listed as a separate product | None | Unknown — do not show |
| 10 | Station markers | Web SDK overlays (unverified) | Leaflet | Re-implement on new renderer |
| 11 | User location | Browser API | Opt-in, works | Keep |
| 12 | Live trip display | Web SDK (unverified) | Leaflet | Re-implement on new renderer |

## 5. Product impact if Ola rendering is required before launch
- Every map surface (stations, planner, trip results, live trip) must move off Leaflet. Station clustering, popups, route polylines, pin-placement on click and fit-bounds logic in `LeafletRouteMap.tsx`/`StationLocatorMap.tsx` must be rebuilt on the new renderer.
- Until then, the honest options are: (a) keep OSM tiles and disclose them (violates the new rule), or (b) show a "map unavailable" state with the list view still working (stations already works without the map).

## 6. Blocker — needs your decision (STOP point per brief §7)
1. **Approve a new dependency** for Ola rendering: `olamaps-web-sdk` (official, opaque about internals) or `maplibre-gl` + Ola style URL (well-known API, needs the style URL confirmed in your Krutrim console).
2. **Provide/confirm** from the Krutrim Cloud console: the vector style URL for your account, whether the browser key is domain-restricted, and that the committed key was rotated.
3. **Approve removing the OSRM fallback** (set `OSRM_API_URL` empty in `backend/.env` — your file, I will not edit it — or delete the provider). Effect: when Ola Routing fails, planning returns `503 ROUTE_UNAVAILABLE` (already supported).
4. **Approve removing Photon** and moving place search behind a new backend endpoint (`GET /api/v1/places/search`, Ola adapter). This is a new API contract.
5. **Decide the fate of `COMPREHENSIVE_INDIAN_HUBS`** (unsourced hand-entered coordinates used as search results and planner presets).
