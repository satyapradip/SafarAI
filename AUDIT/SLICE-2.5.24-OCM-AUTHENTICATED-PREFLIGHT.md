# SafarAI — Slice 2.5.24: OCM Authenticated Access & Snapshot-Delta Preflight

**Audit Date / Time:** 2026-11-26 01:25–01:27 IST (`2026-11-25T19:55Z–19:57Z`)  
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1`  
**Previous Audits:** [SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md](file:///e:/SafarAI/AUDIT/SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md), [SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md](file:///e:/SafarAI/AUDIT/SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md)  
**Scope:** Strictly read-only preflight verification (only this audit report created; zero code, schema, `.env`, DB, Redis, Docker, package, or Git mutations)  
**Recommendation:** **NO-GO for Slice 2.5.25 ingestion implementation** until an `OPEN_CHARGE_MAP_API_KEY` is supplied externally and the three live authenticated GET preflight checks succeed (`200 OK`).

---

## 1. Baseline & Working-Tree Verification (`Directly measured`)

- **Current Branch:** `feat/ui-foundation`
- **Current HEAD:** `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)
- **Staged Index (`git diff --cached --name-status`):** Clean (`0` staged files).
- **Pre-Existing Working Tree (`git status --short`):** `206` dirty/untracked entries preserved intact:
  - **Modified (`M`):** `69` files (including `DOCS/*`, `backend/src/api-integration.test.ts`, `backend/src/routes/ev-inputs.test.ts`, `backend/src/services/route.service.ts`, `pnpm-lock.yaml`, and `frontend/*`)
  - **Deleted (`D`):** `19` files (in `frontend/src/components/*`)
  - **Untracked (`??`):** `118` entries (`.firecrawl/`, `.npmrc`, `AUDIT/*`, `DOCS/ENGINEERING/*`, `DOCS/PHASE-*`, and `frontend/*` new files/directories)

---

## 2. Authentication Preflight Result (No Secrets Exposed)

### Runtime Config Check (`Directly measured`)
- Inspected SafarAI's configuration loader ([backend/src/config/index.ts](file:///e:/SafarAI/backend/src/config/index.ts)): it calls `dotenv.config()` and binds `OPEN_CHARGE_MAP_API_KEY` (`z.string().optional().default('')`).
- Executed a read-only check importing `config` inside `@safarai/backend` (`pnpm --filter @safarai/backend exec tsx --input-type=module` evaluating `Boolean(config.OPEN_CHARGE_MAP_API_KEY && config.OPEN_CHARGE_MAP_API_KEY.trim().length > 0)` without reading `.env` or printing any secret):
  - **Result:** `KEY_CONFIGURED: false` (`OPEN_CHARGE_MAP_API_KEY` is empty/unset in the current runtime environment and `backend/.env`).

### Live API Endpoints Status (`Directly measured` unauthenticated vs `Unverified` authenticated)
- **Live authenticated GET requests:** **NOT EXECUTED** (stopped per Section 2 protocol because no key is configured).
- **Prior unauthenticated probes (`SLICE-2.5.23`, `2026-11-26`):** Both `https://api.openchargemap.io/v3/referencedata` and `https://api.openchargemap.io/v3/poi/?countrycode=IN&maxresults=1` returned **HTTP `403`**.
- **Authenticated status for all 3 preflight checks:**
  1. `GET https://api.openchargemap.io/v3/referencedata` — **Unverified** (blocked on `OPEN_CHARGE_MAP_API_KEY`)
  2. `GET https://api.openchargemap.io/v3/poi/?countrycode=IN&maxresults=1` — **Unverified** (blocked on `OPEN_CHARGE_MAP_API_KEY`)
  3. Small `modifiedsince` incremental query — **Unverified** (blocked on `OPEN_CHARGE_MAP_API_KEY`)

### Secure External Setup Required
Provision a registered Open Charge Map API key under **My Apps** (`https://openchargemap.org/site/profile/applications`) and inject `OPEN_CHARGE_MAP_API_KEY` into the backend runtime environment (or local untracked `backend/.env` out-of-band; never paste keys into chat or commit them to Git), then supply requests exclusively via the `X-API-Key` HTTP header (never query-string URL parameters) with a descriptive `User-Agent`.

---

## 3. Current Public Export Snapshot (`https://github.com/openchargemap/ocm-export`)

Metadata queried read-only from the GitHub API on `2026-11-26 01:26 IST` (`Directly measured`, no full dataset re-download):

