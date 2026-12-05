# SafarAI — Slice 2.5.25: Ola Maps EV Charging Discovery Feasibility Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Audit Date / Time:** 2026-11-26 20:58–21:05 IST (`2026-11-26T15:28Z–15:35Z`)\
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)\
**Scope:** Strictly read-only technical and commercial feasibility audit (zero source-code, schema, `.env`, DB, Redis, Docker, package, or Git mutations)\
**Decision:** **`NO-GO` for using Ola Maps as SafarAI's EV charging station discovery provider** (Option D for EV discovery; keep Ola Maps strictly in its existing Option C role for driving directions and generic location autocomplete/geocoding)

---

## 1. Baseline & Git Safety Verification (`Measured`)

- **Branch:** `feat/ui-foundation`
- **HEAD:** `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1`
- **Staged Index (`git diff --cached --name-status`):** Clean (`0` staged files)
- **Working Tree (`git status --short`):** `208` pre-existing dirty/untracked entries preserved completely untouched (`69` modified `M`, `19` deleted `D`, `120` untracked `??` including `AUDIT/SLICE-2.5.24A-OCM-AUTH-RESULT.md`).

---

## 2. Existing Ola Maps Integration Inventory (`Measured`)

| Layer | File(s) Inspected | Config Variable(s) | Current Usage |
|---|---|---|---|
| **Backend Config** | [backend/src/config/index.ts](<../backend/src/config/index.ts>) | `OLA_MAPS_API_KEY`, `OLA_MAPS_BASE_URL` (`https://api.olamaps.io/routing/v1`) | Loads routing key and base URL via Zod + `dotenv` |
| **Backend Directions** | [ola-maps.provider.ts](<../backend/src/providers/routing/ola-maps.provider.ts>), [routing.service.ts](<../backend/src/services/routing.service.ts>) | `OLA_MAPS_API_KEY` | `POST ${baseUrl}/directions` with `origin`, `destination`, `mode=driving`, `steps=true`; normalizes distance, duration, geometry, maneuvers |
| **Frontend Places Search** | [frontend/src/lib/olamaps.ts](<../frontend/src/lib/olamaps.ts>), [frontend/src/lib/geocoding.ts](<../frontend/src/lib/geocoding.ts>), [olamaps.secrets.test.ts](<../frontend/src/lib/olamaps.secrets.test.ts>) | `NEXT_PUBLIC_OLA_MAPS_API_KEY` | Browser `GET /places/v1/autocomplete` + `GET /places/v1/geocode` fallback (and Photon OSM fallback) for city/hub/search-centre picking; test-enforced that only these two paths exist |
| **Frontend Map Rendering** | [StationLocatorMap.tsx](<../frontend/src/components/map/StationLocatorMap.tsx>), [olamaps.ts](<../frontend/src/lib/olamaps.ts>) | None | Uses `react-leaflet` + CartoDB/OpenStreetMap raster tiles (`OLA` documents no raster z/x/y tiles) |
| **Station Discovery (Backend & Frontend)** | [station.service.ts](<../backend/src/services/station.service.ts>), [station.repository.ts](<../backend/src/repositories/station.repository.ts>), [stations/page.tsx](<../frontend/src/app/(dashboard)/stations/page.tsx>) | None (PostgreSQL/PostGIS only) | Queries SafarAI's `charging_stations` table via `ST_DWithin` / `ST_Distance`; **does not call Ola Maps** |

---

## 3. API Key Availability (`Measured`)

Checked via `e:/SafarAI/backend/dist/config/index.js` without reading `.env` or printing secrets:
- **`OLA_MAPS_KEY_CONFIGURED: true`**
- `OLA_MAPS_BASE_URL`: `https://api.olamaps.io/routing/v1`

---

## 4. Official Documentation & Capability Classification

Sources inspected `2026-11-26`: Ola Krutrim / Ola Maps Developer Portal (`https://maps.olakrutrim.com` / `olakrutrim.com`) and codebase verification.

