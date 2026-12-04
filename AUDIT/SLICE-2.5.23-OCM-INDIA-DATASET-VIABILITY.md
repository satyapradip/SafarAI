# SafarAI — Slice 2.5.23: Open Charge Map (OCM) India Dataset Viability Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Audit Date / Time:** 2026-11-26 01:13–01:17 IST (`2026-11-25T19:43Z–19:47Z`)\
**Snapshot Inspected:** `openchargemap/ocm-export` (`main` branch, `pushed_at: 2026-04-23T06:23:39Z`)\
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1`\
**Previous Audit:** [SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md](<SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md>)\
**Scope:** Read-only dataset investigation (zero source-code, schema, `.env`, secret, DB, Redis, Docker, package, or Git mutations)

---

## 1. API Access Status & Exact Query Methodology

### Live REST API Blocker (Explicitly Reported)
- Unauthenticated probes to `https://api.openchargemap.io/v3/referencedata` and `https://api.openchargemap.io/v3/poi/?countrycode=IN&maxresults=1` returned **HTTP `403`** (both without and with an explicit `User-Agent` header).
- Because reading `.env` or accessing/printing API keys (`OPEN_CHARGE_MAP_API_KEY`) is prohibited in this audit, **live authenticated OCM REST API queries could not execute**. Live post-April-2026 additions/edits and live `maxresults` server throttling could not be measured from the runtime endpoint.