| Metric | Value Observed (`2026-11-26`) | Comparison vs Slice 2.5.23 |
|---|---|---|
| Export `main` Commit SHA | `8e3bedca48ca94807d96b2f5e7ee02cffe63ae54` | Unchanged |
| Commit Timestamp (`committer.date`) | `2026-04-22T10:59:34Z` (message `"Update"`) | Unchanged |
| Repository `pushed_at` Timestamp | `2026-04-23T06:23:39Z` | **No newer snapshot since April 23, 2026** |
| `data/referencedata.json` Blob SHA / Size | `715fc4b47040bd8dcf6e63dd20fce13073053e46` / `563,770` bytes (Git object) | Unchanged |
| `data/IN` Tree SHA & JSON File Count | `762189add982acded89e42ae97ba0376e12c2ef1` / **`1,872`** (`truncated: false`) | **Unchanged (`1,872` POIs)** |
| Dominant India Provider & License | `1,872 / 1,872` (`100%`) `DataProviderID = 1` (*Open Charge Map Contributors*, `Manual Data Entry`, **CC BY 4.0**, `IsOpenDataLicensed: true`, `IsApprovedImport: true`) | Unchanged (`ID 1` terms/status still support CC BY 4.0 allowlist inclusion) |

### Explicit Timestamp Distinctions (`Officially documented` / `Directly measured`)
- **Repository `pushed_at` (`2026-04-23T06:23:39Z`):** Only indicates when the GitHub mirror script pushed its export commit; **it does not mean any POI was verified on April 23, 2026**.
- **Individual POI `DateLastStatusUpdate`:** Spans `2017-09-10T11:46:00Z` through `2026-04-20T11:07:00Z` across the `1,872` India records (`61.22%` > 180 days old at snapshot export).
- **Source `DateLastVerified`:** Mirrors `DateLastStatusUpdate` (`1,872 / 1,872` byte-identical; `IsRecentlyVerified === true` count `0 / 1,872`), so it reflects edit/status-update history rather than physical field verification.
- **Actual current operational status:** **Unverified / unavailable** (`98.08%` static `StatusTypeID = 50` in snapshot cannot establish live availability or present uptime).

---

## 4. Differences From Slice 2.5.23

1. **Runtime Key Availability Confirmed Missing:** Verified directly through `backend/src/config/index.ts` that `OPEN_CHARGE_MAP_API_KEY` is currently `""` (`KEY_CONFIGURED: false`), formally blocking authenticated endpoint execution.
2. **Export Freshness & Staleness Confirmed via Commit SHA:** Confirmed `ocm-export` `main` (`8e3bedc...`) remains static at `2026-04-23T06:23:39Z` with identical `referencedata.json` and `data/IN` trees (`1,872` POIs), ruling out `ocm-export` as a live ongoing refresh feed (~7 months behind real time as of `2026-11-26`).
3. **Pagination, Consistency & India Boundary Deepening:** Added evidence-backed analysis on OCM non-snapshot cache architecture (`SQL Server` + `MongoDB` `ocm_mirror`), non-sufficiency of the `lat 6..38, lng 68..98` bounding box, and zero-dependency PostGIS polygon design.

---

## 5. Pagination Findings & Evidence

### Verified Official Behavior (`Officially documented` in [ocm-export/README.md](https://github.com/openchargemap/ocm-export/blob/main/README.md) & [tools/fetch-poi-data.js](https://github.com/openchargemap/ocm-export/blob/main/tools/fetch-poi-data.js))
- **`sortby=id_asc` + `greaterthanid` + `maxresults`:** `fetch-poi-data.js` queries `/v3/poi` with `sortby: 'id_asc'`, `maxresults`, `compact: 'true'`, `verbose: 'false'`, `excludecomputed: 'true'`, advancing `greaterthanid = Math.max(...pois.map(poi => poi.ID))` per page with a `100 ms` delay and retrying failed pages (`5` retries, exponential backoff up to `10s`).
- **`countrycode` + `modifiedsince` (`Officially documented` / `Unverified` on live key):** Supported on `/v3/poi` (`countrycode=IN`, ISO 8601 `modifiedsince`), though exact live server caps on `maxresults` per consumer API key remain `Unverified` until preflight runs with `OPEN_CHARGE_MAP_API_KEY`.
- **End-of-Scan Condition:** `fetch-poi-data.js` terminates strictly when `!Array.isArray(pois) || pois.length === 0`. Stopping on `pois.length < maxresults` is **unsafe** if the API enforces a server-side `maxresults` ceiling lower than the client's requested `maxresults`.