| Category / Capability | Status Classification | Evidence & Notes |
|---|---|---|
| **A. Autocomplete (`GET /places/v1/autocomplete`)** | `Officially documented` + `Observed in live API response` | Returns place predictions (`place_id`, `description`, `geometry.location`, `types`, `terms`, `distance_meters`) |
| **A. Geocoding (`GET /places/v1/geocode`)** | `Officially documented` | Actively used in [frontend/src/lib/olamaps.ts](<../frontend/src/lib/olamaps.ts>) |
| **A. Reverse Geocoding (`GET /places/v1/reverse-geocode`)** | `Officially documented` | Takes `latlng` parameter; not used in SafarAI |
| **A. Text Search (`GET /places/v1/textsearch`)** | `Officially documented` + `Observed in live API response` | Takes `input`, `location`, `radius`; returns `predictions[]` with generic `types` |
| **A. Nearby Search (`GET /places/v1/nearbysearch` & `/advanced`)** | `Officially documented` + `Observed in live API response` | Requires `layers=venue`, `location`; rejects unmapped `types` with HTTP `400` |
| **A. Place Details (`GET /places/v1/details` & `/advanced`)** | `Officially documented` | Resolves `place_id`; `/advanced` documents hours/contact/ratings for general venues |
| **B. Map Rendering** | `Officially documented` (Vector/Static only); `Not documented` (Raster z/x/y) | `olamaps.secrets.test.ts` records raster tile guesses returned `400`; SafarAI renders OSM/CartoDB tiles |
| **B. Directions, Route Geometry, Distance/Duration, Waypoints** | `Officially documented` + integrated | Active in [ola-maps.provider.ts](<../backend/src/providers/routing/ola-maps.provider.ts>) (`/routing/v1/directions`) |
| **C. EV charging as explicit Nearby Search category (`types`)** | `Not documented` & rejected (`Observed HTTP 400`) | Official `types` documentation emphasizes generic POIs (`restaurant`, `gas_station`, etc.); both `ev_charging_station` and `electric_vehicle_charging_station` returned HTTP `400` |
| **C. EV charging stations in Autocomplete** | `Observed in live API response` (inconsistent) | Delhi returned 5 chargers (`NDMC, Delta EV Charger`, `Amara Raja EV Charger`), Kolkata returned `0`, Mumbai returned `5` non-bay results (repair shops/consultants/head offices) |
| **C. EV charging stations in Text Search** | `Observed false-positive failure` (`gas_station` confusion) | Returned petrol/CNG pumps and railway/metro stops (`0` clearly identified public EV charging stations across 20 results in 4 cities) |
| **C. EV-specific metadata (connectors, power kW, bay count, tariff, live occupancy)** | `Not documented` + `Not observed` | Absent from official Ola Places schemas inspected and absent (`[]`) in all live API responses |

---

## 5. Controlled Live API Experiment Results (`Measured`)

Executed 9 bounded read-only GET probes (`2026-11-26 21:01–21:03 IST`) using `OLA_MAPS_API_KEY` (`<= 2` searches per city + 1 technical `types` retry for Bengaluru):

| City | Request Type & Query | HTTP Status | Bytes | Result Count | Observed Output Reality |
|---|---|---|---|---|---|
| **Bengaluru** (`12.9716,77.5946`) | `textsearch`: `EV charging station in Bengaluru, Karnataka` | `200` (`ok`) | `1,563` | `5` | Returned **5 `gas_station` petrol/CNG pumps** (*IndianOil Petrol Pump*, *GAIL Gas CNG*, *Shell Petrol Pump*, *IndianOil*, *T Dasrahalli Banglaore*). `0` EV chargers. |
| **Bengaluru** | `nearbysearch`: `layers=venue&types=ev_charging_station` | `400` (`zero_results`) | `167` | `0` | `"ev_charging_station is an invalid types parameter"` |
| **Bengaluru** *(retry)* | `nearbysearch`: `layers=venue&types=electric_vehicle_charging_station` | `400` (`zero_results`) | `181` | `0` | `"electric_vehicle_charging_station is an invalid types parameter"` |
| **Kolkata** (`22.5726,88.3639`) | `textsearch`: `EV charging station Kolkata` | `200` (`ok`) | `1,510` | `5` | Returned **5 `gas_station` non-EV results** (*Posta Petrol Pump*, *Rajabazar Petrol Pump*, *Gun & Shell Factory*, *HPCL*, *New Alipore Petrol Pump*). |
| **Kolkata** | `autocomplete`: `EV charger Kolkata` | `200` (`ok`) | `70` | `0` | Empty predictions array. |
| **Delhi** (`28.6139,77.2090`) | `textsearch`: `EV charging station Delhi` | `200` (`ok`) | `1,592` | `5` | Returned **5 `gas_station` non-EV results** (*Sabzi Mandi Railway Station Front*, *IGL CNG Station*, *HPCL*, *Udyog Nagar Metro*, *ONGC*). |
| **Delhi** | `autocomplete`: `EV charger Delhi` | `200` (`ok`) | `5,981` | `5` | Returned **5 named EV charger entries** (`4` *NDMC, Delta EV Charger*, `1` *Amara Raja EV Charger*), inconsistently typed as `gas_station` (`3`) or `point_of_interest` (`2`). |
| **Mumbai** (`19.0760,72.8777`) | `textsearch`: `EV charging station Mumbai` | `200` (`ok`) | `1,484` | `5` | Returned **5 `gas_station` non-EV results** (*Indian Flag CSMT Station*, *BPCL Lotus Petrol Pump*, *BP Monorail Platform*, *Godrej Gate No 4 (Petrol Pump)*, *Chembur Camp*). |
| **Mumbai** | `autocomplete`: `EV charger Mumbai` | `200` (`ok`) | `7,001` | `5` | Returned **0 charging stations**: 1 repair service (`car_repair`), 1 home automation consultant (`premise`), 1 home-charger store (`point_of_interest`), 1 electrician office (`electrician`), 1 corporate HQ (`local_government_office`). |

