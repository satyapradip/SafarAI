# SafarAI — Slice 2.5.22: Charging Data Provider Feasibility & Architecture Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Access Date:** 2026-11-26\
**Branch:** `feat/ui-foundation`\
**HEAD:** `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)\
**Audit Scope:** Read-only provider feasibility, licensing, freshness, and architectural compatibility audit (no code, schema, `.env`, or Git state changes)

---

## 1. Executive Recommendation

**Decision Summary:**
- **Overall Architecture Recommendation:** **APPROVE WITH LIMITATIONS** for **periodic, license-filtered static/semi-static directory ingestion** via **Open Charge Map (OCM)** (optionally cross-referenced against **data.gov.in / BEE OGD datasets** under GODL-India), paired with **DEFER** for **live connector availability, compatibility verification, and session booking** until a **commercial B2B OCPI roaming aggregator** (e.g., Pulse Energy, Ionage, or Kazam) or direct bilateral Indian CPO OCPI agreement is contracted and sandbox-verified.
- **Per-Capability Separation (Non-Negotiable):**
  - *Station existence, coordinates, network, and reported connectors:* Can be sourced via **OCM periodic ingestion** (already represented by `ProviderSourceType.OPEN_CHARGE_MAP` in Prisma and `OPEN_CHARGE_MAP_API_KEY` in `backend/src/config/index.ts`).
  - *Connector compatibility (`COMPATIBLE` vs `UNKNOWN`):* Must remain **`UNKNOWN`** (`PRODUCTION_CONNECTOR_TRUST.trustedSources = []`) for unverified crowdsourced/imported directory records.
  - *Live bay availability (`AVAILABLE` with `availableCount`):* **UNAVAILABLE from OCM, OSM, BEE static dumps, and `data.gov.in`.** Must stay **`UNKNOWN`** unless backed by a contracted live OCPI/telemetry feed (`freshness: 'FRESH'`, bounded expiry).
  - *Live charging reservations:* **UNAVAILABLE** in SafarAI until bilateral or aggregator OCPI `commands` / reservations integration exists; existing `POST /stations/:id/book` remains strictly `LOCAL_HOLD` (`operatorConfirmed: false`).

---

## 2. Provider-by-Provider Findings

Each finding distinguishes **verified facts** (from official documentation/specs or codebase inspection), **provider claims**, **unknown/undocumented properties (`UNKNOWN`)**, and **engineering assessment**.

### 2.1 Open Charge Map (OCM)
- **Verified Documentation & API Mechanics:**
  - Base URL `https://api.openchargemap.io/v3` (`/poi`, `/referencedata`) with REST JSON responses ([OCM API Docs](https://openchargemap.org/site/develop/api)).
  - Authentication requires a registered free API key obtained via an OCM user profile, passed via `?key=` query param or `X-API-Key` header.
  - Supports country filtering (`countrycode=IN`), geospatial radius (`latitude`, `longitude`, `distance`), incremental sync (`modifiedsince`), size reduction (`compact=true`, `verbose=false`), and cursor-style bulk paging (`sortby=id_asc&greaterthanid=N&maxresults=1000`), plus the official `openchargemap/ocm-export` GitHub mirror split by 2-letter ISO country code ([OCM Export Repo](https://github.com/openchargemap/ocm-export)).
  - Schema fields include `NumberOfPoints` (total bay count), `StatusType` (coarse operational classification such as Operational / Temporarily Unavailable / Not Operational / Unknown), `UsageCost` (free-text cost string, unstandardized), `DateLastStatusUpdate`, `DateLastVerified`, and per-record `DataProvider` attribution ([OCM API Docs](https://openchargemap.org/site/develop/api)).
  - Licensing & Warranty ([OCM Terms](https://openchargemap.org/site/about/terms)): User-contributed OCM data is licensed under **CC BY 4.0** (with an OCM-reserved option to substitute an Open Data Commons license). However, imported third-party provider records retain the copyright/terms of each original provider. OCM accepts **no liability** and provides **no warranty** for accuracy or completeness.
- **Unknowns:**
  - Exact numeric HTTP rate-limit quota on consumer API keys is `UNKNOWN` (not published as a fixed SLA; third-party commentary suggests throttling occurs on heavy polling, and OCM operates as a non-profit donated/sponsored shared service).
  - Exact live India POI count and percentage overlap with Indian CPO networks in OCM right now is `UNKNOWN` without querying the live API.
  - Structured opening hours support across Indian POIs is `UNKNOWN` / inconsistently populated via unstandardized comments or general info fields.
- **Engineering Assessment:** Usable **only** for scheduled bulk/incremental (`modifiedsince`) ingestion into PostgreSQL/PostGIS—never as a runtime request proxy—and strictly restricted to CC BY 4.0-compatible `DataProvider` records. It cannot power live `availableCount` or confirmed connector verification.

### 2.2 OpenStreetMap (OSM) via Overpass API or Planet/Geofabrik Extracts
- **Verified Documentation & Mechanics:**
  - EV chargers use `amenity=charging_station` with optional sub-tags (`operator=*`, `brand=*`, `capacity=*`, `fee=*`, `charge=*`, `opening_hours=*`, `socket:<type>=*`, `socket:<type>:output=*`) ([OSM Tag Wiki](https://wiki.openstreetmap.org/wiki/Tag:amenity=charging_station)).
  - Public Overpass API servers publish fair-use guidelines (~10,000 requests/day and <1 GB/day) and shed heavy traffic with HTTP `429` or `504`; production apps are explicitly directed not to use public Overpass servers as a runtime backend ([OSM Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API)).
  - Data is licensed under the **Open Database License (ODbL 1.0)** ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)), which enforces attribution and Share-Alike obligations on publicly used **Derivative Databases**, while permitting cleanly separated **Collective Databases** ([OSM Collective Database Guideline](https://wiki.openstreetmap.org/wiki/Open_Data_License/Collective_Database_Guideline)).
  - OSM explicitly holds **static map geometry and tags only**—no real-time occupancy, fault telemetry, or session availability exists.
- **Unknowns:** Current completeness and tag accuracy (`socket:*:output`, `fee`) across Indian highways in OSM is `UNKNOWN` / community-dependent.
- **Engineering Assessment:** **Unsuitable** as primary charging source. Querying public Overpass at request time violates OSM fair-use policy, and merging OSM station rows directly into a single mixed `charging_stations` table alongside proprietary/CPO/admin edits risks ODbL Derivative Database Share-Alike contamination unless isolated in a separate table/layer.

### 2.3 Official Indian Government / Public-Sector Datasets (BEE EV Yatra & `data.gov.in`)
- **Verified Documentation & Mechanics:**
  - **BEE EV Yatra** (`evyatra.beeindia.gov.in`) is the Bureau of Energy Efficiency / Ministry of Power national directory web portal and mobile app where CPOs register public charging stations ([PIB Release — Ministry of Power / EV Yatra](https://pib.gov.in)). Under Ministry of Power guidelines (2024–2025), public EV charging is de-licensed and CPOs are guided/mandated to share station data with BEE.
  - **Open Government Data Platform (`data.gov.in`)** publishes tabular datasets such as *"State, District, City and Location wise Electric Vehicle (EV) Public Charging Stations in India"* in CSV/XLSX/Parquet formats with CPO name, State/District, latitude/longitude, charger types (Type-2, CCS-II, etc.), and ratings ([data.gov.in](https://data.gov.in)).
  - Published under the **Government Open Data License - India (GODL)**, granting worldwide, royalty-free commercial and non-commercial reuse/adaptation/redistribution with mandatory attribution, provided "as-is" without warranty ([GODL-India / data.gov.in](https://data.gov.in)).
- **Unknowns:**
  - Whether `evyatra.beeindia.gov.in` exposes an authenticated partner REST/OCPI feed for external private aggregators is `UNKNOWN` / **not publicly documented** (only manual/portal registration channels and `dg-bee@nic.in` contact exist; internal web/app endpoints are undocumented and unsanctioned for production use).
  - Exact update cadence and automated `data.gov.in` API (`api.data.gov.in`) refresh SLA for BEE station snapshots are `UNKNOWN` (observed snapshots in open portals lag rapidly deploying private chargers).
- **Engineering Assessment:** `data.gov.in` GODL CSV/JSON snapshots are legally **clean** for commercial cross-referencing and missing-station coverage checks in India (no ODbL risk), but are too coarse/static (no real-time availability, infrequent updates) to serve as the sole discovery backend. Scraping or hitting undocumented EV Yatra web endpoints is unacceptable.

### 2.4 Indian Charging Networks & OCPI Roaming Aggregators
**Networks:** Tata Power EZ Charge, Statiq, ChargeZone, Jio-bp pulse\
**Roaming/API Aggregators:** Pulse Energy (`pulseenergy.io`), Ionage (`ionage.in`), Kazam (`kazam.energy`)

- **Verified / Observed Facts:**
  - Indian CPOs run internal OCPP (1.6J / 2.0.1) backends and use **OCPI (2.1.1 / 2.2.1)** (`locations`, `tariffs`, `tokens`, `sessions`, `cdrs`, `commands`) selectively for B2B roaming, OEM infotainment, or fleet contracts ([Tata Power](https://www.tatapower.com), [Statiq](https://www.statiq.in), [ChargeZone](https://www.chargezone.co.in)). None publish an open, self-serve public developer API portal with documented public quotas or instant API keys.
  - B2B aggregators such as **Pulse Energy** ([pulseenergy.io](https://pulseenergy.io)), **Ionage** ([ionage.in](https://www.ionage.in)), and **Kazam** ([kazam.energy](https://www.kazam.energy)) market unified OCPI/REST/GraphQL developer layers over multiple Indian CPOs.
- **Provider Claims (Not Independently Verified):**
  - Pulse Energy claims sub-second charger status updates, webhooks, and broad Indian CPO aggregation via REST/GraphQL/OCPI.
  - Ionage claims OCPI 2.2.1 Discovery APIs for live station availability, plug types, pricing, and roaming session initiation across OEMs and CPOs.
- **Unknowns:**
  - Exact active station overlap per CPO, real-time webhook uptime/accuracy, public pricing/transaction fees, contract minimums, rate limits, SLA guarantees, and caching permissions across Tata Power, Statiq, ChargeZone, Jio-bp, Pulse Energy, Ionage, and Kazam are all **`UNKNOWN`** without signed B2B onboarding/NDAs.
- **Engineering Assessment:** An Indian **OCPI roaming aggregator** (or direct bilateral OCPI with major CPOs) is the **only viable path** to verified live bay availability, real tariffs, and operator-confirmed charging reservations in India. Requires business contracting and sandbox validation (**DEFER** engineering integration until commercial access exists).

### 2.5 Commercial Global Mapping Providers (Google Places API New, TomTom, HERE)

#### Google Places API (New) — `evChargeOptions`
- **Verified Documentation & Terms:**
  - Exposes `evChargeOptions.connectorAggregation` (`type`, `maxChargeRateKw`, `count`, `availableCount`, `outOfServiceCount`, `availabilityLastUpdateTime`) ([Google Places API (New) Docs](https://developers.google.com/maps/documentation/places/web-service/place-details)).
  - Field-mask SKU billing triggers high **`Enterprise`** / **`Enterprise + Atmosphere`** SKUs whenever `evChargeOptions` is requested ([Google Maps Platform Pricing](https://developers.google.com/maps/billing-and-pricing/pricing)).
  - **Terms Restriction ([Google Maps Platform Terms §3.2.3](https://cloud.google.com/maps-platform/terms)):** Prohibits pre-fetching, indexing, storing, or caching Google Maps Content, allowing permanent storage of `place_id` only and temporary caching of lat/lng for at most 30 days. Volatile `evChargeOptions` cannot be stored in SafarAI's PostGIS table.
- **Unknowns:** Exact completeness of `availableCount` and live CPO partnerships across India in Google Places is `UNKNOWN` / varies by operator feed.
- **Engineering Assessment:** **REJECT for PostGIS ingestion/storage.** §3.2.3 prohibits storing station metadata, connectors, and EV options in PostgreSQL, breaking SafarAI's `CorridorFinder` / PostGIS radius architecture and incurring Enterprise SKU per-request costs.

#### TomTom EV Charging Stations Availability API
- **Verified Documentation & Terms:**
  - Dedicated `/ev/chargingAvailability` endpoint delivering connector power levels, EVSE counts, and availability states (`Available`, `Occupied`, `Reserved`, `Unknown`, `OutOfService`), with a pipeline refresh cadence cited around 3 minutes and a Pay-As-You-Grow freemium developer quota ([TomTom EV API](https://developer.tomtom.com/ev-charging-stations-availability-api/documentation/product-information/introduction)).
  - **India Coverage Split ([TomTom Market Coverage](https://developer.tomtom.com/ev-charging-stations-availability-api/documentation/product-information/market-coverage)):**
    - **India EV Static Coverage:** Supported (`✓`) — coordinates, operator/address metadata, connectors, and power ratings.
    - **India EV Dynamic Availability:** **Not checked / not marked as supported** for India in TomTom's official Market Coverage matrix (unlike selected European/North American markets). Static coverage must never be treated as live availability.
- **Unknowns:** Actual station density and data accuracy of TomTom's Indian static catalog, exact current free transaction cap for EV Availability endpoints vs general Search APIs, and long-term PostgreSQL/PostGIS persistence permissions under TomTom Maps API Terms are `UNKNOWN` without commercial contract and developer-portal verification.
- **Engineering Assessment:** **DEFER**; retain solely as a potential **static-data** candidate (never live availability in India today), subject to cost, licensing, DB caching/storage terms, and India data-quality verification.

#### HERE EV Charge Points API (v3)
- **Verified Documentation & Terms:**
  - Enterprise EV charging API supporting connector attributes, status, and tariff models integrated with routing ([HERE EV Charge Points](https://developer.here.com/documentation/ev-charge-points/dev_guide/index.html)). Not part of standard self-serve free tiers; requires paid commercial licensing.
- **Unknowns:** Exact India station density, real-time CPO availability share in India, rate limits, and custom contract cost are `UNKNOWN`.
- **Engineering Assessment:** **DEFER** (custom enterprise procurement; no self-serve India evaluation baseline).

#### Note on Ola Maps (Existing Routing Provider)
- SafarAI configures `OLA_MAPS_API_KEY` (`OLA_MAPS_BASE_URL = https://api.olamaps.io/routing/v1`) in `backend/src/config/index.ts`. Whether Ola Maps' Places API provides structured EV connector counts, power ratings, live bay availability, and PostGIS storage rights is **`UNKNOWN`** (not documented in any verified Ola Maps EV charging endpoint specification inspected in this audit).

---

## 3. Primary-Source Links (Accessed 2026-11-26)

- Open Charge Map API Documentation: https://openchargemap.org/site/develop/api
- Open Charge Map Terms & Privacy (CC BY 4.0 / Third-Party Provider Copyright / No Warranty): https://openchargemap.org/site/about/terms
- Open Charge Map Export Utility (`ocm-export`): https://github.com/openchargemap/ocm-export
- OpenStreetMap `amenity=charging_station` Tag Wiki: https://wiki.openstreetmap.org/wiki/Tag:amenity=charging_station
- OpenStreetMap Overpass API Documentation & Usage Policy: https://wiki.openstreetmap.org/wiki/Overpass_API
- Open Database License (ODbL v1.0): https://opendatacommons.org/licenses/odbl/1-0/
- OpenStreetMap Collective Database Guideline: https://wiki.openstreetmap.org/wiki/Open_Data_License/Collective_Database_Guideline
- Government of India Press Information Bureau (BEE EV Yatra / Ministry of Power Guidelines / PM E-DRIVE): https://pib.gov.in
- BEE EV Yatra Portal: https://evyatra.beeindia.gov.in/
- Open Government Data (OGD) Platform India (`data.gov.in`) & GODL-India: https://data.gov.in/
- Google Places API (New) Place Details (`evChargeOptions`): https://developers.google.com/maps/documentation/places/web-service/place-details
- Google Maps Platform Terms of Service (§3.2.3 Caching Restrictions): https://cloud.google.com/maps-platform/terms
- Google Maps Platform Pricing: https://developers.google.com/maps/billing-and-pricing/pricing
- TomTom EV Charging Stations Availability API Introduction: https://developer.tomtom.com/ev-charging-stations-availability-api/documentation/product-information/introduction
- TomTom EV Market Coverage: https://developer.tomtom.com/ev-charging-stations-availability-api/documentation/product-information/market-coverage
- HERE EV Charge Points API Developer Guide: https://developer.here.com/documentation/ev-charge-points/dev_guide/index.html
- Pulse Energy Platform: https://pulseenergy.io/
- Ionage Platform: https://www.ionage.in/
- Kazam Platform: https://www.kazam.energy/
- *Third-party / industry context (clearly distinguished from primary official docs):* Ministry/parliamentary public-charger totals (~27,737 registered / ~52,718 public/semi-public figures cited in 2025–2026 press summaries) and third-party Overpass/OCM tutorials were noted only as non-authoritative industry context and are **not** relied upon for contractual guarantees.

---

## 4. India Coverage Analysis

- India's public EV charging footprint has expanded rapidly across oil marketing companies (IOCL, BPCL, HPCL), private national CPOs (Tata Power EZ Charge, Statiq, ChargeZone, Jio-bp pulse, Zeon, Ather Grid), and state utilities, spanning CCS2, Type-2 AC, Bharat AC-001/DC-001, and CHAdeMO.
- **Directory vs. Live Fragmentation:** Government mandates under BEE (`evyatra.beeindia.gov.in`) and open snapshots on `data.gov.in` establish broad national station existence awareness, while **live charger status and roaming remain split across ~200+ private/public CPOs** using bilateral OCPI 2.1.1/2.2.1 or roaming hubs (Ionage, Pulse Energy, Kazam).
- **Mapping to SafarAI `ConnectorType` (`backend/prisma/schema.prisma`):**
  - SafarAI supports `CCS2`, `TYPE2`, `CHADEMO`, `AC_TYPE1`, `GB_T`.
  - Indian registries also include 2-wheeler/3-wheeler standards (e.g., Bharat AC-001, Bharat DC-001 / GB/T, proprietary Ather/Ola connectors). Any ingestion mapper must **map explicitly verified connector enums only** and drop or quarantine unmapped connector standards cleanly rather than coercing them into `CCS2` or `TYPE2`.

---

## 5. Licensing & Commercial-Use Analysis

| Source | License | Commercial Use | DB Storage / Caching Permitted? | Risk to SafarAI |
|---|---|---|---|---|
| **OCM (user-contributed)** | CC BY 4.0 | Yes, with attribution | Yes (`ocm-export` / `modifiedsince` syncing encouraged) | **Low** *only if* non-CC-BY imported records (`DataProvider` with restrictive `License`) are filtered out during ingestion |
| **OSM (Overpass / Extracts)** | ODbL v1.0 | Yes, with attribution & Share-Alike | Yes (self-hosted extracts); **no** public Overpass runtime polling | **High** if merged into a mixed `charging_stations` table (triggers ODbL Derivative Database Share-Alike risk) |
| **data.gov.in (BEE snapshots)** | GODL-India | Yes, royalty-free with attribution | Yes | **Low** (legally permissive commercial reuse) |
| **Google Places `evChargeOptions`** | Google Maps Platform Terms | Yes (paid) | **No** (§3.2.3 prohibits storing Places content; `place_id` only; 30-day lat/lng limit) | **Incompatible** with SafarAI's PostGIS source-of-truth storage |
| **TomTom / HERE** | Commercial API Terms | Contracted | Dynamic status short-TTL only; static storage restricted by contract | **Moderate / High** without explicit enterprise DB caching addendum |
| **Indian CPOs / OCPI Hubs** | Bilateral B2B Contract | Contracted | Defined by OCPI partner SLA (typically static locations persisted + live EVSE status TTL) | **Low once contracted**, blocked until B2B agreement |

---

## 6. Data Freshness & Reliability Analysis (Capability Separation)

No directory provider inspected supports all six states independently:

| Capability Required by SafarAI | OCM | OSM | `data.gov.in` / BEE CSV | Google `evChargeOptions` | TomTom EV API | B2B Indian OCPI Hub |
|---|---|---|---|---|---|---|
| 1. Station exists (coordinates/address) | Yes (crowdsourced/imported) | Yes (community) | Yes (periodic snapshot) | Yes | Yes | Yes |
| 2. Station operational (`status`) | Coarse `StatusType` (often stale) | Rare (`operational_status` tag) | Snapshot only | Limited | Yes (feed-dependent) | **Yes (OCPI EVSE status)** |
| 3. Connector exists | Yes (`Connections[]`) | Partial (`socket:*`) | Yes (summary) | Yes | Yes | **Yes** |
| 4. Vehicle compatibility verified | Unverified (`USER_REPORTED` / mixed) | Unverified | Unverified | Unverified | Unverified | **Only under verified SLA** |
| 5. Live bay availability (`availableCount`) | **NO** (`NumberOfPoints` total only) | **NO** | **NO** | Partial (India coverage `UNKNOWN`) | Limited in India (`UNKNOWN`) | **Yes (via OCPI webhooks/poll)** |
| 6. Connector reservable (`RESERVATION`) | **NO** | **NO** | **NO** | **NO** | **NO** | **Contract/CPO dependent** |

---

## 7. Integration Compatibility with SafarAI

Inspecting [station.service.ts](<../backend/src/services/station.service.ts>), [station.repository.ts](<../backend/src/repositories/station.repository.ts>), [station.mapper.ts](<../backend/src/repositories/station.mapper.ts>), [connector-compatibility.ts](<../backend/src/domain/routing/connector-compatibility.ts>), [schema.prisma](<../backend/prisma/schema.prisma>), and [station/index.ts](<../packages/types/src/station/index.ts>):

1. **Preserve PostGIS Source of Truth:** External ingestion can populate `charging_stations`, `station_connectors`, and `station_availabilities` asynchronously via scheduled background jobs **without replacing** PostGIS `ST_DWithin` / `ST_Distance` discovery in `StationService.listStations` or `CorridorFinder.fetchCorridorStations`.
2. **Normalization:** External payloads must validate strictly with Zod schemas and normalize nullable values cleanly (`powerKw: null`, `tariffPerKwh: null`, `quantity: null`), never turning missing OCM `UsageCost` strings or unmapped connectors into `0` or guessed numbers.
3. **Deduplication:** `ChargingStation` already includes `provider` (`VarChar(50)`) and `providerStationId` (`VarChar(100)`), **without** a unique composite index today. Ingestion must match `(provider, providerStationId)` first, then flag spatial proximity collisions (e.g., `< 75 m` PostGIS `ST_DWithin` + fuzzy operator/name match) for quarantine/reconciliation instead of creating duplicate highway markers.
4. **Provenance Preservation:** `ChargingStation`, `StationConnector`, and `StationAvailability` natively record `sourceType` (`ProviderSourceType.OPEN_CHARGE_MAP`, `BEE`, `OCPI`, `OPERATOR_API`, `MANUAL_VERIFIED`, `USER_REPORTED`), `sourceName`, `fetchedAt`, `sourceUpdatedAt`, `lastVerifiedAt`, and `expiresAt`. Never map OCM `DateLastStatusUpdate` or `DateLastVerified` (community check-ins) to SafarAI `lastVerifiedAt` unless `PRODUCTION_CONNECTOR_TRUST` explicitly approves the source—otherwise SafarAI could misleadingly trigger `VERIFIED` badges in `frontend/src/lib/station-display.ts` (`stationVerification` trusts non-`USER_REPORTED`, non-fixture `lastVerifiedAt`). Keep `lastVerifiedAt = null` for unverified OCM directory ingests!
5. **Stale Record Handling:** Use existing `expiresAt` and `evaluateFreshness` in `toAvailabilityDto` (degrading `EXPIRED` to `UNKNOWN`). Missing OCM availability stays unpopulated so `toAvailabilityDto` returns `state: 'UNKNOWN'`.
6. **Provider Outage Resilience:** Because discovery queries local PostgreSQL/PostGIS rather than calling OCM/BEE synchronously during user `GET /stations` or `POST /routes/plan`, **provider API outages never break user search or corridor routing**; stale directory syncs simply log failures and keep last-known rows with honest `fetchedAt`/`sourceUpdatedAt` age.
7. **Rate Limits & Caching:** No external runtime polling means zero request-path rate-limit exposure for directory data. Incremental `modifiedsince` pulls stay well within polite OCM quotas; PostgreSQL itself serves as the persistent cache (no new Redis cache dependency required for station storage).
8. **Conflicting Information Reconciliation:** `station_availabilities` is already append-only (`observedAt DESC, take 1`). For station identity edits across multiple sources, enforce strict source priority (`MANUAL_VERIFIED` > `OPERATOR_API`/`OCPI` > `BEE` > `OPEN_CHARGE_MAP` > `USER_REPORTED`) and never overwrite `STATION_ADMIN`-owned rows with crowdsourced OCM data.
9. **Honest Availability Display:** `isReportedAvailable` (backend + frontend parity) strictly requires `state === 'AVAILABLE' && freshness === 'FRESH' && (availableCount === null || availableCount > 0)`. Directory-only OCM/BEE syncs **must never** emit synthetic `AVAILABLE` rows.
10. **Storage & Licensing Compliance:** OCM CC BY 4.0 records and `data.gov.in` GODL records permit PostgreSQL storage with attribution (`ChargingStationDto.provenance.sourceName` rendered in UI); Google Places (`§3.2.3`) and mixed-table OSM (`ODbL`) violate this storage model.

---

## 8. Candidate Comparison Table

| Provider | India coverage | Station metadata | Connector information | Live availability | Pricing data | API access | Rate limits | Commercial usage | Attribution | Caching | Cost | SafarAI suitability |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Open Charge Map (OCM)** | Limited / moderate (exact count `UNKNOWN`; community + CPO imports) | Name, coords, operator, coarse status, comments | Connector type, power kW, bay count (`NumberOfPoints`) | Unavailable (coarse static `StatusType` only) | Limited (free-text `UsageCost` only) | Public (free registered key) | `UNKNOWN` exact cap (shared non-profit throttling) | Allowed for CC BY 4.0 subset (per-`DataProvider` check needed) | Mandatory ("Open Charge Map" + CC BY 4.0) | Permitted & encouraged (`modifiedsince` / `ocm-export`) | Free (donations/sponsorship encouraged) | **Conditional** (good static bootstrap; **unsuitable** for live availability/trust) |
| **OpenStreetMap (Overpass / Extracts)** | Limited (community mapped) | Name, coords, operator, `opening_hours` | Partial (`socket:*`, output kW, capacity) | Unavailable | Minimal (`fee=yes/no`, unstandardized `charge`) | Public Overpass / Planet extracts | ~10k req/day & <1 GB/day public Overpass guideline | Allowed under **ODbL 1.0** | Mandatory (`© OpenStreetMap contributors`, ODbL) | Public Overpass runtime **prohibited**; self-hosted extracts allowed | Free (self-hosting infra cost) | **Unsuitable** (no live status; ODbL Share-Alike risk in mixed DB) |
| **BEE EV Yatra (`evyatra.beeindia.gov.in`)** | Broad national CPO registry (claimed) | Station name, address, coords, CPO | Charger type summary, rating | **Unknown** / inaccessible to public external APIs | Unavailable via public API | No public API (internal portal/app only) | `UNKNOWN` (no public API) | Not applicable without formal BEE channel | Government attribution where published | Not applicable (no public API) | Not applicable | **Unsuitable** directly (no sanctioned developer API) |
| **`data.gov.in` EV Datasets (GODL)** | Verified broad public PCS snapshot (lags live rollouts) | State/District, address, coords, CPO, ownership | Charger type, power rating, connector count | Unavailable | Unavailable | Public portal downloads / OGD resource keys | Portal/OGD quota (`UNKNOWN` for bulk EV SLA) | **Allowed** under GODL-India | Mandatory GODL attribution to Ministry of Power / OGD | **Permitted** | Free | **Conditional** (clean legal cross-check / static backfill only) |
| **Indian CPOs (Tata Power, Statiq, ChargeZone, Jio-bp)** | Strong on each CPO's own network | High accuracy per operator | Verified EVSE/connector types & power | **Verified within CPO** (via private OCPI) | Verified per CPO | **Partner-only** (bilateral OCPI) | Contract-defined (`UNKNOWN`) | Contract-defined | Contract-defined | Contract-defined | Bilateral terms (`UNKNOWN`) | **Conditional / Deferred** (high fragmentation across 10+ contracts) |
| **Indian OCPI Hubs (Pulse Energy, Ionage, Kazam)** | Broad claimed multi-CPO Indian aggregation | Rich CPO-backed metadata | Detailed connector & EVSE specs | **Claimed** real-time OCPI; independently unverified | Claimed live tariffs | **Partner-only** (B2B onboarding) | Contract-defined (`UNKNOWN`) | Contract-defined | Contract-defined | Contract-defined | Commercial SaaS / per-session (`UNKNOWN`) | **Strong (future target)** once contracted (**DEFER** now) |
| **Google Places API (New) `evChargeOptions`** | Moderate POI coverage; live EV depth `UNKNOWN` | High address/POI metadata | Aggregated types, max kW, total bays | Partial (`availableCount` where fed; India `UNKNOWN`) | Unavailable in core field | Paid / metered cloud API | High GCP quotas (paid) | Allowed (under GCP terms) | Mandatory Google branding | **Restricted** (§3.2.3 prohibits DB storage; `place_id` only) | Paid Enterprise SKUs after credit | **Unsuitable** for PostGIS storage model |
| **TomTom EV Availability API** | Static covered (`✓` `IN`); live dynamic **not supported** for India | Coords, operator, hours, brands | Connector types, power, EVSEs | **Unavailable** for India (not checked in Market Coverage matrix) | Unavailable in EV Availability endpoint | Public dev portal / freemium + paid | Tiered TPS/QPM (`UNKNOWN` exact EV tier cap) | Allowed under paid/freemium terms | Mandatory TomTom attribution | Short TTL (~1–3 min dynamic); DB storage terms unverified | Freemium + Pay-As-You-Grow / Enterprise | **Conditional / Deferred** (potential **static** candidate only; cost, caching & quality unverified) |
| **HERE EV Charge Points API** | Limited / `UNKNOWN` India density | Rich navigation metadata | Detailed connectors, speeds, tariffs | Limited / `UNKNOWN` in India | Supported in markets where CPO-fed | **Paid / Enterprise** | Contract-defined | Paid commercial contract | Mandatory HERE attribution | Static cacheable within license; dynamic uncacheable | Custom Enterprise (`UNKNOWN`) | **Unsuitable now** (opaque India depth & cost) |

---

## 9. Recommended Adapter Architecture (Future Implementation Blueprint Only)

1. **Provider Adapter Interface:** Define a pure domain port `ChargingDirectoryProviderAdapter` (`fetchIncremental(since, countryCode)` / `fetchStationStatus(providerIds)`) isolated under `backend/src/providers/charging/`, decoupled from Express request handling.
2. **Normalized Staging Model:** Every external record maps first to an immutable Zod-validated `ExternalStationCandidate` DTO (explicit `null` for missing power/tariff/availability; explicit `connectorType` allowlist mapping; unsupported hardware dropped with telemetry count).
3. **Provenance & Verification Policy (Critical Fix Compatibility):**
   - Persist `provider` (`'open_charge_map'`) and `providerStationId` (`String(poi.ID)`).
   - Store `sourceType: 'OPEN_CHARGE_MAP'`, `sourceName: 'Open Charge Map (<DataProviderTitle>)'`, `fetchedAt`, and `sourceUpdatedAt`.
   - Keep `lastVerifiedAt: null` and `expiresAt: null` on crowdsourced OCM records so `toStationDto` and `stationVerification` accurately label them **unverified** and `PRODUCTION_CONNECTOR_TRUST` never falsely trusts them.
   - Only ingest `DataProvider` records with verified **CC BY 4.0 / public-domain compatible** licensing (quarantine commercial-restricted imports).
4. **PostgreSQL Cache & Sync Policy (Zero New Infra):** Rely on existing PostgreSQL/PostGIS (`charging_stations`, `station_connectors`) + a small sync-checkpoint table or job lock in PostgreSQL rather than adding mandatory Redis dependency for directory caching. Reserve Redis (`ResilientRedisClient`) strictly for security/session state where already required.
5. **Deduplication Strategy:**
   - Primary match: `(provider, providerStationId)` (requires adding a unique partial index in a future migration).
   - Secondary collision guard: PostGIS `ST_DWithin` within `75 m` + normalized network/name similarity puts colliding records into a review state rather than silently merging or creating duplicate pins.
6. **Timeout, Retry & Circuit Breaker:** Outbound background worker requests enforce strict `5,000 ms` HTTP timeout (`AbortController`), max `2` jittered retries only on `429`/`502`/`503`/`504` (honoring `Retry-After`), and an in-job circuit breaker stopping the sync batch on consecutive `401`/`403`/`5xx` failures while keeping last-synced PostgreSQL data intact.
7. **Rate-Limit Handling:** Schedule initial country backfill using `ocm-export` / paged `sortby=id_asc` with conservative pacing (>= 1,000 ms between pages), followed by `modifiedsince` delta polls (e.g., every 12–24 hours).
8. **Observability:** Emit structured Pino metrics (`provider`, `fetched`, `accepted`, `quarantined_license`, `quarantined_unmapped_connector`, `deduped`, `failed`) with zero PII or API key leakage.
9. **User-Facing Attribution:** Pass `provenance.sourceName` through `ChargingStationDto` and render explicit CC BY 4.0 / GODL attribution whenever ingested directory records are displayed.

---

## 10. Known Unknowns & Blockers

1. Exact current OCM India POI count and distribution of restrictive vs CC BY 4.0 `DataProvider` licenses inside `countrycode=IN` cannot be observed offline without an active OCM API query.
2. Live OCPI terms, API reliability, pricing, and CPO coverage overlap for **Pulse Energy**, **Ionage**, **Kazam**, **Tata Power**, **Statiq**, **ChargeZone**, and **Jio-bp** remain undocumented publicly and blocked on B2B outreach/NDAs.
3. Database schema lacks a unique `(provider, provider_station_id)` constraint and `StationAvailability` ingestion watermark metadata if needed later (any schema change requires an explicit migration slice).
4. Physical PostGIS testing of spatial ingestion/deduplication queries remains blocked in this environment until a disposable PostGIS instance is run (`SAFARAI_INTEGRATION_DB=1`).

---

## 11. Proposed Implementation Phases

1. **Phase A (License Audit & Offline Sample):** Run a one-time read-only inspection of `ocm-export` / `/v3/poi?countrycode=IN` `DataProvider` license metadata and `data.gov.in` GODL CSV schema to verify clean CC BY 4.0 / GODL row counts and Indian connector coverage.
2. **Phase B (Schema Hardening Migration — Separate Approval):** Add unique partial index on `(provider, provider_station_id)` (plus quarantine/sync checkpoint metadata if desired) via an isolated Prisma migration slice.
3. **Phase C (Static OCM + Optional GODL Ingestion Worker):** Implement `OpenChargeMapAdapter` behind `OPEN_CHARGE_MAP_API_KEY`, enforce CC BY 4.0 `DataProvider` filtering, keep `lastVerifiedAt = null` and `availability = UNKNOWN`, wire UI CC BY 4.0 attribution, and test hermetically with mocked HTTP + unit mappers.
4. **Phase D (B2B OCPI Roaming Integration — Separate Commercial Decision):** Execute commercial NDA/sandbox onboarding with one Indian OCPI roaming hub (Pulse Energy or Ionage) or top CPOs; only after contract verification, populate `StationAvailability` (`FRESH` + bounded `expiresAt`) and add that source to `ConnectorTrustPolicy`.

---

## 12. Explicit Decision on Open Charge Map (`OPEN_CHARGE_MAP_API_KEY`)

**Integrate Open Charge Map ONLY under the Phase C bounded static-ingestion model (`APPROVE WITH LIMITATIONS`):**
- **YES** to using OCM (with `OPEN_CHARGE_MAP_API_KEY`) in a scheduled **offline/background PostGIS directory sync** filtered strictly to reviewed, commercial-safe open-license `DataProvider` records (e.g., OCM user-contributed **CC BY 4.0**) with mandatory attribution.
- **NO** to trusting `opendata=true` blindly without a `DataProvider.License` allowlist, **NO** to calling OCM on user search/route hot paths, **NO** to treating OCM `NumberOfPoints` or `StatusType` as `StationAvailability.state = 'AVAILABLE'`, and **NO** to treating OCM `DateLastVerified` as verified vehicle-connector compatibility (`PRODUCTION_CONNECTOR_TRUST` remains `[]` until verified commercial/operator feeds exist).

---

## 13. Correction Addendum (2026-11-26): OCM Licensing, TomTom India Coverage, & Bounded Ingestion Validation

### 13.1 Open Charge Map Licensing & Metadata Analysis (Corrected)

Official primary references: [OCM API Docs](https://openchargemap.org/site/develop/api), [OCM Terms & Privacy](https://openchargemap.org/site/about/terms), [Creative Commons CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [OCM Reference Data (`referencedata`)](https://api.openchargemap.io/v3/referencedata), and [OCM Export (`ocm-export`)](https://github.com/openchargemap/ocm-export).

1. **User-Contributed Records & Commercial Reuse:**
   - User-contributed OCM POI records (`DataProvider.ID = 1`, *"Open Charge Map Contributors"*) are licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)** (subject to OCM's reserved right in its Terms to substitute an Open Data Commons license if required).
   - **Commercial use is permitted:** CC BY 4.0 explicitly grants commercial reuse, redistribution, and adaptation worldwide provided proper attribution is preserved. Open Charge Map's status as a non-profit project encourages voluntary sponsorship from commercial consumers; it does **not** impose a NonCommercial (`NC`) restriction on CC BY 4.0 user-contributed records.
2. **Third-Party Imported Records & Independent Licenses:**
   - Imported datasets retain the copyright and original license terms of each source provider ([OCM Terms](https://openchargemap.org/site/about/terms)).
3. **API Provider Metadata Flags & `opendata=true` Limitation:**
   - `DataProvider.License`: Free-text string describing the provider's license (not a normalized SPDX machine enum; may be empty, prose, CC BY 4.0, CC BY-SA, ODbL, national Open Government Licence, or proprietary).
   - `DataProvider.IsOpenDataLicensed`: Boolean flag indicating whether OCM considers the provider openly licensed.
   - `DataProvider.IsApprovedImport`: Boolean flag indicating whether imports from that provider have been vetted/approved by OCM.
   - `opendata=true` query parameter: Filters `/v3/poi` to records whose provider carries open-data status (`IsOpenDataLicensed`), **NOT strictly CC BY 4.0**. Relying solely on `opendata=true` could still admit Share-Alike (`CC BY-SA`, `ODbL`) or ambiguously phrased open-data imports that are incompatible with mixing into SafarAI's database.
4. **Visible Attribution Requirement:**
   - CC BY 4.0 requires visible credit naming **Open Charge Map** (plus underlying `DataProvider.Title`, link/license notice where applicable, and indication if modified).
5. **Proposed License Allowlist Strategy (Mandatory Pre-Persistence Gate):**
   - **Explicit Allowlist Only:** Before persisting any OCM record, look up its `DataProvider` from `/v3/referencedata` and accept **only** providers matching:
     - `IsOpenDataLicensed === true`, **AND**
     - `IsApprovedImport === true`, **AND**
     - `DataProvider.ID` / `DataProvider.License` explicitly reviewed and mapped to an approved commercial-permissive allowlist (e.g., canonical **CC BY 4.0**, **CC0**, or verified permissive open-government equivalent with no Share-Alike obligation).
   - **Fail-Closed Default Rejection:** Reject and quarantine any record whose `DataProvider` is missing, has `IsOpenDataLicensed !== true`, has `IsApprovedImport !== true`, has an empty/unknown `DataProvider.License`, or specifies Share-Alike (`ODbL`, `CC BY-SA`) / non-commercial (`CC BY-NC`) terms.
   - **Per-Station Metadata & UI Attribution:** Persist normalized provider identity (`provider = 'open_charge_map'`, `providerStationId`), `sourceName` carrying both OCM and `DataProvider.Title`, and normalized license identifier so API DTOs and frontend station views surface exact attribution.
   - **License Change Handling on Future Syncs:** Sync `/v3/referencedata` **before** every `/v3/poi` or `ocm-export` batch and compare `DataProvider.License`, `IsOpenDataLicensed`, and `IsApprovedImport` hashes against the previous sync manifest. If an existing allowlisted provider transitions away from an approved license (or revokes `IsOpenDataLicensed`/`IsApprovedImport`), halt ingestion for that provider and **quarantine/deactivate** previously ingested records from that `DataProvider` rather than retaining unapproved data.

---

### 13.2 TomTom India Coverage Correction

Based on [TomTom EV Charging Stations Availability API — Market Coverage](https://developer.tomtom.com/ev-charging-stations-availability-api/documentation/product-information/market-coverage) (accessed 2026-11-26):
- **India Static EV Coverage:** Listed as **Supported (`✓`)** (station coordinates, static facility details, connector specs).
- **India Dynamic EV Availability Coverage:** **Not checked / not listed as supported** in TomTom's official coverage matrix. Static coverage must never be represented as live bay availability.
- **Position in Strategy:** Retain TomTom solely as a **deferred (`DEFER`) potential static-data supplement**, conditional on pricing verification, caching/DB-storage license clearance, and empirical India coverage/quality benchmarking.

---

### 13.3 Validation of OCM Metadata & Deletion Semantics

Inspecting documented OCM API behavior ([OCM API Docs](https://openchargemap.org/site/develop/api) & [`ocm-export`](https://github.com/openchargemap/ocm-export)):
- **Identifiable per record:** `DataProviderID` / nested `DataProvider` (`Title`, `License`, `IsOpenDataLicensed`, `IsApprovedImport`) and `SubmissionStatusTypeID` / `SubmissionStatus` (`200` = Submission Published) are documented and queryable via `/v3/referencedata` and `/v3/poi`. Pre-persistence license filtering and attribution preservation are fully supportable.
- **Update tracking:** Incremental delta queries via `modifiedsince=<ISO8601>` + `countrycode=IN` identify newly created and updated records cleanly.
- **Deletion & Delisting Limitation (Documented Gap):**
  - Default `/v3/poi` queries return active/published listings (`SubmissionStatusTypeID = 200`); soft-deleted, rejected, or withdrawn POIs are not documented as guaranteed tombstones inside incremental `modifiedsince` responses, and hard-deleted records emit no API tombstone.
  - Likewise, `ocm-export` snapshots represent point-in-time country exports rather than explicit deletion event streams.
  - **Required Safeguard:** Incremental `modifiedsince` runs must be paired with periodic **full active-ID reconciliation sweeps** (`countrycode=IN` paged with `sortby=id_asc&greaterthanid=...&compact=true` or `ocm-export` ID set diffing) to mark missing or de-published OCM POIs inactive in SafarAI rather than leaving stale deleted stations active indefinitely.

---

### 13.4 Bounded Periodic Ingestion Architecture (Target Workflow — Not Implemented)

1. **Fetch Outside User Requests:** Execute scheduled background jobs (e.g., off-request cron/worker) fetching `/v3/referencedata` first, then `/v3/poi` (`countrycode=IN`, `modifiedsince`, periodic full ID sweep); zero OCM HTTP calls occur on `GET /stations` or routing endpoints.
2. **Validate Provider & License Metadata:** Verify `DataProvider` fields (`ID`, `License`, `IsOpenDataLicensed`, `IsApprovedImport`) against the reviewed commercial-permissive allowlist and verify license continuity against the prior sync snapshot.
3. **Reject Unapproved Records:** Drop/quarantine unallowlisted, unknown-license, Share-Alike (`ODbL` / `CC BY-SA`), `NonCommercial`, or non-published (`SubmissionStatusTypeID !== 200`) POIs before persistence.
4. **Normalize Approved Records:** Parse strictly with Zod; map explicitly verified `ConnectorType` values only; retain `null` for missing power/tariff/quantity; strip unverified live-status assumptions.
5. **Deduplicate Conservatively:** Match first on unique `(provider, providerStationId)`; flag nearby spatial matches (`ST_DWithin` <= 75 m + operator/name similarity) for reconciliation instead of blindly merging distinct stations or overwriting operator rows.
6. **Preserve Provenance:** Record `sourceType = 'OPEN_CHARGE_MAP'`, `sourceName` including OCM + `DataProvider.Title`, normalized license tag, `fetchedAt`, and `sourceUpdatedAt`; keep `lastVerifiedAt = null` unless independently verified under an approved trust policy.
7. **Update Transactionally:** Apply upserts, connector replacements, and reconciliation status updates inside bounded PostgreSQL transactions (`prisma.$transaction`).
8. **Retain Audit Trail:** Record per-run sync logs/manifests (run ID, `DataProvider` license snapshot hash, fetched/accepted/rejected/quarantined/deactivated counts, errors) without secrets or PII.
9. **Never Fabricate Live Availability:** Do **not** infer `StationAvailability.state = 'AVAILABLE'` or `availableCount` from OCM `NumberOfPoints` or `StatusType`; availability remains `UNKNOWN` unless supplied by a separate verified real-time OCPI feed.
10. **Protect Trusted Operator Data:** Enforce strict precedence (`MANUAL_VERIFIED` > `OPERATOR_API` / `OCPI` > `STATION_ADMIN`-managed > `BEE` > `OPEN_CHARGE_MAP` > `USER_REPORTED`) so lower-confidence OCM imports never overwrite higher-trust station or connector records.

---

### 13.5 Revised Recommendation

- **Static / Semi-Static Directory Bootstrap:** **`APPROVE WITH LIMITATIONS`** for bounded periodic **Open Charge Map** ingestion (plus **`data.gov.in` GODL** cross-check), strictly gated by an explicit `DataProvider.License` allowlist (e.g., CC BY 4.0 `DataProvider.ID = 1`, never trusting `opendata=true` blindly), periodic full-ID deletion reconciliation sweeps, mandatory visible attribution, `lastVerifiedAt = null`, and `availability.state = 'UNKNOWN'`.
- **Static Supplement Backup:** **`DEFER`** TomTom EV API strictly as an optional **static** candidate (India dynamic availability is not supported on TomTom's Market Coverage matrix) pending cost, caching, and quality review.
- **Live Availability, Compatibility Verification & Reservations:** **`DEFER`** until a commercial Indian **OCPI roaming hub** (e.g., Pulse Energy / Ionage / Kazam) or direct CPO bilateral OCPI agreement is contracted and sandbox-verified.
