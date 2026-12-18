# SafarAI — Data Sources and Provenance

## Active source matrix · `87aaab8`

Start with the [configuration schema](../backend/src/config/index.ts), [routing service](../backend/src/services/routing.service.ts) and [discovery service](../backend/src/services/discovery.service.ts). These tables describe what the code can request. Confirm the enabled subset for each deployment through a controlled test. A configured provider can still fail because of authentication, coverage, quota, network or malformed data.

| Fact | Origin and setting | Limit to communicate |
| --- | --- | --- |
| Place input | Backend Ola Maps via `OLA_MAPS_API_KEY`, secondary Photon lookup | The traveler selects the intended result. A name alone is ambiguous. |
| Road geometry, distance and duration | Validated route cache or server-side Ola Maps | No active OSRM fallback. A rough preview uses a separate estimate. |
| Basemap | Leaflet and OpenStreetMap tiles | Tiles render geography independently of routing and charger evidence. |
| Elevation | Open-Elevation and optional approved OpenTopoData dataset via `ELEVATION_FALLBACK_URL` | Incomplete profiles cannot establish terrain-adjusted charging need. |
| Energy, reserve, costs and schedule | [Server calculations](ENGINEERING/03-trip-planning.md) using user inputs, vehicle facts, assumptions and route steps | A cost at a user-supplied rate is an estimate. An unnamed break is a route position. |
| Forecast | OpenWeather via `OPENWEATHER_API_KEY` | A forecast outside its date window is unavailable. |
| Narrative | Optional Mistral, then Gemini. `COPILOT_PROVIDER=local` selects local assistant wording. | Model wording cannot add a verified venue, price, charging guarantee or measured value. |
| Live position | Opt-in browser location, owner-scoped live API | Latest fix only. The service clears it at trip end. |
| Battery and trip history | Authorised vehicle records, observations and recorded metrics | Keep missing observations unknown. Predictions remain separate. |

## Charging and places

| Source | Activation | Interpretation |
| --- | --- | --- |
| PostgreSQL and PostGIS | Directory rows within the spatial query | Stored details and timestamped availability have different freshness. Only a local station can support SafarAI holds. |
| Open Charge Map | `OPEN_CHARGE_MAP_API_KEY` | Bounded direct discovery. The optional importer separately needs `CHARGING_SYNC_ENABLED=true`. |
| Ola Places and road ranking | `OLA_DISCOVERY_ENABLED=true` and Ola key | Optional charger and place searches, details and driving matrices. Routing alone does not enable discovery. |
| OpenStreetMap | Approved `OSM_OVERPASS_URL` | Geographic tags can be incomplete. Credit contributors. |
| OCPI partner | Configure both `OCPI_LOCATIONS_URL` and `OCPI_TOKEN` | Bounded partner Locations snapshot, up to 500 entries. This does not enable partner booking. |
| India directory | `INDIA_DIRECTORY_ENABLED=true` after rights review | Historical independent mirror dated 26 October 2025. Treat the snapshot as a lead only. |
| Community submission | Authenticated `POST /stations/reports` | Quarantined for review. A report cannot establish a verified station. |

The three enable flags above default to false. Keep provider credentials server-side. Follow [charging setup and attribution](ENGINEERING/CHARGING-DISCOVERY.md) for source-specific limits. The [scheduler](../backend/src/jobs/charging-schedule.ts) uses a five-minute shared Redis lease and a 90-second deadline. A compiled backend can run `pnpm --filter @safarai/backend sync:charging-directory` against the intended isolated target. This writes directory data.

### How to read results

1. Look at `sources`, `failedSources` and `limited` before interpreting a count. A search can succeed with partial coverage.
2. Compare `fetchedAt` with `observedAt` and any `snapshotDate`. A fresh fetch can contain an old observation.
3. Keep `unverifiedPlugs` separate from connector matches. Preserve null road distance and duration when the matrix has no answer.
4. A gap is measured along the route between displayed results including endpoints. No source promises exhaustive coverage. Confirm operator access and availability independently.

## Historical provenance audit

The original numbered sections below record October and November observations, fixtures and decisions. Their release blockers, configuration and claims about current availability refer to those checkouts. Use the tables above for current integrations and [test evidence](ENGINEERING/06-testing-evidence.md) for the scope of verification.