---

## 6. City-Wise Result Counts & 7. Actual Response Field Coverage (`Measured`)

- **City-Wise Usable Public EV Charger Yield:** Bengaluru `0 / 5`, Kolkata `0 / 5`, Delhi `5 / 10` (all via `autocomplete`, `0 / 5` via `textsearch`), Mumbai `0 / 10` (`textsearch` + `autocomplete`).
- **Observed Schema Keys:**
  - `/places/v1/textsearch` items: `formatted_address`, `geometry.location.{lat,lng}`, `place_id`, `name`, `types` **only**.
  - `/places/v1/autocomplete` items: `reference`, `types`, `matched_substrings`, `distance_meters`, `terms`, `structured_formatting`, `description`, `geometry.location.{lat,lng}`, `place_id`, `layer` **only**.
  - **Absent across all live responses:** `opening_hours`, `connectorTypes`, `powerKw`, `tariffPerKwh`, `totalSlots` / `NumberOfPoints`, `availableCount`, live availability state, reservation support, and verification timestamps.

---

## 8. Comparison With SafarAI Station Contracts (`Measured`)

Comparing against [backend/prisma/schema.prisma](<../backend/prisma/schema.prisma>) (`ChargingStation`, `StationConnector`, `StationAvailability`) and [packages/types/src/station/index.ts](<../packages/types/src/station/index.ts>) (`ChargingStationDto`):

| SafarAI Station Field | Classification | Assessment & Contract Mismatch |
|---|---|---|
| Station identity (`name`, `place_id`) | **1. Directly supplied** (when EV POI hits) | No `networkName` CPO field; `types` conflates EV chargers with `gas_station` or `point_of_interest` |
| Geographic coordinates (`latitude`, `longitude`) | **1. Directly supplied** | Supplied via `geometry.location` |
| Address (`address`) | **1. Directly supplied** | Supplied via `formatted_address` / `description` |
| Source provenance (`sourceType`, `sourceName`, `fetchedAt`) | **2. Derivable** | Backend can tag `COMMERCIAL_API` / `'Ola Maps'` + `fetchedAt`; no upstream `sourceUpdatedAt` |
| Connector types (`ConnectorType`) | **3. Not supplied -> 4. Requires separate provider** | Zero connector enum or socket info returned; fails `CorridorFinder` compatibility (`NO_CONNECTOR_DATA`) |
| Charging power (`maxPowerKw`, `powerKw`) | **3. Not supplied -> 4. Requires separate provider** | `CorridorFinder.estimateChargeTime` cannot compute charge times when power is `null` |
| Number of charging points (`totalSlots`) | **3. Not supplied -> 4. Requires separate provider** | No bay count exposed |
| Operating hours | **3. Not supplied in search (`Unverified` in `details/advanced`)** | SafarAI schema itself has no opening-hours column; search responses returned none |
| Tariffs (`tariffPerKwh`) | **3. Not supplied -> 4. Requires separate provider** | Absent |
| Real-time availability (`StationAvailability`) | **3. Not supplied -> 4. Requires separate provider** | Must remain `UNKNOWN` (`availableCount: null`); incompatible with `availableOnly=true` filtering |
| Reservation capability (`BookingCapability`) | **3. Not supplied -> 4. Requires separate provider** | Must remain `UNKNOWN` / `NONE` |

---

## 9. Pricing, Rate Limits, & Licensing (`Officially documented` vs `Unverified`)