### Primary Public Snapshot Methodology (Measured Data, Not Estimates)
To obtain verifiable empirical counts without guessing or touching secrets:
1. Inspected repository metadata at `https://api.github.com/repos/openchargemap/ocm-export` (`HTTP 200`, `default_branch: "main"`, `pushed_at: "2026-04-23T06:23:39Z"`).
2. Downloaded `https://raw.githubusercontent.com/openchargemap/ocm-export/main/data/referencedata.json` (`HTTP 200`, `563,558` bytes).
3. Listed the complete recursive Git tree for `data/IN` via `https://api.github.com/repos/openchargemap/ocm-export/git/trees/{IN_sha}?recursive=1` (`truncated: false`, `1,872` `.json` files).
4. Fetched and parsed all **`1,872 / 1,872`** (`0` failed) individual India POI JSON files locally in ephemeral scratch storage and inspected [README.md](https://raw.githubusercontent.com/openchargemap/ocm-export/main/README.md) and [tools/fetch-poi-data.js](https://raw.githubusercontent.com/openchargemap/ocm-export/main/tools/fetch-poi-data.js).

> [!IMPORTANT]
> Every count below is **directly measured** on the official `ocm-export` snapshot (`2026-04-23T06:23:39Z`), which is ~7 months older than the audit date (`2026-11-26`). Post-April-2026 India delta counts remain `UNKNOWN` until queried with a live API key.

---

## 2. OCM `DataProvider` Reference Data Inspection (`referencedata.json`)

The `referencedata.json` snapshot defines **`49` global `DataProviders`**:

### 2.1 Flag & License Summary Across All 49 `DataProviders`
| Classification | Count | Provider IDs & Notes | Eligible Under Commercial Allowlist? |
|---|---|---|---|
| `IsOpenDataLicensed: true` & `IsApprovedImport: true` — **Explicit CC BY 4.0 / 3.0 / CC-BY / CC0** | **28** | `1` (OCM Contributors, **CC BY 4.0**, `DateLastImported: null`, Status: `Manual Data Entry`), `19` (NOBIL, `CC BY 4.0`, `2024-02-20`), `24` (AddÉnergie, `CC BY 3.0`, `2019-06-26`), `29` (Bundesnetzagentur.de, `CC-BY 4.0`, `2021-07-12`), `30` (EVIO, `CC-BY`, `2026-04-22`), `32` (Lithuanian Road Admin, `CC BY 4.0`, `2026-04-22`), plus 22 `CC0`/`CC-0` providers (`34–48`, `50`, `52–57`, imports up to `2026-04-22`) | **Yes (Eligible)** |
| `IsOpenDataLicensed: true` & `IsApprovedImport: true` — **Permissive Public/Gov Open License** | **3** | `2` (`afdc.energy.gov`, US DOE/NREL public use, `2025-11-11`), `18` (`UK National Charge Point Registry`, `Open Government Licence v2.0`, `2023-12-07`), `28` (`data.gouv.fr`, `Licence Ouverte`, `2022-08-23`) | **Yes (Subject to gov attribution review)** |
| `IsOpenDataLicensed: true` & `IsApprovedImport: true` — **Non-Commercial / Share-Alike** | **1** | **`26` (`Oplaadpalen.nl`)** — `License: "Licensed under Attribution-NonCommercial-ShareAlike 3.0 : http://creativecommons.org/licenses/by-nc-sa/3.0/"` (`2016-06-04`) | **NO (Rejected — NC + SA)** |
| `IsOpenDataLicensed: true` & `IsApprovedImport: true` — **Ambiguous Prose License** | **2** | `7` (`Mobie.pt`: `"Public Data redistributed by agreement"`, `2023-12-04`), `25` (`ICAEN`: `"General public data"`, `2016-03-03`) | **NO (Rejected by default)** |
| `IsOpenDataLicensed: true` & `IsApprovedImport: false` | **5** | `31` (`SITRONICS PAO`, `CC-0`), `33` (`Gaia Green Tech SLU`, `CC-0`, `2024-06-06`), `51` (`UGV Chargers`, `CC-0`), `59` (`Schouten Energy`, `CC-BY`), **`60` (`Tritan EV Dock PVT LTD`, `CC-0`, `https://tritanev.com/`, India entity, `DateLastImported: null`)** | **NO (Rejected — unapproved import)** |
| `IsOpenDataLicensed: false` | **4** | `15` (`CarStations.com`, `License: null`, `2017-11-04`), `22` (`CHAdeMO.com`, `Not Currently Used/Imported`, `null`), `23` (`ESB eCars`, `null`, `2016-05-29`), `27` (`Place To Plug`, `null`) | **NO (Rejected)** |
| `IsOpenDataLicensed: null` | **6** | `8` (`ev-charging.com`), `13` (`www.uppladdning.nu`, `"Delisted - Data Use Permission Denied"`), `14` (`e-Laad`), `17` (`BlinkNetwork.com`), `20` (`Chargepoint.net`, `"Delisted - Not Used"`), `21` (`RWE Mobility`) — all `License: null` | **NO (Rejected)** |

> **Key empirical finding:** `ID 26 (Oplaadpalen.nl)` proves `IsOpenDataLicensed === true && IsApprovedImport === true` (`opendata=true`) **still returns `CC BY-NC-SA 3.0` (NonCommercial + ShareAlike)** records globally. Additionally, `ID 60 (Tritan EV Dock PVT LTD)` appears in `referencedata.json` as an India-linked `CC-0` provider with `IsApprovedImport: false` (`0` India POIs in the `2026-04-23` snapshot), making per-provider allowlist gating essential before enabling any live OCM sync.

---

## 3. India Dataset (`IN`) Eligibility & Technical Completeness (Measured)

### 3.1 Provider & License Eligibility (`1,872` Total POIs)
- **Total discoverable India POIs (`data/IN`):** **`1,872`** (`SubmissionStatusTypeID = 200` *"Submission Published"* on all `1,872 / 1,872`; unique IDs `92,771` through `485,927`).
- **Provider Breakdown (Kept Separate from License):**
  - `DataProviderID = 1` (*"Open Charge Map Contributors"*, `Status: Manual Data Entry`, `IsOpenDataLicensed: true`, `IsApprovedImport: true`, `DateLastImported: null`): **`1,872 / 1,872` (`100.0%`)**.
  - Records missing provider metadata: **`0` (`0.0%`)**.
  - Other data providers present in `data/IN`: **`0` (`0.0%`)** in this snapshot.
- **License Breakdown (Evaluated Against Commercial Allowlist):**
  - Explicitly recognized license (`CC BY 4.0`): **`1,872 / 1,872` (`100.0%`)**.
  - Eligible under SafarAI's commercial-use CC BY 4.0 allowlist: **`1,872 / 1,872` (`100.0%`)**.
  - Rejected due to unknown, unapproved, or incompatible licenses in this snapshot: **`0` (`0.0%`)**.

### 3.2 Technical Completeness Across the `1,872` India Records
| Metric | Count | % of `1,872` | Audit Notes |
|---|---|---|---|
| Valid numeric `(-90..90, -180..180)` non-zero coordinates | **1,872** | `100.00%` | All POIs have finite `AddressInfo.Latitude` & `Longitude` |
| Coordinates within India geographic bounding box (`lat 6..38, lng 68..98`) | **1,871** | `99.95%` | **1 invalid country/coordinate outlier:** `OCM-301542` (`9.357268, 11.301994`, *"Ero G Electric Charging Station"* — coordinates sit in **Nigeria**, not India) |
| Non-empty `Connections[]` array | **1,872** | `100.00%` | `2,553` total connector rows (`1.36` connectors/POI avg) |
| **SafarAI-mappable connector (`>= 1` connector in `CCS2`, `TYPE2`, `CHADEMO`, `AC_TYPE1`, `GB_T`)** | **1,675** | `89.48%` | `182` POIs (`9.72%`) list **only** `ConnectionTypeID = 0` (`Unknown`); `15` additional POIs use only unmapped sockets (`CEE 3 Pin`, `IEC 60309`, `Type M`, `Blue Commando`, `AS/NZS 3123`) |
| Numeric `PowerKW > 0` on `>= 1` connector | **1,791** | `95.67%` | `81` POIs lack positive kW values |
| **Both SafarAI-mappable connector AND `PowerKW > 0`** | **1,662** | `88.78%` | Effective technically actionable directory yield before bounding-box check (`1,661` inside India box) |
| `NumberOfPoints > 0` (physical bay count) | **1,872** | `100.00%` | Total bay count only — **not** free/available bays |
| `OperatorID` populated | **1,482** | `79.17%` | `390` are `null`; `149` map to `OperatorID = 1` (*"(Unknown Operator)"*) -> only `1,333` (`71.21%`) name a real operator |
| Non-empty `UsageCost` string | **1,095** | `58.49%` | Unstandardized free-text prose (requires parsing or keeping `tariffPerKwh = null`) |
| `UserComments` / check-in entries present | **12** | `0.64%` | Almost zero ongoing crowd check-in feedback (`12` POIs) |

### 3.3 Operator & Connector Type Breakdown (India Snapshot)
- **Connector rows (`2,553` total):**
  - Mappable to SafarAI: `CCS (Type 2)` (`ID 33` -> `CCS2`): `1,701`; `Type 2 (Tethered)` (`1036` -> `TYPE2`): `216`; `Type 2 (Socket Only)` (`25` -> `TYPE2`): `125`; `CHAdeMO` (`2` -> `CHADEMO`): `73`; `GB-T DC` (`1040` -> `GB_T`): `44`; `Type 1 J1772` (`1` -> `AC_TYPE1`): `3`.
  - Unmappable / Unknown: `Unknown` (`0`): `196`; `CEE 3 Pin` (`16`): `134`; `IEC 60309 3-pin` (`34`): `47`; `Type M` (`1043`): `8`; `IEC 60309 5-pin` (`35`): `4`; `Blue Commando` (`4`): `1`; `Three Phase 5-Pin` (`1041`): `1`.
- **Top Named Indian Operators (`OperatorID`):** `ChargeMod (IN)` (`291`), `GO EC (IN)` (`185`), `Tata Power` (`173`), `Zeon Charging` (`171`), `Chargezone (India)` (`145`), `Statiq (IN)` (`124`), `JIO BP Pulse (India)` (`81`), `Relux Electric (India)` (`38`), `Shell Recharge (IN)` (`34`), `EESL (IN)` (`22`). (`390` null + `149` Unknown Operator = `539` unnamed records, `28.79%`).
- **OCM `StatusTypeID` (NOT live operational truth):** `Operational` (`50`): `1,836` (`98.08%`); `Not Operational` (`100`): `16`; `Temporarily Unavailable` (`30`): `14`; `Planned For Future Date` (`150`): `5`; `Partly Operational (Mixed)` (`75`): `1`. Because India has only `12` user check-in records across `1,872` POIs and no live CPO telemetry in OCM, `Operational` reflects **static submission state at last edit**, not live uptime.

---

## 4. Data Freshness & Timestamp Evaluation

### 4.1 What Each OCM Timestamp Represents (Observed Schema & Reality)
Inspecting the union of all top-level JSON keys across all `1,872` India POIs (`DateLastVerified`, `ID`, `UUID`, `DataProviderID`, `OperatorID`, `UsageTypeID`, `AddressInfo`, `Connections`, `NumberOfPoints`, `StatusTypeID`, `DateLastStatusUpdate`, `DateCreated`, `SubmissionStatusTypeID`, `UserComments`, `MediaItems`, `UsageCost`, `GeneralComments`, `OperatorsReference`):

- **`DateLastStatusUpdate` (`1,872 / 1,872`):** UTC timestamp when the POI status or core metadata was last updated in OCM (`2017-09-10T11:46:00Z` to `2026-04-20T11:07:00Z`). Serves as OCM's POI modification timestamp for `modifiedsince` (no separate `DateModified` field exists in POI JSON).
- **`DateLastVerified` (`1,872 / 1,872`):** OCM-computed verification activity timestamp. **Critical observation:** in all **`1,872 / 1,872` (`100%`)** India POIs, `DateLastVerified` is **byte-for-byte identical to `DateLastStatusUpdate`** (`diffVerifiedStatus = 0`), and `IsRecentlyVerified === true` occurred **`0` times** (`0 / 1,872`). This proves `DateLastVerified` is merely mirroring edits/status updates and **must never be mapped to SafarAI's `ChargingStation.lastVerifiedAt`**.
- **`DateLastConfirmed` (`0 / 1,872`):** Documented in OCM schemas for explicit confirmation events, but **completely absent (`0%`)** across all `1,872` India records in the snapshot.
- **`DateLastImported` (`0 / 1,872` on POIs):** Absent from individual POI records; populated only at the `DataProvider` level in `referencedata.json` (`null` for `DataProviderID = 1`, populated for automated bulk import providers).
- **`DateCreated` (`1,872 / 1,872`):** Initial record creation timestamp (`2017-09-10T11:39:00Z` to `2026-04-17T11:06:00Z`).

### 4.2 Measured Age Distribution (`DateLastStatusUpdate` == `DateLastVerified`)
| Age Bucket | Relative to Snapshot Export (`2026-04-23T06:23:39Z`) | Relative to Audit Date (`2026-11-26 IST`) |
|---|---|---|
| `<= 30 days` | **73** (`3.90%`) | `0` (snapshot is ~217 days old; `UNKNOWN` on live API) |
| `31 – 90 days` | **578** (`30.88%`) | `0` |
| `91 – 180 days` | **75** (`4.01%`) | `0` |
| `181 – 365 days` | **447** (`23.88%`) | **702** (`37.50%`) |
| `> 365 days` | **699** (`37.34%`) | **1,170** (`62.50%`) |

Even **at the snapshot's own creation date (`2026-04-23`)**, **`61.22%` (`1,146 / 1,872`)** of India records had not been updated or verified in over **180 days**, and **`37.34%` (`699 / 1,872`)** were over **1 year old**.

---

## 5. Pagination, Concurrent Edits & Missing-Record Policy Evaluation

Inspecting [ocm-export/README.md](https://raw.githubusercontent.com/openchargemap/ocm-export/main/README.md) and [tools/fetch-poi-data.js](https://raw.githubusercontent.com/openchargemap/ocm-export/main/tools/fetch-poi-data.js):
- **Documented Pagination Pattern (`fetch-poi-data.js`):** Calls `/v3/poi` with `sortby=id_asc`, `maxresults`, `compact=true`, `verbose=false`, advancing `greaterthanid = Math.max(...batch.map(p => p.ID))` per page until returning an empty array (`pois.length === 0`).
- **`opendata` Parameter:** Adding `opendata=true` filters at OCM's backend (`IsOpenDataLicensed`), which still passes `ID 26` (`CC BY-NC-SA 3.0`) and prose-licensed providers—so `opendata=true` is at best a coarse server pre-filter, **never** a substitute for client-side `DataProvider.ID` + `License` allowlist enforcement.
- **Full India Scan Truncation Prevention:** For ~1,872–5,000 India POIs (`countrycode=IN`), keyset pagination with `sortby=id_asc&greaterthanid=<lastMaxId>&maxresults=1000` avoids silent truncation **only if** pagination loops until `batch.length === 0` (never stopping on `batch.length < maxresults`, because the server may enforce a smaller per-page cap than requested).
- **Concurrent Modifications Limitation:**
  - New POIs receive monotonically higher `ID`s and are caught on later pages of the `id_asc` scan.
  - Existing POIs with `ID <= cursor` edited during the scan (e.g., `countrycode` fixed or connector added) are skipped by forward `greaterthanid` keyset traversal—requiring a post-scan `modifiedsince` overlap query anchored before `scanStartedAt` (e.g., `scanStartedAt - 15 minutes`).
  - **Deletions & Delistings (`SubmissionStatusTypeID` `1000..1020`, `250`, or hard deletes):** Default `/v3/poi` queries return live submissions (`200`, `100`) and do **not** emit documented deletion tombstones on `modifiedsince`.
- **Safe Missing-Record Policy (No Physical Deletes):**
  1. Only run reconciliation after a **100% completed**, error-free full `countrycode=IN` keyset scan (`pois.length === 0` reached cleanly). Partial/errored scans **must never** trigger missing-record updates.
  2. Never run `DELETE` on `charging_stations` (preserves user reviews, trip references, and local `ChargingSession` holds).
  3. Record `missedFullScans` metadata; require **>= 2–3 consecutive completed full scans** missing an ID **plus a 7–14 day grace window** before moving an OCM-sourced station out of active search (quarantine / `OFFLINE` status rather than row deletion), and reset immediately if the ID returns in a subsequent `modifiedsince` or full sweep.

---

## 6. Limitations, Unknowns & India Coverage Reality

1. **Small National Coverage Fraction:** `1,871` valid India-boxed OCM POIs represent a **small community subset** compared to India's `27,737`–`52,718` reported national public/semi-public chargers cited in government/industry disclosures (~3.5%–6.8% range), skewed toward major CPOs (`ChargeMod`, `GO EC`, `Tata Power`, `Zeon`, `ChargeZone`, `Statiq`, `Jio-bp`) and sparse along many regional corridors.
2. **7-Month Snapshot Blind Spot:** Post-April-2026 OCM additions (or whether `DataProviderID = 60` *"Tritan EV Dock PVT LTD"* gained `IsApprovedImport = true` + live India rows) are **`UNKNOWN`** without a live API key check.
3. **Zero Live Operational Truth:** `DateLastVerified` mirrors `DateLastStatusUpdate`, `DateLastConfirmed` is `0%`, check-in comments cover `< 1%` (`12 / 1,872`), and `61.22%` of records were >180 days old at snapshot time.
4. **Data Hygiene Guards Needed:** Requires strict India bounding-box validation (caught Nigeria outlier `OCM-301542` tagged `IN`), allowlist connector mapping (`89.48%` usable, quarantining `182` connector-unknown POIs), and leaving `tariffPerKwh = null` on unstructured free-text `UsageCost`.

---

## 7. Final Recommendation

**Verdict: `APPROVE WITH LIMITATIONS` (Conditional on 1 Live Preflight Check Before Implementation)**

- **Proceed with OCM ONLY as a bounded static/semi-static CC BY 4.0 starter catalog** (do **not** rely on OCM as SafarAI's long-term sole India station source, and **never** use it for live availability or connector compatibility verification):
  - **Eligible legally:** `100%` of measured India snapshot records (`1,872 / 1,872`) come from `DataProviderID = 1` (**CC BY 4.0**, commercially reusable with mandatory **Open Charge Map** attribution), enforceable via an explicit client-side allowlist (not `opendata=true` alone).
  - **Usable technically (with filters):** `1,661` records (`88.7%`) have valid India-boxed coordinates, >= 1 SafarAI-mappable connector, and positive `PowerKW`.
  - **Mandatory SafarAI Invariants:** Keep `lastVerifiedAt = null`, keep `availability.state = 'UNKNOWN'`, keep `PRODUCTION_CONNECTOR_TRUST.trustedSources = []`, enforce bounding-box + connector allowlist validation, retain OCM CC BY 4.0 attribution, and reconcile deletions via multi-scan grace periods without physical deletes.
- **Required Preflight Step Before Phase C Coding:** Run one read-only live verification using the configured `OPEN_CHARGE_MAP_API_KEY` against `/v3/referencedata` and `/v3/poi/?countrycode=IN&modifiedsince=2026-04-23T00:00:00Z` to measure post-April-2026 delta volume and confirm no new restrictive India `DataProvider` imports bypass the allowlist.