### Snapshot Consistency & Concurrency Assessment (`Officially documented` + `Inferred`)
- OCM ([openchargemap/ocm-system](https://github.com/openchargemap/ocm-system)) uses SQL Server as source of truth alongside a MongoDB API read cache (`ocm_mirror`) rebuilt incrementally/periodically (`Refresh Cache`).
- OCM does **not** document transactional snapshot isolation across paginated REST calls. Therefore:
  - Newly created POIs during a forward `id_asc` scan receive higher `ID`s and are read on trailing pages (`Inferred`).
  - Existing POIs with `ID <= cursor` modified mid-scan (or promoted into `countrycode=IN` mid-scan) can be missed by forward keyset cursoring (`Inferred`).
  - `ocm_mirror` updates asynchronously relative to relational writes (`Officially documented`), introducing minor lag between SQL edits and API visibility.

---

## 6. Incremental Refresh Feasibility

- **`modifiedsince` delta refreshes (`Officially documented` / `Unverified` live):** Technically feasible for frequent deltas once authenticated access is verified (`200 OK`), **provided** every incremental query anchors `modifiedsince` strictly with a safety overlap window (`lastSuccessfulWatermark - 15 minutes` or more) before the previous scan/delta start time to absorb clock skew, eventual cache lag (`ocm_mirror`), and in-flight updates.
- **Export repo caveat (`Directly measured`):** Pulling directly from `ocm-export` on GitHub cannot provide recent India updates because `ocm-export` has not pushed since `2026-04-23`.

---

## 7. Deletion & Reconciliation Limitations

- **No deletion tombstones (`Officially documented` / `Inferred`):** Stateless default `/v3/poi` range queries return published/live records (`SubmissionStatusTypeID = 200` / `100`) and do not expose guaranteed tombstones for hard-deleted or delisted POIs (`1000..1020`, `250`) across `modifiedsince`.
- **Feasibility of 2–3 Full Scans + 7–14 Day Quarantine (`Engineering assessment`):**
  - Given India's modest catalog size (`1,872` records -> ~2 pages at `maxresults=1000`, or up to ~20 pages even at `maxresults=100`), full `countrycode=IN` ID reconciliation sweeps are low-cost and technically **implementable and safe** *if and only if*:
    1. Reconciliation counters (`missedFullScans`) update **only** after a **100% completed, zero-error** keyset scan reaching `pois.length === 0`.
    2. Missing records enter quarantine (`>= 2–3` consecutive full-scan misses **and** `7–14` day grace period) before hiding from active discovery (`OFFLINE` / excluded from search), never physically deleting rows (`DELETE`).
    3. Concurrent edits missed during a forward keyset scan are caught by an overlapping `modifiedsince` pass anchored before `scanStartedAt` before finalizing misses.

---

## 8. India Geographic Validation Recommendation

- **Why a bounding box (`lat 6..38, lng 68..98`) is insufficient (`Inferred`):** A rectangular box accepts coordinates inside neighboring countries (Pakistan, China, Nepal, Bhutan, Bangladesh, Myanmar, Sri Lanka) and offshore EEZs/international waters while failing to detect border-adjacent ambiguity.
- **Zero-New-Package Implementation Path (`Directly measured` in repo):**
  - Inspecting [backend/package.json](file:///e:/SafarAI/backend/package.json) and [backend/prisma/schema.prisma](file:///e:/SafarAI/backend/prisma/schema.prisma): SafarAI already enables **PostGIS** (`extensions = [postgis]`), and [geo.ts](file:///e:/SafarAI/backend/src/providers/routing/geo.ts) / [route-geometry.ts](file:///e:/SafarAI/backend/src/domain/routing/route-geometry.ts) implement great-circle distance and spherical geometry without external geo npm packages.
  - **Recommended Strategy (No new npm dependency):**
    1. Store a legally vetted authoritative India administrative `MultiPolygon` boundary in PostgreSQL/PostGIS (`geography(MultiPolygon, 4326)` with GiST index) and evaluate incoming POIs with **PostGIS `ST_Covers` / `ST_Distance`** during ingestion (or pure-TS polygon PIP over a checked-in GeoJSON `MultiPolygon` before DB write if validating pre-SQL). *Note: Verify the chosen India boundary dataset complies with Government of India statutory depiction norms before bundling or shipping it in the repo.*
    2. **Two-stage classification:**
       - **Strict Outside (`ST_Distance > 10 km` outside boundary, e.g., `OCM-301542` in Nigeria):** Quarantine immediately as `OUTSIDE_INDIA_BOUNDARY` (excluded from active India discovery).
       - **Border / Disputed-Region Buffer (`<= 10 km` outside or inside designated disputed/border buffer polygons):** Quarantine as `BORDER_AMBIGUOUS_REVIEW` rather than silently assigning India or discarding valid border-town stations without verification.

---

## 9. Mandatory Data Quality & Trust Boundaries (Preserved)

All imported OCM records must uphold these invariants:
- `lastVerifiedAt = null` unless SafarAI independently verifies station facts (`OCM DateLastVerified === DateLastStatusUpdate` must not be mapped to `lastVerifiedAt`).
- `availability.state = 'UNKNOWN'` (`StationAvailability` never fabricated from `NumberOfPoints`, `StatusTypeID`, comments, check-ins, or import timestamps).
- `PRODUCTION_CONNECTOR_TRUST.trustedSources = []` remains empty/frozen until an operator/feed is independently vetted and approved.
- A POI's presence in OCM or `StatusTypeID = 50` never asserts current real-world operational uptime.
- Store and expose `provider` (`open_charge_map`), `providerStationId`, `DataProvider.ID`, `DataProvider.Title`, normalized `License`, attribution, and `sourceUpdatedAt` (`DateLastStatusUpdate`), preserving the pre-persistence commercial license allowlist (rejecting `CC BY-NC-SA`, Share-Alike, ambiguous prose, and `IsApprovedImport !== true` imports).
- The `1,661` valid India-boxed connector/power-complete figure from `2026-04-23` is strictly a **historical snapshot metric**, never current national coverage or live operational availability.

---

## 10. Explicit GO / NO-GO Recommendation for Slice 2.5.25

**`NO-GO` for implementing OCM ingestion (`Slice 2.5.25`) at this moment.**

**Conditions required to flip to `GO`:**
1. Supply a valid `OPEN_CHARGE_MAP_API_KEY` securely out-of-band and re-run the minimal 3-request authenticated GET preflight (`X-API-Key` header + descriptive `User-Agent`) confirming `200 OK`, schema parity, post-`2026-04-23` `modifiedsince` delta behavior, and server `maxresults` page ceiling.
2. Confirm the India boundary `MultiPolygon` dataset selection & license/depiction compliance.
3. Obtain explicit schema migration approval for unique `(provider, provider_station_id)`, quarantine/sync tracking, and PostGIS boundary storage if stored in DB.

---

## 11. Unresolved Blockers & Required External Action

1. **Missing Runtime `OPEN_CHARGE_MAP_API_KEY` (`Blocking`):** Unauthenticated OCM API returns `403`, and `backend/src/config/index.ts` sees an empty key. **Action needed from you:** register/retrieve your key at https://openchargemap.org/site/profile/applications and place it in local `backend/.env` or shell environment (`OPEN_CHARGE_MAP_API_KEY=...`) **out-of-band** (never paste into chat or commit to Git), then authorize re-running the minimal preflight probe.
2. **Stale Export Mirror (`Informational / Design Constraint`):** `ocm-export` stops at `2026-04-23`, confirming live authenticated `/v3/poi` queries are mandatory for refreshes.
3. **India Boundary Dataset Selection (`Design Prerequisite`):** Select and vet the exact authoritative India boundary polygon before implementing boundary quarantine.

---

## External Sources (Accessed 2026-11-26)
- Open Charge Map API Documentation: https://openchargemap.org/site/develop/api
- Open Charge Map Terms & Licensing: https://openchargemap.org/site/about/terms
- Open Charge Map Export Repository (`pushed_at: 2026-04-23T06:23:39Z`, commit `8e3bedc`): https://github.com/openchargemap/ocm-export
- Open Charge Map Pagination Script (`fetch-poi-data.js`): https://github.com/openchargemap/ocm-export/blob/main/tools/fetch-poi-data.js
- Open Charge Map Core System (`ocm-system`): https://github.com/openchargemap/ocm-system
- Open Charge Map Profile Applications (API Key Management): https://openchargemap.org/site/profile/applications