- **Free Allowance & Pricing (`Officially documented` via Krutrim / Ola Maps rate cards):** `100,000` free API calls/month per API; Tier 2 (`100,001–5,000,000`) rates published in INR (e.g., ~₹0.056/call Autocomplete, ~₹0.638/call Text Search / Nearby Search, ~₹0.099/call Place Details basic, higher on Advanced variants). Exact current contract tier of SafarAI's `OLA_MAPS_API_KEY` is `Unverified`.
- **Rate Limits (`Officially documented`):** Per-minute and monthly caps enforced with `HTTP 429 Too Many Requests` (exact QPS limit varies by tier/endpoint, `Unverified` for SafarAI's key).
- **Attribution (`Officially documented`):** Visible **"Ola Maps"** attribution and unaltered embedded notices required whenever Ola Maps results/UI render.
- **Data Retention, DB Persistence & Mixing (`Not documented` / High Risk):**
  - Krutrim ToS explicitly prohibit reverse-engineering, scraping, copying, sublicensing, or reselling map data and require DPDP Act 2023 compliance.
  - Explicit **permanent PostgreSQL/PostGIS storage permission** for Ola Places search results, `place_id` retention exemptions (like Google's explicit `place_id` carveout), and third-party EV metadata enrichment rights alongside Ola Places results are **not clearly documented** in public developer summaries inspected (`Unverified` without direct legal contract review). Caching dynamic Places payloads permanently in `charging_stations` risks ToS non-compliance.

---

## 10. Architecture Options Evaluation

| Option | Advantages | Limitations & Data Quality | Complexity & Cost | Licensing & Maintainability |
|---|---|---|---|---|
| **A. Ola Maps provides location search + EV discovery directly** | Uses existing key/vendor | **Fails basic correctness:** `textsearch` returns petrol pumps (`gas_station`), `nearbysearch` lacks EV `types`, zero connectors/power/tariffs/availability | Low integration effort, but high Tier-2 search cost (`~₹0.64`/call after 100k) | Caching search results in PostGIS unverified; **unusable product UX** (`Option A rejected`) |
| **B. Ola Maps provides search results + SafarAI keeps own DB directory** | Minimal external catalog work initially | Petrol-pump false positives & unverified `gas_station` names pollute directory; zero connector/kW specs | Moderate dedup/cleanup burden for mostly non-EV hits | High risk: ToS restriction on cloning/storing Ola search payloads in PostGIS |
| **C. Ola Maps provides routing & place autocomplete; supplementary provider supplies EV station discovery & metadata** | **Matches SafarAI's current architecture:** Ola routes + picks origin/destination/search centre; PostgreSQL/PostGIS stores clean EV stations | Requires maintaining an EV directory source (e.g., CC BY 4.0 / GODL / OCPI) | Clean module separation (`OlaMapsRouteProvider` + dedicated EV ingestion/OCPI provider) | Clean separation avoids storing Ola Places POIs as EV stations |
| **D. Ola Maps is insufficient for EV discovery; a different provider is required** | Accurate technical truth: eliminates wasted Places Search spend & petrol-pump hallucinations | Leaves EV catalog empty until an eligible EV provider (OCM with key, `data.gov.in` GODL snapshot, or contracted Indian OCPI hub) is integrated | Focused effort on true EV domain feeds rather than workarounds | Zero Places-caching license ambiguity |

---

## 11. Recommendation (`Explicit Decision`)

**Verdict: `NO-GO` on Ola Maps as an EV Charging Discovery Provider.**

- **Adopt Option D for EV discovery** (do **not** build an Ola Maps `/places/v1/textsearch`, `/nearbysearch`, or `/autocomplete` charging-station adapter — live evidence proves Ola Maps cannot reliably identify EV charging stations in India and provides zero connector, power, tariff, or availability fields).
- **Keep Ola Maps strictly in Option C's existing utility role:** continue using `OLA_MAPS_API_KEY` for backend driving directions (`routing/v1/directions`) and `NEXT_PUBLIC_OLA_MAPS_API_KEY` for traveler origin/destination/search-centre autocomplete & geocoding.

---

## 12. Remaining Blockers

1. **`OPEN_CHARGE_MAP_API_KEY` Unconfigured (`Slice 2.5.24A`):** Cannot verify live OCM deltas or `DataProvider` updates past April 23, 2026 until configured out-of-band.
2. **No Contracted Indian OCPI Roaming Provider:** Live bay availability, verified connector compatibility (`PRODUCTION_CONNECTOR_TRUST`), real tariffs, and session reservations remain unavailable without B2B OCPI onboarding (e.g., Pulse Energy, Ionage, Kazam, or direct CPOs).
3. **Physical PostGIS Integration Verification Pending:** Database-gated PostGIS integration tests remain unverified without a local disposable PostGIS instance.

---

## 13. Exact Next Implementation Slice (Pending Review & Approval)

Do **not** implement an Ola Maps EV discovery adapter. Choose one of two next verification paths:
1. **Low-cost static directory path:** Configure `OPEN_CHARGE_MAP_API_KEY` out-of-band to re-run **Slice 2.5.24A** (plus verify `data.gov.in` GODL-India BEE charging CSV schema/coverage as an alternative zero-API-key static supplement).
2. **Production live-data path:** Initiate commercial B2B OCPI sandbox evaluation with an Indian CPO aggregator to replace static-only discovery with verified EVSE connectors, tariffs, and live availability.

---

## External Sources (Accessed 2026-11-26)
- Ola Maps / Krutrim Developer Portal: https://maps.olakrutrim.com/
- Ola Maps Terms of Service & Attribution (`olakrutrim.com` developer portal documentation)
- Live API probes executed `2026-11-26 21:01–21:03 IST` against `https://api.olamaps.io/places/v1/{textsearch,nearbysearch,autocomplete}`
