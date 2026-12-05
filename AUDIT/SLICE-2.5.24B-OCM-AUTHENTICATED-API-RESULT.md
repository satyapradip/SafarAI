# SafarAI — Slice 2.5.24B: OCM Authenticated API & India Live-Data Verification Result

**Verification Date / Time:** 2026-11-26 22:07–22:12 IST (`2026-11-26T16:37Z–16:42Z`)  
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)  
**Previous Audits:** [SLICE-2.5.23](file:///e:/SafarAI/AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md), [SLICE-2.5.24](file:///e:/SafarAI/AUDIT/SLICE-2.5.24-OCM-AUTHENTICATED-PREFLIGHT.md), [SLICE-2.5.24C](file:///e:/SafarAI/AUDIT/SLICE-2.5.24C-OCM-KEY-CONFIG-RECHECK.md), [SLICE-2.5.25](file:///e:/SafarAI/AUDIT/SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md), [SLICE-2.5.26](file:///e:/SafarAI/AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md)  
**Scope:** Strictly read-only bounded verification (zero source code, schema, `.env`, DB, Redis, Docker, package, or Git mutations; bounded sample requests only, no full nationwide OCM crawl)  
**Verdict:** **`CONDITIONAL GO`** for bounded static directory architecture (**Option D Staged Hybrid** + **Option A** allowlist-gated OCM static sync), conditional on **Phase B** schema/adapter hardening and explicit license policy on OCM's newly imported `"CC0 by data sharing agreement"` providers (`66`, `67`, `115`, `148`); **`NO-GO`** on using OCM for live bay availability, tariffs, reservations, or verified connector compatibility.

---

## 1. Git Baseline and Preservation Results (`[Directly measured]`)

- **Branch:** `feat/ui-foundation`
- **HEAD:** `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)
- **Staged Index (`git diff --cached --name-status`):** Clean (`0` staged files)
- **Recounted Working Tree Status (`git status --short`):** **`212` entries** (`69` modified `M`, `19` deleted `D`, `124` untracked `??`, matching `SLICE-2.5.24C`'s count and updating only `AUDIT/SLICE-2.5.24B-OCM-AUTHENTICATED-API-RESULT.md` with the authorized live verification results).
- **Preservation:** Zero pre-existing modified, deleted, or untracked user files altered; zero `.env` or source files modified; zero Git write operations performed.

---

## 2. Configuration Verification (`[Directly measured]` — Booleans Only)

Verified using SafarAI's existing compiled backend configuration loader ([backend/dist/config/index.js](file:///e:/SafarAI/backend/dist/config/index.js) from [backend/src/config/index.ts](file:///e:/SafarAI/backend/src/config/index.ts)) inside `e:\SafarAI\backend` without printing keys, hashing/encoding credentials, inspecting `.env`, or dumping environment variables:

- **`CONFIG_LOADER_PARSED: true`**
- **`OCM_KEY_CONFIGURED: true`**
- **`OLA_KEY_CONFIGURED: true`**

---

## 3. Authenticated OCM API Requests & HTTP Results (`[Directly measured]`)

Every request used host `https://api.openchargemap.io` with header `X-API-Key` (never in URLs) and `User-Agent: SafarAI-Slice-2.5.24B-Preflight/1.0`, validated beforehand against [OCM API Docs](https://openchargemap.org/develop/api) & [`fetch-poi-data.js`](https://github.com/openchargemap/ocm-export/blob/main/tools/fetch-poi-data.js):

| Request | Endpoint & Query | HTTP Status | Content-Type | Bytes | Elapsed (ms) | Count / Structure | Edge / Proxy Headers Observed |
|---|---|---|---|---|---|---|---|
| **A (Reference Data)** | `GET /v3/referencedata` | **`200`** (`ok`) | `application/json` | `517,877` | `2,188` | JSON object (`16` keys; `92` `DataProviders`) | `cf-cache-status: DYNAMIC`, `server: cloudflare`, `x-forwarded-host: api-01.openchargemap.io` |
| **B (India Single POI)** | `GET /v3/poi/?countrycode=IN&maxresults=1` | **`200`** (`ok`) | `application/json` | `4,802` | `512` | JSON array (`1` item: `ID 515758`) | Same Cloudflare / `api-01.openchargemap.io` |
| **C (Incremental Since Apr 23)** | `GET /v3/poi/?countrycode=IN&modifiedsince=2026-04-23T00:00:00Z` | **`200`** (`ok`) | `application/json` | `436,249` | `444` | JSON array (`100` items — server default `maxresults` cap) | Same |
| **P1 (Keyset Page 1)** | `GET /v3/poi/?countrycode=IN&sortby=id_asc&greaterthanid=0&maxresults=5&compact=true&verbose=false` | **`200`** (`ok`) | `application/json` | `4,119` | `464` | JSON array (`5` items: `[92771, 92772, 96047, 103603, 103604]`) | Same |
| **P2 (Keyset Page 2)** | `GET /v3/poi/?countrycode=IN&sortby=id_asc&greaterthanid=103604&maxresults=5&compact=true&verbose=false` | **`200`** (`ok`) | `application/json` | `3,997` | `463` | JSON array (`5` items: `[103606, 103607, 103609, 103610, 103611]`) | Same |
| **P3 (Empty Termination)** | `GET /v3/poi/?countrycode=IN&sortby=id_asc&greaterthanid=999999999&maxresults=5&compact=true&verbose=false` | **`200`** (`ok`) | `application/json` | `2` (`[]`) | `486` | JSON array (`0` items) | Same |
| **P4 (`modifiedsince` + `id_asc`)** | `GET /v3/poi/?countrycode=IN&modifiedsince=2026-04-23T00:00:00Z&sortby=id_asc&greaterthanid=0&maxresults=5&compact=true&verbose=false` | **`200`** (`ok`) | `application/json` | `4,791` | `484` | JSON array (`5` old IDs updated post-Apr-23: `149524`..`308897`) | Same |
| **P5 (New IDs > Apr 2026 Max)** | `GET /v3/poi/?countrycode=IN&sortby=id_asc&greaterthanid=485927&maxresults=20` | **`200`** (`ok`) | `application/json` | `88,582` | `442` | JSON array (`20` items: `ID 486925`..`502270`) | Same |

- **`[Directly measured]` Authentication Accepted:** `X-API-Key` succeeded across **`8 / 8` (`100%`)** requests (`HTTP 200`, compared to `HTTP 403` unauthenticated in `SLICE-2.5.23`). Notice OCM did **not** emit explicit numeric `X-RateLimit-*` quota headers in the response.

---

## 4. Sanitized Response Findings (`[Directly measured]`)

- **Reference Data Top-Level Structure (`Request A`):** Contains `ChargerTypes`, `ConnectionTypes` (`43`), `CurrentTypes`, `Countries` (`250`), `DataProviders` (`92`), `Operators` (`1023`), `StatusTypes` (`10`), `SubmissionStatusTypes` (`11`), `UsageTypes` (`8`), `UserCommentTypes`, `CheckinStatusTypes`, `DataTypes`, `MetadataGroups`, `UserProfile`, `ChargePoint`, `UserComment`.
- **POI Response Shape (`Request B` / `Request C` / `P5`):** Returns `31` top-level keys including nested `DataProvider`, `OperatorInfo`, `UsageType`, `StatusType`, `SubmissionStatus`, `AddressInfo` (`Title`, `Town`, `StateOrProvince`, `CountryID`, `Country.ISOCode`, `Latitude`, `Longitude`), `Connections[]` (`ConnectionTypeID`, `ConnectionType.Title`, `PowerKW`, `LevelID`, `Quantity`, `StatusTypeID`), `NumberOfPoints`, `UsageCost`, `ID`, `UUID`, `DataProviderID`, `DataProvidersReference`, `OperatorID`, `OperatorsReference`, `StatusTypeID`, `SubmissionStatusTypeID`, `DateCreated`, `DateLastStatusUpdate`, `DateLastVerified`, `DateLastConfirmed`, `DateLastImported`, and `IsRecentlyVerified` (`UserComments` / `MediaItems` skipped to avoid unnecessary personal details).
- **`compact=true&verbose=false` Behavior (`P1`–`P4`):** Strips expanded reference objects (`DataProvider`, `OperatorInfo`, etc.), reducing payloads from ~`4.4 KB/POI` (`P5` verbose) to ~`0.8 KB/POI` (`P1`/`P2`).

---

## 5. Provider and Licensing Findings (`[Directly measured]`)

### 5.1 Major Live Shift vs April 2026 Registry (`92` vs `49` Global `DataProviders`)
Inspecting all **`92` live `DataProviders`** returned in `Request A`:
- **`56` / `92`** have `IsOpenDataLicensed: true`.
- **`54` / `92`** have `IsApprovedImport: true` (**`54`** have both `true`: **`42`** CC0 / `"Licensed under CC0 by data sharing agreement"`, **`6`** CC BY [`1`, `19`, `24`, `29`, `30`, `32`], **`1`** **`ID 26 Oplaadpalen.nl` `CC BY-NC-SA 3.0`** still inside `IsOpenDataLicensed: true && IsApprovedImport: true`!, and **`5`** varied gov/prose open licences: `ID 2`, `7`, `18`, `25`, `28`).
- **`38` / `92`** have `IsOpenDataLicensed !== true || IsApprovedImport !== true`, including **several unapproved Indian CPO feeds registered in OCM without approval/import yet**: `ID 119` (*Chargex Energy Private Limited*, `CC0`), `ID 127` (*Nexus EV Solutions*, `CC-0`), `ID 128` (*Evolion India*, `CC-0`), `ID 130` (*Tritan EV Dock PVT LTD*, `CC-0`), `ID 131` (*ZEPTO*, `CC-0`), `ID 132` (*Massive Mobility Private Limited*, `CC-0`), and `ID 149` (*evMax.app*, alongside approved `ID 113` *evMax.app*). **`78` / `92`** carry `IsRestrictedEdit: true`.

### 5.2 Live India Provider Mix (`Request C` = 100 Newest Edits Since Apr 23)
**Critical change from April 2026:** Whereas `100%` (`1,872 / 1,872`) of the April 2026 `ocm-export` India snapshot came from `DataProviderID = 1`, **`ID 1` accounts for only `51%` (`51 / 100`) of the newest 100 live India updates**. The remaining **`49%` (`49 / 100`)** come from **four `Automated Import` OCPI/data-sharing providers** whose `DateLastImported` timestamps updated literally on **`2026-11-26`** (`16:16–16:21 UTC`):

| `DataProviderID` | Provider Title | Exact `License` String | `IsOpenDataLicensed` / `IsApprovedImport` / `IsRestrictedEdit` | Count in `Request C` (`100`) | `DateLastImported` (`UTC`) | SafarAI Allowlist Posture |
|---|---|---|---|---|---|---|
| **`1`** | Open Charge Map Contributors | `Licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)` | `true` / `true` / `false` | **`51`** (`51%`) | `null` (`Manual Data Entry`) | **Approved** (with *"Open Charge Map"* CC BY 4.0 attribution) |
| **`66`** | Salzer Electronics Limited | `Licensed under CC0 by data sharing agreement` | `true` / `true` / `true` | **`24`** (`24%`) | `2026-11-26T16:16:28.833Z` | **Requires explicit review** (verifying `CC0` grant scope vs upstream data-sharing terms) |
| **`115`** | EVee Buddy | `Licensed under CC0 by data sharing agreement` | `true` / `true` / `true` | **`22`** (`22%`) | `2026-11-26T16:21:09.45Z` | **Requires explicit review + quality quarantine** (`NumberOfPoints: null`, 3 kW `CHAdeMO` anomalies) |
| **`67`** | ChargeX | `Licensed under CC0 by data sharing agreement` | `true` / `true` / `true` | **`2`** (`2%`) | `2026-11-26T16:16:37.05Z` | **Requires explicit review** |
| **`148`** | FLASH HUB | `Licensed under CC0 by data sharing agreement` | `true` / `true` / `true` | **`1`** (`1%`) | `2026-11-26T16:21:43.813Z` | **Requires explicit review** (`NumberOfPoints: null`) |

*(Note: `ID 66`, `67`, `115`, `148` assert `CC0` via bilateral OCM data-sharing agreement; neither `IsOpenDataLicensed=true` nor `IsApprovedImport=true` is a blanket commercial certificate, so SafarAI should approve provider IDs individually via allowlist rather than auto-trusting `opendata=true`.)*

---

## 6. India Sample Data-Quality Findings (`[Directly measured]`)

Measuring `Request B` (`ID 515758`), all **`100`** newest modified records in `Request C` (`ID 502296..515758`, `2026-08-08` to `2026-11-26`), and the first **`20`** post-April-23 new records (`P5`, `ID 486925..502270`, May–Aug `2026`, all `DataProviderID = 1`):

| Metric | April 2026 Snapshot (`1,872` POIs) | Live `Request C` (`100` Newest Updates) | Live `P5` (`20` Post-Apr-23 New `ID > 485927`) | Engineering Implication |
|---|---|---|---|---|
| **Valid India Bounding Box (`6..38, 68..98`)** | `99.95%` (`1,871 / 1,872`) | **`99.0%` (`99 / 100`)** | `100%` (`20 / 20`, but `4` overlap identically!) | **`1` out-of-India coordinate even inside newest 100 updates** -> mandatory polygon/bounds check |
| **Same-Coordinate / Cross-State Collisions** | Not checked in full export | Observed | **`4 / 20` (`20%`)** (`502267–502270` *MobiLane*) | `4` POIs across **Bengaluru (KA), Ahmedabad (GJ), Chhatrapati Sambhajinagar (MH)** share identical coords (`23.031836753805766, 72.51127232436046`)! |
| **SafarAI-Mappable Connector (`CCS2`/`TYPE2`/`CHADEMO`/`AC_TYPE1`/`GB_T`)** | `89.48%` (`1,675 / 1,872`) | **`62.0%` (`62 / 100`)** (`43` `ConnectionTypeID = 0 Unknown` rows) | **`70.0%` (`14 / 20`)** (`6` `Unknown` / `0`) | **Sharp drop:** `38%` of recent updates lack standard SafarAI connector enums -> must quarantine or keep empty/unmapped safely |
| **Positive `PowerKW > 0`** | `95.67%` (`1,791 / 1,872`) | **`83.0%` (`83 / 100`)** | **`85.0%` (`17 / 20`)** | Missing power stays `null` |
| **Both Mappable Connector AND `PowerKW > 0`** | `88.78%` (`1,662 / 1,872`) | **`61.0%` (`61 / 100`)** | **`70.0%` (`14 / 20`)** | Almost 40% of live delta records would fail SafarAI strict compatibility filters |
| **`NumberOfPoints` (Total Bays)** | `100%` non-null (`1,872 / 1,872`) | **`null` on `EVee Buddy` (`515758`, `514454–59`) & `FLASH HUB` (`515279`)** | `100%` populated (`1..7`) | Automated imports often omit `NumberOfPoints` (`null` -> totalSlots `null` or connector sum only where valid) |
| **`DateLastVerified === DateLastStatusUpdate`** | **`100%` (`1,872 / 1,872`)** | **`100%` (`100 / 100`)** | **`100%` (`20 / 20`)** | `IsRecentlyVerified: true` appeared on `515758` (**`Not Operational`!**) & `502267–70` (**broken duplicate coords!**) -> **never map to `lastVerifiedAt`!** |
| **`DateLastConfirmed` Populated** | `0%` (`0 / 1,872`) | **`0%` (`0 / 100`)** | **`0%` (`0 / 20`)** | Zero independent confirmation timestamps on OCM |
| **Suspect Connector Specs / Home Plugs** | Present | **Observed** | Observed | **`514455–514459` (`EVee Buddy`)** report `CHAdeMO 3 kW Level 2`; **`515432`** is `UsageTypeID = 5`, `3.5 kW Unknown` (*Pandey Nilyam*) |
| **Structured Live Availability / Tariffs / Reservations** | Absent (`58.49%` text `UsageCost`) | Absent (`UsageCostPresent` sparse free text) | Absent | Must stay `availability.state = UNKNOWN`, `tariffPerKwh = null`, `LOCAL_HOLD` only |

---

## 7. Incremental Synchronization Findings (`[Directly measured]` + `[Officially documented]`)

1. **Keyset Pagination Works Deterministically (`[Directly measured]`):** `P1` (`greaterthanid=0&sortby=id_asc&maxresults=5`) -> `[92771, 92772, 96047, 103603, 103604]`, `P2` (`greaterthanid=103604`) -> `[103606, 103607, 103609, 103610, 103611]` (strictly ascending, zero overlap/gap), `P3` (`greaterthanid=999999999`) -> `[]` (`HTTP 200`, `2` bytes).
2. **Default Cap Confirmed at `100` (`[Directly measured]`):** Omitting `maxresults` in `Request C` truncated cleanly at **`100`** newest updates (`515758` down to `502296`, `2026-08-08`–`2026-11-26`), while `P5` (`greaterthanid=485927&maxresults=20`) returned `20` additional new POIs from `486925`..`502270` (`2026-04-25`–`2026-08-08`), confirming **`> 120` India updates/additions since April 23, 2026**.
3. **Incremental Filtering Over Old & New IDs Works (`[Directly measured]`):** `P4` (`modifiedsince=2026-04-23T00:00:00Z&sortby=id_asc&greaterthanid=0&maxresults=5`) returned pre-2026 IDs (`149524`, `195401` modified `2026-11-26T06:10:00Z`, `266276`, `297901`, `308897`), proving `modifiedsince` + `sortby=id_asc` + `greaterthanid` compose cleanly to page updates of any size.
4. **No Transactional Snapshot Isolation (`[Officially documented]` via `ocm-system`):** OCM runs SQL Server behind an asynchronously updated MongoDB API cache (`ocm_mirror`) without multi-request snapshot locks. Mid-scan edits to `ID <= cursor` can be skipped during forward keyset traversal, requiring an overlapping `modifiedsince` catch-up window (`>= 15` minutes before `scanStartedAt`).
5. **No Deletion Tombstones (`[Officially documented]` + `[Inferred]`):** Default `/v3/poi` queries omit withdrawn/deleted entries (`SubmissionStatusTypeID` `1000..1020`/`250`) without emitting tombstone events in `modifiedsince`.
6. **Complete vs Partial Scan Detection (`[Inferred]`):** A full scan is complete **only if** every page returns `HTTP 200` valid JSON array AND terminates on `batch.length === 0` (stopping on `batch.length < maxresults` is unsafe if server caps `maxresults` lower than requested). Any `403`/`429`/`5xx`/timeout aborts reconciliation counters immediately.

---

## 8. Comparison With Previous Audits (`SLICE-2.5.23` & `SLICE-2.5.26`)

- **What Changed (`[Directly measured]`):**
  - Contrary to the frozen April 23, 2026 `ocm-export` repo (`0` commits in ~7 months), **the live OCM REST API (`v3`) IS actively updated in India right up to `2026-11-26`** (`ID 515758`, `195401` updated today, `120+` post-April-23 POIs, plus live automated imports on `2026-11-26` from `EVee Buddy`, `Salzer`, `FLASH HUB`, `ChargeX`).
  - However, **live India data provenance shifted from `100%` `ID 1` (April) to `51%` `ID 1` + `49%` `CC0 by data sharing agreement` automated imports**, AND **raw connector+power completeness in newest entries dropped from `88.78%` down to `61%`** with visible cross-state duplicate-coordinate noise (`MobiLane`) and missing `NumberOfPoints` (`EVee Buddy`/`FLASH HUB`).
- **Impact on [SLICE-2.5.26](file:///e:/SafarAI/AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md):** **Reinforces Option D (Staged Hybrid Architecture) & confirms `ocm-export` should NOT be relied on for refreshes.** Authenticated OCM (`/v3/poi`) works for static baseline seeding/refresh **only** under strict per-`DataProvider` allowlist filtering, coordinate/connector hygiene quarantine, `lastVerifiedAt = null`, and `availability = UNKNOWN`. It still **cannot** supply live occupancy, real numeric tariffs, reservations, or pan-India corridor density on its own.

---

## 9. Updated Architecture Recommendation & Required OCM Sync Design

### Option Evaluation (Keeping Ola Maps Strictly on Directions / Geocoding / Autocomplete / Location UI)
- **Option A — OCM periodic static directory refresh:** **Viable (`Conditional Go`) strictly for static directory population** with explicit `DataProvider` allowlist + data-hygiene filters; must run offline via scheduled background sync, never hot-path.
- **Option B — `ocm-export` public export as optional cold-start seed:** **Fallback/bootstrap only** (frozen `2026-04-23`, missing all post-April automated/manual updates).
- **Option C — Commercial OCPI aggregator (`Pulse Energy` / `Ionage` / `Kazam`):** **Still mandatory** for live bay availability (`StationAvailability`), verified connector compatibility (`ConnectorTrustPolicy`), numeric tariffs, and operator-confirmed `RESERVE_NOW`.
- **Option D — Staged Hybrid (`RECOMMENDED`):** Keep **PostGIS** as discovery source-of-truth and **Ola Maps** strictly for routing/geocoding/autocomplete; prepare **Phase B** schema/adapter boundaries cleanly first, ingest allowlist-gated **OCM `/v3/poi`** statically (`lastVerifiedAt = null`, `availability = UNKNOWN`), and layer **Phase C Commercial OCPI `2.2.1`** for live telemetry.

### Mandatory Design Controls for Any Future OCM Sync (`Slice 2.5.27+`)
1. **Source provenance:** Persist `sourceType = 'OPEN_CHARGE_MAP'`, `sourceName = "Open Charge Map (<DataProvider.Title>)"`, license identifier, `fetchedAt`, and `DateLastStatusUpdate` -> `sourceUpdatedAt`. Never map `DateLastVerified`/`IsRecentlyVerified` to `ChargingStation.lastVerifiedAt`.
2. **Exact licence allowlisting:** Fetch `/v3/referencedata` before every `/v3/poi` run; accept `ID 1` (`CC BY 4.0`) + individually legally approved IDs only after comparing `License`, `IsOpenDataLicensed`, `IsApprovedImport` hashes against prior manifest. Reject `ID 26`, `38`/`54` non-approved, or unreviewed providers automatically (`opendata=true` is insufficient).
3. **Stable provider station identity & composite uniqueness:** Key on `(provider = 'open_charge_map', providerStationId = String(poi.ID))` backed by a DB composite unique constraint / partial index (currently absent in [schema.prisma](file:///e:/SafarAI/backend/prisma/schema.prisma)).
4. **Spatial deduplication:** Before insert/merge, run PostGIS `ST_DWithin` (`<= 75 m`) + fuzzy name/operator checks AND detect **exact identical coordinates across distant cities/states** (`502267–502270` MobiLane failure mode!) into a quarantine table/flag rather than trusting bad pins.
5. **Repeated successful scan requirements & deletion quarantine:** Track `missedFullScans` only on `100%` complete zero-error `countrycode=IN&sortby=id_asc` runs ending with `pois.length === 0`. Require **`>= 2–3` consecutive full scans** + **`7–14` day quarantine window** before transitioning disappeared rows to `OFFLINE`. **Never physically `DELETE`** rows.
6. **Retry, rate-limit & partial-scan handling:** `5s`–`10s` per-request timeout, `>= 250–1000 ms` page spacing, exponential backoff + `Retry-After` on `429`/`5xx`, immediate circuit-breaker abort on consecutive `401`/`403`/`5xx` keeping prior PostGIS rows intact, and explicit `syncStatus = 'PARTIAL' | 'FAILED'` run logs.
7. **Source freshness & monitoring/auditability:** `modifiedsince` anchored at `lastCleanRunStartedAt - 15m`; emit structured metrics (`fetched`, `accepted`, `rejected_license`, `quarantined_coords`, `quarantined_no_mappable_connector`, `dedup_conflict`, `soft_deactivated`, zero PII/secrets).

---

## 10. GO / CONDITIONAL GO / NO-GO Decision, Remaining Blockers & Next Slice

- **Decision:** **`CONDITIONAL GO`** for proceeding into **`Phase B` Schema & Provider Adapter Foundation** (plus future allowlisted OCM `/v3/poi` static sync under mandatory controls above). **`NO-GO`** for treating OCM as a live availability, tariff, reservation, or connector-verification provider.
- **Exact Remaining Blockers:**
  1. **`schema.prisma` Uniqueness & Audit Metadata Missing:** `ChargingStation` lacks composite unique `(provider, providerStationId)` and sync manifest/quarantine columns ([schema.prisma](file:///e:/SafarAI/backend/prisma/schema.prisma)).
  2. **Licence Policy Sign-Off Required on Automated Imports:** Business/legal decision needed on whether Slice 2.5.27 should ingest **`DataProviderID = 1` (`CC BY 4.0`) only** initially, or also approve `ID 66`, `67`, `115`, `148` (`"Licensed under CC0 by data sharing agreement"` — note `ID 115 EVee Buddy` exhibits missing `NumberOfPoints` and `3 kW CHAdeMO` anomalies).
  3. **Live Operational Data Blocker:** Live bays, tariffs, verified connectors, and reservations remain blocked on external **B2B OCPI `2.2.1` commercial onboarding** (`Pulse Energy` / `Ionage` / `Kazam`).
  4. **PostGIS Integration DB:** Local DB migration/PostGIS verification requires `SAFARAI_INTEGRATION_DB=1` with PostgreSQL/PostGIS running.
- **Recommended Next Engineering Slice (Pending Explicit Approval):** **`Slice 2.5.27 — Provider Adapter Port, Prisma `(provider, providerStationId)` Uniqueness Migration & Quarantine Model` (`Phase B`)**, before writing/running OCM ingestion.
- **External Actions Needed From You Before Implementation:**
  1. Confirm allowlist scope for **Phase A/B OCM sync**: strict `ID 1` (`CC BY 4.0`) only vs also permitting `CC0 by data sharing agreement` IDs (`66`, `67`, `115`, `148`).
  2. Authorize **Slice 2.5.27 (`Phase B` schema + adapter foundation)** when ready.
  3. Pursue B2B OCPI sandbox evaluation (`Pulse Energy` / `Ionage` / `Kazam`) out-of-band in parallel for future live telemetry (`Phase C`).

---

## Official Sources & Access Dates (`2026-11-26`)
- Open Charge Map API Documentation (`https://openchargemap.org/develop/api`) and Live REST v3 Endpoints (`/v3/referencedata`, `/v3/poi`) — tested `2026-11-26`.
- Open Charge Map Export Repo (`https://github.com/openchargemap/ocm-export`) & `tools/fetch-poi-data.js` — accessed `2026-11-26`.
- Open Charge Map System Architecture (`https://github.com/openchargemap/ocm-system`, SQL Server + MongoDB `ocm_mirror`) — referenced `2026-11-26`.
- SafarAI Backend Config ([backend/src/config/index.ts](file:///e:/SafarAI/backend/src/config/index.ts)) & Audits ([SLICE-2.5.23](file:///e:/SafarAI/AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md), [SLICE-2.5.26](file:///e:/SafarAI/AUDIT/SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md)) — inspected `2026-11-26`.