## 1. Seeded records consumed by Copilot

Copilot (`backend/src/services/copilot.service.ts`) builds its context in `gatherCorridorContext` from two
in-process services. Both read static TypeScript seed arrays compiled into the backend. No external
provider is called.

| Data | Source file | Consumed by | Provenance / freshness |
|---|---|---|---|
| Highway places: name, category, location, address, `rating`, `reviewCount`, `cleanlinessScore`, dietary tags, amenities, `hasEvCharger`, photo URL, specialty dishes | `backend/src/db/seed-places.ts` (`HIGHWAY_PLACES_SEED`, 18 records) | `places.service.ts` → Copilot `nearbyPlaces` (name, category, detour distance, rating); `GET /places/corridor` | None. No source, no observation time, no review provider. Ratings, review counts and cleanliness scores are unsourced numbers. |
| Safe havens: name, type, address, `phone`, `isOpen24Hours`, `hasCctv`, `hasWomenDesk`, `features` (e.g. "24/7 Highway Police Unit", "Clean Restrooms") | `backend/src/db/seed-safety.ts` (`SAFE_HAVENS_SEED`) | `safety.service.ts` → Copilot `safeHavens`; `GET /safety/corridor` | None. Phone numbers, opening hours and facilities have no recorded source. |
| Scam advisories: title, tactic, how to avoid, `severity`, `verifiedReportsCount`, approximate coordinates | `backend/src/db/seed-safety.ts` (`SCAM_ALERTS_SEED`) | `safety.service.ts` → Copilot `scamAlerts`; `GET /safety/corridor` | None. `verifiedReportsCount` is not backed by any report store; nothing is "active" or current. |
| National helplines (112, 1033; DEC-071) | `backend/src/db/seed-safety.ts` (`NATIONAL_EMERGENCY_HELPLINES`); `backend/src/services/sos.service.ts` (`NATIONAL_HELPLINES`) | `GET /safety/corridor`, `GET /sos/helplines`, SOS incidents | **Corrected 2026-11-02 (DEC-071, owner-approved).** Listed nationwide: **112** "National Emergency Number — Police, fire and ambulance" ([MHA ERSS](https://www.mha.gov.in/en/commoncontent/emergency-response-support-system-erss)) and **1033** "NHAI Highway Helpline — Assistance on NHAI tolled National Highways" ([IHMCL](https://ihmcl.co.in/?p=6088): "assistance to road users on NHAI's tolled stretches"). Removed: **108** (state-operated under NHM; 102 / 104 in some states — [Rajya Sabha, 2023](https://rsdebate.nic.in/bitstream/123456789/745837/1/PQ_262_05122023_U258_p352_p353.pdf)) and **1091** (DoT short code for state police women helplines, not a national line). **181** (MWCD Women Helpline) is **deferred**: the Ministry reports it is not operational in West Bengal ([Rajya Sabha, 2024-12-11](https://rsdebate.nic.in/bitstream/123456789/753794/1/PQ_266_11122024_U1912_p445_p445.pdf): operational in 35 States/UTs, West Bengal not implementing); it returns only when the API can carry state-specific availability. The backend list and the frontend fallback are identical (test-enforced). |

### Claims that were misleading, and the R1-E mitigation

| Claim | Why misleading | R1-E mitigation (implemented) |
|---|---|---|
| "The nearest **clean** restroom is at X" | Cleanliness and restroom existence come from unsourced seed fields | Answer now says the place is in SafarAI's curated records, "may have restrooms", and "is not live or verified information" |
| "No verified restrooms … **Stop at the next toll plaza**" | Invents a toll plaza; "verified" implies the other records are verified | Now "SafarAI has no restroom records for this area." No invented advice |
| "Nearby food stops: …" / "No verified dhabas found" | Presents seed records as current; "verified" is untrue | Labelled "SafarAI's curated records (not live or verified)"; absence stated as "no records" |
| "⚠️ **Active** advisories in this area" | Static seed data presented as a live feed | Now "SafarAI's curated advisory records for this area (not live)" |
| "No active safety advisories in this area" | Turns missing data into a safety assurance | Now "SafarAI has no advisory records for this area. This does not mean the area is safe." |
| Safe-haven `phone` in `GET /copilot/context` | Unsourced phone numbers shown as contact details | Copilot context returns safe-haven names only; phones are not surfaced |
| Helpline descriptions "24/7 …", "fast paramedic dispatch", "towing" (`seed-safety.ts`) | Availability hours and dispatch capabilities are unsourced | Descriptions reduced to the service name only, matching the SOS helplines (R0) |
| Gemini prompt | Already labels places and advisories "SafarAI records, not live data" (R0) | Unchanged |

Tests: `backend/src/domain/copilot/copilot.seeded-data.test.ts`.

### R1-G4 (D1): demo / production boundary

One gate, `corridorSeedSourcesEnabled()` (`backend/src/domain/corridor-sources.ts`), reads `DEMO_MODE`.
The config refuses to start in production with `DEMO_MODE` on, so production is always the first column.

| Consumer | Production (`DEMO_MODE=false`) | Explicit demo mode (`DEMO_MODE=true`) |
|---|---|---|
| `GET /places/corridor` | **503 `PLACES_PROVIDER_UNAVAILABLE`**, no seed record read | Seed places, each `dataOrigin: 'DEMO_SEED'`; rating, review count and cleanliness kept and labelled demo in the UI |
| `GET /safety/corridor` | **503 `SAFETY_SOURCE_UNAVAILABLE`** (message points to 112), no seed record read | Report `dataOrigin: 'DEMO_SEED'`: seed safe havens (identity and position only) and scam advisories, each labelled |
| Itinerary (`ai-planning.service.ts`) | No seed stop, advisory or prompt context; `safetyScore: null` | Seed stops/advisories as before; `corridorDataOrigin: 'DEMO_SEED'` when any is used; `safetyScore: null` |
| Copilot | No seed lookup: answers "SafarAI has no … records" / "does not mean the area is safe" | Seed records, answers say "curated demo records (demo data, not live or verified)" |
| Frontend cards | "No verified … source is configured" (never "safe" or "none found"), 112 and the SOS page | "Demo data · not verified" label; no "Verified" badge |

Removed in **both** modes (breaking change to the deprecated legacy `CorridorSafetyReportDto`):
`overallSafetyScore`, `safetyLevel`, `nightTravelSafe`, `nightTravelAdvisory` ("Verified safe for solo and
nighttime driving…"), `factors` (lighting / patrol / connectivity scores and a 10/16/28-minute "emergency
response"), `corridorName` (guessed from coordinate boxes); safe-haven `phone`, `isOpen24Hours`, `hasCctv`,
`hasWomenDesk`, `features`; scam-alert `verifiedReportsCount`. `TripItineraryResponse.safetyScore` is now
`number | null` and always `null`. The national helplines (112 and NHAI 1033 since DEC-071) stay in the demo report and
are always served by `GET /sos/helplines`; they are national numbers, not seed contacts.

Tests: `backend/src/domain/corridor-sources.test.ts`, the R1-G4 suite in
`backend/src/domain/routing/ai-planning.test.ts`, `backend/src/domain/routing/safety.test.ts`,
`frontend/src/lib/corridor-sources.test.ts`.

### Deferred to a provider / source-of-truth checkpoint

- No verified places or safety source exists; production has none of this data at all until one is
  integrated. Seed ratings, review counts and cleanliness scores remain unverified even in demo mode.
- No freshness exists for any seeded record. None may be invented.
- A places provider and a safety/advisory source must go through adapters with timeout, retry, Zod
  validation and provenance (non-negotiable 3) before any of this data is presented as current.

## 2. Charging stations

- Station rows and availability observations live in PostgreSQL (`station.repository.ts`,
  `station.mapper.ts`). Availability carries provenance (`source`, `observedAt`, `fetchedAt`) and degrades
  to `UNKNOWN` when there is no observation or it has expired.
- No live station provider is called at request time. `OPEN_CHARGE_MAP_API_KEY` exists in config but no
  adapter uses it; ingestion is a separate, not-yet-built step.
- **Station search (`GET /stations`, DEC-067).** A request needs a location (`latitude` + `longitude`
  together) or a name `search` (2–100 characters); otherwise 400. A location search runs in PostGIS
  (`findWithinRadius`, default 25 km, max 500 km) and reports **straight-line** distance, not road
  distance. A name search needs no location. Results are limited (`limit`, default 50, max 100).
- **What a station record does and does not say.**
  - `status` is the record's **listed** status. New records default to `ACTIVE`; it is not live operating
    status and not charging availability.
  - **Verification** is `lastVerifiedAt` only. `createdAt` / `updatedAt` (row changes), `provenance.fetchedAt`
    (stored in SafarAI) and `provenance.observedAt` (source update) are never shown as verification.
    `USER_REPORTED` records are never labelled verified.
  - **Availability** is the freshest station-level observation (`availability`), with its own source and
    `observedAt`; most stations have none, so it is `UNKNOWN`.
  - Connector power, quantity and tariff are nullable; null is shown as "Not reported".
  - Amenities, opening hours and photos are not in the schema.
- **QA fixtures.** The QA database holds two test stations (`USER_REPORTED`, source name `QA-FIXTURE`)
  on the Pune → Nashik route. They exist only in that throwaway database, not in code or seeds. The UI
  labels any test-fixture source name "Test record, not real station data" and never as verified.
- **Local slot holds** (`POST /stations/:id/book`) are SafarAI database rows (`ChargingSession`,
  status `BOOKED`). They are **not charger reservations** (non-negotiable 6). R1-E corrected the booking
  page, which claimed a "Zero-Queue Guaranteed Reservation" "atomically confirmed on the network" with a
  kiosk QR code that "initiates power".
- **R1-G3 (D4) contract.** `ChargingSessionDto` adds `holdKind` and `operatorConfirmed`:
  - `POST /stations/:id/book` answers `holdKind: 'LOCAL_HOLD'`, `operatorConfirmed: false`. That request
    recorded the hold itself, so its origin is known: SafarAI's database only, no operator contacted.
  - Every **stored** record read back (`GET /stations/bookings/my`) is `holdKind: 'UNKNOWN'`,
    `operatorConfirmed: null`. `ChargingSession` has **no origin column**, so a stored row cannot show who
    created it. The repository has only ever had one writer (`bookSlot`, commit `36c9d51`), but deployed
    data may contain rows written elsewhere; until deployed data is audited, provenance stays unknown.
  - `operatorConfirmed` is never `true`: no charging-operator integration exists.
  - `status: 'BOOKED'` is kept for compatibility and documented as "a slot hold recorded in SafarAI"; the
    enum rename is deferred to the provider integration. Cancellation answers "Slot hold cancelled in
    SafarAI. No charging operator was contacted."
  - A hold no longer stores a planning estimate in `energyDeliveredKwh` / `totalCost` (previously
    `maxPowerKw × hours × 0.85` was stored as "delivered"). Delivered energy and cost are returned only for a
    `COMPLETED` session; no SafarAI code produces that status today. Historical rows may still contain such
    estimates in the database; they are not returned for non-completed sessions.
  - Slot-grid counts are SafarAI holds against the last observed bay count, not live availability; unknown
    capacity is shown as "Capacity unknown", never "Full". The booking page has no default vehicle: without
    a saved vehicle it explains that a hold cannot be recorded (adding a vehicle is not yet available).
  - **Limitation:** persistent provenance for future rows needs a schema change (e.g. an origin column),
    which needs a separate approval.

## 3. Values computed without data (release blockers)

These are API-contract decisions, not fixable without changing response types. They are recorded here
and are **release blockers** for the affected features.

| Path | Fabricated value | Contract decision needed |
|---|---|---|
| `GET /battery/fleet/:fleetId` (`battery.service.ts`, `getFleetBatteryMatrix`) | **Resolved in R1-G2 (D2).** Previously: a vehicle with no battery log was reported with `currentSohPercent` 98.0, 50 cycles, 10 fast charges, 28 °C and `OPTIMAL`; an empty fleet averaged 98.0; the fleet page showed a fixed "Fleet Health Score 9.2 / 10", "100% Telemetry Online" and "+12.4% above 70% floor", and requested a hard-coded demo fleet id | Now (`FleetBatteryMatrixDto` in `packages/types/src/battery`): provenance = the vehicle's **latest `BatteryHealthLog`** (`measuredAt` = its `recordedAt`). Without a log, SOH, fast-charge ratio and temperature are `null`, `thermalStressAlert` is `null` and `statusTier` is `UNKNOWN`. The ratio needs `totalChargeCycles > 0` and fast charges ≤ cycles (the counts default to 0 in the schema, so 0 cycles cannot be told from "not reported"). `thermalStressAlert` is `true` on a recorded breach, `false` only when every input is known and within limits. `OPTIMAL` requires a known non-alerting thermal state. `avgFleetSohPercent` covers measured vehicles only (`null` if none); `measuredVehiclesCount` is added; high risk counts only recorded breaches; unknown sorts last. The page loads only the signed-in manager's `fleetId`, shows "Unknown" for null figures and writes blank CSV cells |
| `GET /trips/:id/summary`, `POST /trips/:id/complete` (`carbon-analytics.service.ts`) | **Resolved in R1-G1 (D3).** Previously: `highestElevationReachedMeters` always 640; elevation 640 m / 580 m and regen 18.5 % when not supplied; energy from a fixed per-km rate presented as measured; a "verification certificate" id | Now: regen, elevation and efficiency are the reported values or `null`; highest elevation is `null` (no source); energy carries `energyUsedSource` (`REPORTED` / `ESTIMATED`); carbon and cost carry `method: 'MODELLED_ESTIMATE'`, `energyInputSource`, `actualCostSource`; `summaryReference` replaces `certificateId`. `completeTrip` stores energy, cost and modelled carbon only when their inputs were reported. The Sidebar / Navbar trip links appear only for a real stored trip (no `'demo'` id, no 164 km default, no invented coordinates) |
| Same | (Fixed in R1-E) A summary without data previously used a Mumbai → Pune 164 km / 185 min corridor, named origin/destination, 64 km/h and three named scenic stops | Now: no summary without real distance and duration (404); names come from the stored trip; speed is derived; no stops are invented |
| `POST /stations/:id/book` response | **Resolved additively in R1-G3 (D4).** Previously: `status: 'BOOKED'` alone for a local hold, an estimate stored as delivered energy/cost, and "free"/"Full" slot labels | Now: `holdKind` / `operatorConfirmed` (see §2): `LOCAL_HOLD` / `false` for a new hold, `UNKNOWN` / `null` for stored records. **Still open:** the `BOOKED` enum rename (with provider integration) and an origin column for persistent provenance (schema change, needs approval) |

## 4. EV planning inputs (R1-G5, D5)

A real trip never plans on an assumed vehicle. Every EV plan (`POST /routes/plan`, `POST /itinerary/plan`)
reports the source of each input in `vehicleInputs` (`plannedVehicleInputsSchema`, `packages/types/src/route`).

| Input | Source | Rule |
|---|---|---|
| Starting SOC | `USER_PROVIDED` | Always entered for the trip, even with a saved vehicle. No SOC is tracked: the stored `Vehicle.currentSocPercent` (schema default 80, never updated by any code) is never used. Missing = 400. |
| Rated battery capacity | `USER_PROVIDED` or `SAVED_VEHICLE` | The request's value, else the caller's own saved vehicle's `batteryCapacityKwh` (no schema default). Missing = 400. |
| Usable capacity | `PLANNING_ASSUMPTION` | Rated capacity × `USABLE_CAPACITY_FRACTION` (config, default 0.92), reported with the fraction. A stored `usableCapacityKwh` (unknown origin: seed or battery-log derived) is not used. Not a measurement. |
| Consumption | `USER_PROVIDED` or `PLANNING_ESTIMATE` | The request's value, else `PLANNING_CONSUMPTION_ESTIMATE_KWH_PER_KM` (config, default 0.145 kWh/km), a generic estimate. A stored `baseConsumptionKwhKm` (schema default 0.150, indistinguishable from an entered value) is never used. |
| Measured values | none | SafarAI has no vehicle telemetry: no planning input is measured. |

Missing EV facts answer `400 BAD_REQUEST` with `details: { reason: 'EV_INPUT_REQUIRED', missing: [...] }`.
An itinerary planned from an intent uses only the intent's vehicle facts; the request body never fills a gap.

Removed defaults: trip page 40.5 kWh / 85 %; trip wizard preselected 40.5 kWh / 90 % (it now starts with no
preset and a typed SOC, and no longer persists or restores vehicle facts); route planner hard-coded vehicles
(seed ids `1111…`, `2222…`, `3333…`), `?? 50` kWh, `|| 0.15` kWh/km and 75 % SOC. Guests plan only with typed
capacity and SOC and send no vehicle id. The `DEMO_MODE`-only demo trip path (`trip.controller.ts`) still uses
its labelled demo values and is unreachable in production.

Still assumed (not vehicle facts, outside D5): the itinerary's energy estimate assumes 28 °C, HVAC on, a 22 °C
cabin and 75 kg per traveler, because the itinerary request carries no trip conditions.

## 5. Release-readiness status (R1-G6, 2026-10-28)

Verified in the code on `refactor/trip-plan-contract` (committed 2026-10-29, `ee7a8ff`..`543e441` plus documentation commits; not pushed). A passing test does not resolve a risk
listed here. **Production readiness is not established.**

### Resolved in R1-G6

- The route planner's "Save Trip Plan" wrote a *planned* route into the legacy completed-trip log
  (`POST /trips` → `TripService.createTrip`, `status: 'COMPLETED'`) with estimated `energyUsedKwh` (the plan's
  energy), `costIncurred` (× ₹18/kWh), `iceCostBaseline` (× ₹8.5/km) and `co2SavedKg` (× 120 g/km). The
  `Trip` model cannot hold a planned trip (DEC-045), so the planner no longer makes that call; the button says
  "Save Plan (not available yet)". `POST /trips` itself is unchanged and stores whatever a client reports.

### Resolved at commit time (2026-10-29)

- Socket.IO did not check session revocation: after a refresh-token replay revoked every session over HTTP,
  an unexpired access token could still connect and join that user's private rooms. The handshake, room joins
  and delivery-time revalidation now apply `isIssuedBeforeRevocation` (`socket-auth.ts`); a revoked socket is
  anonymous, and a failed lookup never grants access (`socket.security.test.ts`).
- Enforcement is lazy: a revoked socket is not disconnected, but every later join and every private delivery
  treats it as anonymous, so it keeps the public station rooms only. A failed revocation lookup denies private
  joins and skips private delivery (the member is kept and delivery resumes once the lookup succeeds); public
  rooms never depend on the lookup.

### Production blockers

| Blocker | Evidence | Next action |
|---|---|---|
| No verified places or safety provider | `corridor-sources.ts`: production answers 503 | Integrate a provider through an adapter with provenance (non-negotiable 3) |
| SOS incidents in process memory | `sos.service.ts` `incidentStore = new Map` | Persist incidents (the `SosRequest` model exists; field mapping needs review) |
| Expenses and trip summaries in process memory | `expense.service.ts`, `carbon-analytics.service.ts` `new Map` | Persist, or remove from production surfaces |
| Rate limits per process | `rate-limit.middleware.ts` uses the in-memory store | Shared store (new dependency, needs approval) |
| Session revocation and intent sessions fall back to process memory without Redis | `db/redis.ts` `inMemoryCache` | Require Redis in production |
| Access token valid up to 15 min after logout | `JWT_ACCESS_EXPIRES_IN` default `15m`, no per-token id | Accept and document, or add token ids |
| Legacy booking status `BOOKED`; no origin column for stored holds | `SessionStatus` enum, `ChargingSession` has no origin | Origin column + enum rename with the provider integration (schema change, needs approval) |
| Vehicle model cannot record provenance (SOC, consumption, usable capacity, odometer defaults) | `schema.prisma` `Vehicle` defaults 80 / 0.150 / 0 / 0 | Vehicle v2 (CP-13) |
| Itinerary energy assumes trip conditions **only when the request sends none** (the app sends them since DEC-072; `GET /trips/:id` does not) | `ai-planning.service.ts` `ASSUMED_ENERGY_CONDITIONS`, reported as `energyConditions.source: PLANNING_ASSUMPTION`, no stops itemised | Remove the assumed run (contract change, needs approval) |
| Charging directory ingest | The Open Charge Map worker accepts a bounded India sample, retains provider provenance and quarantines conflicts. | Verify approved source terms and attribution, authenticate a provider preflight, and validate representative records before scheduling ingestion or using them for trusted stop planning. |
| Charging decision depends on Open-Elevation | HTTP 503 on all 3 real runs on 2026-11-07, leaving the charging requirement UNKNOWN | Contracted provider, retries, or a policy change |
| Ola Maps key committed in `128372b`: still in `main`'s current source until PR #1 merges, and in history on every remote branch; `NEXT_PUBLIC_*` key readable in browsers | `CLAUDE.md` Known blocker | Revoke/rotate at the provider; separate, domain-whitelisted browser credential, never the server `OLA_MAPS_API_KEY` |
| Database and realtime validation | The Phase 3 disposable run applied migrations `0001`–`0005` and passed the API, spatial and capacity integration suites. | Retain the production rollout, backup-restore and live provider gates. [Phase 3 verification](../AUDIT/MASTER-RELEASE-EXECUTION-LOG.md#phase-3-checkpoint-2026-12-04) |

### Database integration tests — run 2026-11-02

Run against a disposable local PostGIS 16 database (`safarai_it` in the local QA container, migrations 0001–0002,
`SAFARAI_INTEGRATION_DB=1`, URLs set in the shell only): `station.repository.integration.test.ts` 9/9 and
`api-integration.test.ts` 25/25 passed. The section below is kept as the record of why they were skipped before.

### Blocked verification: database integration tests (historical, 2026-10-28)

The 12 database tests (9 `station.repository.integration.test.ts`, 3 `api-integration.test.ts`) need
PostgreSQL with PostGIS, migrations `0001_phase1_foundation` and `0002_trip_status`, and
`SAFARAI_INTEGRATION_DB=1`. The guard (`db/target-guard.ts`) accepts a local database or the Neon endpoint
named by `SAFARAI_PHASE1_ENDPOINT`; that Neon database is the shared **development** database and must not
be used for this. On 2026-10-28 no local PostgreSQL was available (no `psql`/`postgres`, Docker daemon not
running), so they were not run. To run them later, on a disposable database only:

```
docker run --rm -d --name safarai-it -e POSTGRES_PASSWORD=<local-only> -p 5433:5432 postgis/postgis:16-3.4
# from backend/, with DATABASE_URL and DIRECT_URL set in the shell to the local container (never in .env):
pnpm exec prisma migrate deploy
SAFARAI_INTEGRATION_DB=1 pnpm exec vitest run src/repositories/station.repository.integration.test.ts src/api-integration.test.ts
docker stop safarai-it
```

No Prisma schema change or migration was made in R0–R1-G6 (`backend/prisma` is identical to `21e2c1f`), so
none is required for the current contracts.

### Known test-infrastructure issue: intermittent worker crash (Windows / Node 24)

The backend suite runs in forked processes (`backend/vitest.config.ts`). On Windows with Node 24 a forked
worker occasionally exits unexpectedly ("Worker exited unexpectedly"): seen once in about 16 full runs on
2026-10-29, with no failing test but one test file left unreported. Vitest then exits non-zero. Treat a run
whose file count is short of the total as incomplete and rerun it; never read it as a pass.

## 6. Live Trip data (DEC-068, 2026-11-02)

| Shown | Source | Provenance / limits |
|---|---|---|
| Trip status, version, start/pause/end times | `trips` row (server-owned) | Authoritative REST state; socket events only trigger a reload. |
| Last known location | The traveler's browser Geolocation API, sent by opt-in while the trip is ACTIVE | Device-reported (not verified); stored with accuracy, device time and server receive time; latest fix only; deleted on end/cancel. Fixes more than 2 min old, recorded before the trip started, more than 5 s in the future or less precise than 1000 m are refused. |
| Straight-line distance to destination | Computed from the last fix and the plan's destination | Great-circle distance; labelled "not the distance by road". |
| Battery at start | `trips.start_soc_percent`, copied from the plan the traveler typed | User-entered; never telemetry. |
| Planned distance, driving time, arrival battery | `POST /routes/plan` (routing provider + energy engine) | Estimates; shown only while the plan session (24 h) and the device-stored conditions exist. |
| Live battery | — | UNKNOWN: no vehicle telemetry source is integrated. Browser GPS carries no battery data. |
| Map | — | Unavailable on this page: Ola Maps tiles are not integrated (DEC-066). |

Database verification for migration `0003_live_trip` is **pending**: it has not been applied to the QA PostgreSQL,
and the DB integration and regression tests listed in `AUDIT/LIVE-TRIP-AUDIT.md` §6 have not run. Until then the
feature is not release-ready.
