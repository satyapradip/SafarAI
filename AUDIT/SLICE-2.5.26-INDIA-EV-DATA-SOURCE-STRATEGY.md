# SafarAI — Slice 2.5.26: India EV Charging Data Source Strategy Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Audit Date / Time:** 2026-11-26 21:30–21:45 IST (`2026-11-26T16:00Z–16:15Z`)\
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)\
**Scope:** Strictly read-only research and architecture analysis (zero source-code, schema, `.env`, database, Redis, Docker, WSL, package, provider-registration, or Git mutations)\
**Deliverable Classification Standard:** Every finding is explicitly tagged as **`[Directly measured]`**, **`[Officially documented]`**, **`[Inferred]`**, or **`[Unverified]`**.

---

## 1. Baseline and Git Safety Verification

- **`[Directly measured]` Branch:** `feat/ui-foundation`
- **`[Directly measured]` HEAD:** `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)
- **`[Directly measured]` Staged Index (`git diff --cached --name-status`):** Clean (`0` staged files)
- **`[Directly measured]` Working Tree Status Before Report Creation (`git status --short`):** **`209` pre-existing dirty/untracked entries** (`69` modified `M`, `19` deleted `D`, `121` untracked `??`).
  - *Reconciliation vs Slice 2.5.25 (`208` entries):* The `+1` untracked entry is [SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md](<SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md>), created in Slice 2.5.25. All pre-existing files remain completely untouched.
- **`[Directly measured]` Safety Compliance:** Zero files modified, staged, committed, pushed, reset, stashed, or cleaned; zero `.env`, database, Redis, Docker, or WSL commands executed.

---

## 2. Government Data Findings

### 2.1 `data.gov.in` (Open Government Data Platform India)

| Dimension | Verification & Evidence (Accessed `2026-11-26`) | Tag |
|---|---|---|
| **Portal & API Docs** | `https://www.data.gov.in/` and `https://www.data.gov.in/apis` (`1,121,706` bytes) returned `HTTP 200`. Note: `https://www.data.gov.in/government-open-data-license-india` returned SPA `"Page Not Found"` content inside a `200` shell, whereas the gazetted license PDF at `https://www.data.gov.in/sites/default/files/Gazette_Notification_OGDL.pdf` returned `HTTP 200` (`application/pdf`, `1,165,344` bytes). | `[Directly measured]` |
| **Catalog Search Results (`dmspublic/v1/resources`)** | Querying `filters[ministry_department]=Bureau of Energy Efficiency` returned **`0` rows**. Title queries returned: `"Charging Stations"` (`48` hits), `"EV Charger"` (`19` total / `15` hits), `"EV Charging Station"` (`169` total / `18` sampled), `"e-Vehicle Charging"` (`757` total / `3` hits), `"Charging Point"` (`77` total / `37` hits). Unfiltered `keyword=` calls fell back to the global catalog (`358,271` total rows), while `https://api.data.gov.in/resource/590a1b19-...` returned `HTTP 400 {"error":"Authorization field missing"}`. | `[Directly measured]` |
| **Exact Dataset Nature (Aggregate vs Station-Level)** | **All national EV charging hits returned on `data.gov.in` are `Rajya Sabha` Parliamentary Q&A State/UT/Highway aggregate count tables** (`761`–`1,858` bytes CSVs), **NOT station-level coordinates**: e.g. *"State/UT-wise Number of Electric Vehicle (EV) Public Charging Stations (PCS) Installed and Operationalised (in numbers) by Oil Marketing Companies (OMCs) as on 01-03-2026"* (`uuid: 590a1b19-e192-456a-9f06-9caf26fab523`, `RS_Session_270_AU_3910_1.csv`, `1,858` bytes); *"State/UT-wise Number of Public Charging Stations Installed as per Data Available with Bureau of Energy Efficiency (BEE) Across the Country as on 28-03-2025"* (`uuid: abe5a687-6f13-442f-8462-c02690fd613a`, `RS_Session_270_AU_3757_A.csv`, `761` bytes); *"State/UT-wise Total Number of Electric Vehicle Charging Stations Installed (as on 04 February 2026)"* (`uuid: 4d8ed14d-a271-443d-b91f-bfad4584b238`, `RS_Session_270_AU_585_A_to_B_i.csv`, `785` bytes). | `[Directly measured]` |
| **Lone City-Level Dataset Observed** | Only **1** sub-state EV charger dataset appeared across inspected `data.gov.in` search sets: *"Smart City EV Charger: Thiruvananthapuram  2021"* (`uuid: 7eca440f-5f58-4cc2-9e16-9c3af11fffa4`, publisher: `Ministry of Housing and Urban Affairs / Smart Cities Mission / Kerala / Tiruvanantapuram`, `catalog_title: "Transportation: Thiruvananthapuram"`, `file_size: 728` bytes CSV, created/changed Jan–Feb `2022`). Direct non-browser `fetch` to its `.csv` file URL returned **`HTTP 403`**. | `[Directly measured]` |
| **Third-Party Catalog Discrepancy (`dataful.in` warning)** | Third-party commercial data portal `dataful.in` lists a dataset titled *"State, District, City and Location wise Electric Vehicle (EV) Public Charging Stations in India"* (CSV/XLSX/Parquet, attributing MoP/BEE fields such as `latitude`, `longitude`, `chargers_type`, `charger_rating`), which is frequently conflated with `data.gov.in` in web blogs. On `2026-11-26`, direct `data.gov.in` DMS queries found **no downloadable national coordinate-level BEE station dataset**, and Dataful's Terms of Use prohibit downloading/selling or republishing paid Dataful datasets onto other platforms. | `[Directly measured]` + `[Officially documented]` |
| **Available Fields & Record Count** | National `data.gov.in` tables contain **State/UT/Highway aggregate counts only** (`0` station coordinates, `0` connectors, `0` stations). Thiruvananthapuram `2021` (`728` bytes total) covers a handful of legacy 2021 chargers in a single city. Direct CSV download returned `403` to automated `User-Agent`, leaving exact column headers of the `728`-byte file unseen here. | `[Directly measured]` + `[Unverified]` |
| **API Auth & Usage Limits** | `api.data.gov.in` rejects unauthenticated calls (`HTTP 400: Authorization field missing`) and requires a registered `api-key` parameter. Community/developer references cite ~`10,000 requests/day` default keys with per-resource pagination caps (`limit`/`offset`); exact SLA and bulk ceiling per resource are governed per dataset API tab on `data.gov.in`. | `[Directly measured]` (auth rejection) + `[Unverified]` (official current numeric quota) |
| **Update Frequency** | Ad-hoc (`Rajya Sabha` session uploads around Parliamentary questions; municipal `2021` dataset last modified Feb `2022`). No guaranteed refresh SLA. | `[Directly measured]` + `[Inferred]` |
| **License, Commercial Use, Attribution & DB Persistence** | Published under the **Government Open Data License – India (GODL-India)** (`Gazette_Notification_OGDL.pdf`, notified by MeitY on `2017-02-13`): grants worldwide, royalty-free, irrevocable commercial and non-commercial reuse, adaptation, redistribution, and permanent database storage provided mandatory attribution to the Government publisher & OGD India is maintained ("as-is", no warranty). | `[Officially documented]` |

### 2.2 Other Government, State & Public-Sector Sources

| Source | Official Documentation & Station-Level Path (`2026-11-26`) | Viability for SafarAI | Tag |
|---|---|---|---|
| **Delhi Government Open EV Database (`https://ev.delhi.gov.in/openev`)** | Mandated under Clause 6.4.2 of the Delhi EV Policy: CPOs in NCT of Delhi must feed static & dynamic data into Switch Delhi's Open Database, with web-form API key requests (~48h departmental approval cited for Delhi transport integration). **`[Directly measured]` Critical Blocker:** On `2026-11-26`, direct HTTPS GET to both `https://ev.delhi.gov.in/` and `https://ev.delhi.gov.in/openev` **failed TLS verification (`Error: certificate has expired`)**. Limited strictly to Delhi NCT; terms of permanent nationwide/commercial PostgreSQL redistribution and live uptime guarantees are **`[Unverified]`**. | **Not viable as national backbone / blocked by expired TLS & Delhi-only geography.** Even after Delhi fixes TLS, it cannot serve corridors outside NCT. | `[Officially documented]` + `[Directly measured]` + `[Unverified]` |
| **NITI Aayog E-Amrit (`https://e-amrit.niti.gov.in/`)** | Features an interactive EV charging map UI powered by internal backend endpoints (e.g., `/getChargingStation` cited in GitHub scrapers). **`[Directly measured]`** On `2026-11-26`, `https://e-amrit.niti.gov.in/` aborted at `8,000ms` timeout. **No documented public third-party API or open-data station feed license** exists; third-party scrapers on GitHub are unsanctioned. | **Unsuitable / Rejected** (undocumented internal endpoint scraping + network timeout). | `[Directly measured]` + `[Inferred]` |
| **BESCOM EV Mithra (Karnataka)** | Karnataka SNA consumer app and WhatsApp charger locator (built with Pulse Energy backend). Consumes OCPP/OCPI internally; exposes **no public developer API** or downloadable station registry for third-party apps. | **Unavailable directly** (third-party apps must license via OCPI partners like Pulse Energy, not BESCOM app). | `[Officially documented]` + `[Inferred]` |
| **KSEB / ANERT (Kerala)** | State nodal infrastructure + central monitoring apps (ElectreeFi/local utility backends); no documented public third-party developer REST/OCPI portal. Only the legacy 2021 Thiruvananthapuram Smart City CSV (`728` bytes) appeared on `data.gov.in`. | **Unavailable directly** at scale. | `[Officially documented]` + `[Directly measured]` |
| **PSU OMCs (IOCL, BPCL, HPCL) & EESL / CESL** | Appears on `data.gov.in` exclusively as **state-wise numeric counts** in Rajya Sabha replies (`590a1b19-...`, `aec86798-...`). No public developer API or open station-level download portal exists; partner integrations occur bilaterally or via roaming platforms (e.g., Statiq/OCPI partners). | **Unavailable directly** (`Rajya Sabha` aggregate counts only). | `[Directly measured]` + `[Unverified]` |

**Summary of Section 2 (`Government / Open Data`):** There is **currently no reliable, machine-readable, nationwide, station-level official Indian government REST API or downloadable GODL station feed on `data.gov.in` or state portals**.

---

## 3. BEE and EV Yatra Findings

- **`[Directly measured]` Endpoint Probes (`2026-11-26`):**
  - `https://beeindia.gov.in/` returned `HTTP 200`.
  - `https://beeindia.gov.in/en/programmes/electric-mobility` returned `HTTP 404`.
  - `https://evyatra.beeindia.gov.in/` failed with **`Connect Timeout Error`** (`180.149.246.11:443`, `10000ms` timeout).
- **`[Officially documented]` Role & Features:** Under Ministry of Power guidelines, the Bureau of Energy Efficiency (BEE) acts as the Central Nodal Agency operating the **EV Yatra** portal and Android/iOS mobile app as India's national CPO registration hub and consumer charger locator (tracking coordinates, charger types/ratings, prevailing tariffs, and slot availability/booking inside the EV Yatra app).
- **`[Officially documented]` + `[Inferred]` Developer API & Reusability:**
  - **No publicly documented third-party developer REST or OCPI API** exists on `beeindia.gov.in` or `evyatra.beeindia.gov.in` (no API keys page, Swagger/OpenAPI spec, OCPI credentials onboarding docs, or open bulk station CSV license).
  - Unauthenticated scraping or probing undocumented internal web/app endpoints is **strictly rejected** under SafarAI engineering and legal compliance rules.
  - Programmatic location-level access would require direct formal institutional onboarding / MoU with BEE (availability, licensing, and technical feasibility **`[Unverified]`**).

---

## 4. OCM Public Export Reassessment

### 4.1 Public GitHub Snapshot (`https://github.com/openchargemap/ocm-export`)

- **`[Directly measured]` Snapshot Currency (`2026-11-26 21:31 IST`):**
  - Latest commit SHA: `8e3bedca48ca94807d96b2f5e7ee02cffe63ae54`
  - `commit_date`: `2026-04-22T10:59:34Z`
  - `pushed_at`: `2026-04-23T06:23:39Z`
  - **Age on `2026-11-26`:** **~217 days (~7 months) stale** with zero commits since April 23, 2026.
- **`[Directly measured]` Download Without API Key:** GitHub `git/trees` and `raw.githubusercontent.com` download **`100%` keylessly** without `OPEN_CHARGE_MAP_API_KEY`.
- **`[Directly measured]` India Dataset Size & Quality (from audited `data/IN` snapshot in [SLICE-2.5.23](<SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md>)):**
  - Total files: **`1,872`** (`SubmissionStatusTypeID = 200`).
  - Geographic validity: **`1,871`** inside India bounding box (`lat 6..38, lng 68..98`); **`1` outlier (`OCM-301542`) sits in Nigeria**.
  - Provider & license metadata: **`1,872 / 1,872` (`100%`)** carry `DataProviderID = 1` (*"Open Charge Map Contributors"*, **`CC BY 4.0`**). Across the full `referencedata.json` (`49` global providers), **`ID 26` (`Oplaadpalen.nl`) carries `CC BY-NC-SA 3.0`** despite having `IsOpenDataLicensed = true` and `IsApprovedImport = true`, and **`ID 60` (`Tritan EV Dock PVT LTD`, India URL)** exists with `IsApprovedImport = false` (`0` rows in `data/IN`).
  - Technical completeness: **`1,675` (`89.48%`)** have >= 1 SafarAI-mappable connector (`CCS2`, `TYPE2`, `CHADEMO`, `AC_TYPE1`, `GB_T`); **`1,791` (`95.67%`)** have `PowerKW > 0`; **`1,662` (`88.78%`)** have both (**`1,661`** inside India geo box). **`1,333` (`71.21%`)** name a real operator (`ChargeMod`, `GO EC`, `Tata Power`, `Zeon`, `ChargeZone`, `Statiq`, `Jio-bp`, `Relux`, `Shell`, `EESL`). **`1,095` (`58.49%`)** contain free-text unstandardized `UsageCost`. Only **`12` (`0.64%`)** contain check-in comments.
  - Timestamp pathology: In **`1,872 / 1,872` (`100%`)**, `DateLastVerified === DateLastStatusUpdate`, `DateLastConfirmed` is **`0 / 1,872`**, and `61.22%` were already >180 days untouched on `2026-04-23` (**`100%`** >180 days untouched relative to `2026-11-26`).
- **`[Directly measured]` + `[Inferred]` Dependable Periodic Refresh & Production Suitability:**
  - Because `openchargemap/ocm-export` stopped updating on **`2026-04-23`**, it **cannot provide dependable periodic refreshes**.
  - `1,871` POIs is a **small fraction** (~3.5%–7%) of India's public charging network reported in 2025–2026 Parliamentary/ministry totals (~27,737–52,718 stations).
  - **Public-Export-Only Verdict:** **Viable ONLY as an optional bounded cold-start / starter seed** (`~1,661` valid India-boxed stations, CC BY 4.0 attributable, zero API-key dependency) while explicitly displaying static/community caveats and `UNKNOWN` live availability. **Not suitable as a sole long-term production India directory** due to frozen freshness and small coverage.

### 4.2 Authenticated OCM REST API (`https://api.openchargemap.io/v3`)

- **`[Directly measured]` Current Status:** Live unauthenticated calls (`/v3/referencedata`, `/v3/poi`) return **`HTTP 403`**. In Slice 2.5.24A (SLICE-2.5.24A-OCM-AUTH-RESULT.md), **`KEY_CONFIGURED: false`** was measured via SafarAI's config module; live `/v3/referencedata` and post-April-2026 `modifiedsince` deltas remain **`[Unverified]`**. *(Note: We do NOT ask the user to configure `OPEN_CHARGE_MAP_API_KEY` during this audit.)*
- **`[Officially documented]` Capabilities & License Rules:** Free API key obtained via registered OCM user app (`openchargemap.org/develop/api`), supporting incremental `modifiedsince`, `sortby=id_asc&greaterthanid=...`, and `compact=true`. No fixed paid enterprise SLA (`fair-use` non-profit shared infrastructure). **Strict per-provider license allowlist is mandatory** (`opendata=true` is insufficient because it admits `CC BY-NC-SA` / prose terms), and deletion tombstones are not emitted reliably on `modifiedsince`.

---

## 5. Commercial Provider Comparison

Every capability classification strictly distinguishes **`[Publicly documented]`**, **`[Requires partner onboarding]`**, **`[Requires commercial agreement]`**, and **`[Unverified]` / `Unknown`**. Official websites were probed read-only via HTTP GET on `2026-11-26` (zero forms submitted).

| Provider / Aggregator | Role in India | Documented Dev API? | OCPI Support & Version | 3rd-Party Access / Public Sandbox | Station Locations & Connectors | Live Availability, Tariffs & Reservations | Commercial Onboarding, Pricing & Coverage |
|---|---|---|---|---|---|---|---|
| **Ionage** (`https://www.ionage.in/`, `/products/developer-tools`, `/nexus-pricing`) | CPMS + OCPI Roaming Hub & Discovery API | **`[Directly measured]` Yes** (`Discovery API`, `Developer APIs & Webhooks`, `SDK For Business (Closed Beta)`) | **`[Directly measured]` Yes — OCPI `2.2.1`** (`Token A (raw)`, `Versions`, `Locations`, `EVSE`, `Tariffs`) | **Public Sandbox: No** (`Book Demo` / `Contact Sales`; SDK in `Closed Beta`). Requires **partner onboarding / commercial agreement**. | **`[Directly measured]` Yes** (`Locations`, `EVSE`, connector types, amenities) — behind **Enterprise** plan / Discovery API approval. | **`[Directly measured]` Yes** (`Live Charger Availability`, `Tariffs`, `Start, stop & reserve session APIs`, webhooks — listed under `Developer APIs & Webhooks` in Enterprise tier / Discovery API). Actual field SLA **`[Unverified]`**. | **Pricing (`[Directly measured]`):** CPO `Starter` = `₹0/yr + ₹1.5/kWh` (no API/OCPI); `Business` = *"Flexible Pricing"* (adds OCPI roaming pre-integrated eMSPs); `Enterprise` = *"Custom Pricing"* (adds `Developer APIs & Webhooks` + custom eMSPs). Consumer app/API eMSP partner pricing & exact active CPO count **`Unknown`** (*claims "10+ leading CPOs"* on dev page). |
| **Kazam** (`https://kazam.energy/`, `/products/roaming`) | Open CPMS + OCPI / UEI eRoaming Platform | **`[Directly measured]` Partner API docs** (Postman/CMS APIs referenced externally; public self-serve Swagger absent) | **`[Directly measured]` Yes — OCPI `2.2.1`** + **Unified Energy Interface (`UEI`)** | **Public Sandbox: No** (*Get in Touch / Become a Partner*). Requires **commercial agreement**. *(Offers CPO charger simulator internally).* | **`[Directly measured]` Yes** (Discovery across partner networks via OCPI/UEI). | **`[Directly measured]` Live availability & Tariffs** (`per kWh`, `per hr/min`, ToD, flat) + **remote start/stop**. **`Reservation`**: **`Unknown`** for 3rd-party eMSPs. | **Pricing:** Custom SaaS / quote-dependent (**`Unknown`** for eMSP data consumers). **Coverage (`[Directly measured]` claim):** *"15+ CPOs and roaming networks"* + *"Scales to 100k+ concurrent chargers"* (actual live public DC/AC station count **`[Unverified]`**). |
| **Pulse Energy** (`https://pulseenergy.io/`, `/ev-charging-api`) | Multi-CPO Virtual Network, OCPP & OCPI Hub | **`[Officially documented]` Yes** (`EV Charging API`: REST, GraphQL, Webhooks; JS/Python/Java SDKs; note HTTP GET on `/` and `/ev-charging-api` returned `200`, `4,663`-byte SPA shell) | **`[Officially documented]` Yes — OCPI `2.2.1+`** & UEI alliance participant | **Public Sandbox: Partner-gated** (sandbox creds provisioned upon developer/partner approval; no anonymous keys). | **`[Officially documented]` Yes** (Station locations, power output, connector types). | **`[Officially documented]` Claimed** live status, webhooks, fault codes, remote start/stop, tariff exchange. **`Reservation`:** **`Unknown`**; actual latency/accuracy **`[Unverified]`**. | **Pricing:** `< 5` chargers OCPP CPO tier free (`₹0`); **aggregator / consumer EV Charging API pricing is custom quote-based (`Unknown`)**. Broad Indian aggregator claims (backed BESCOM EV Mithra); exact verified live bay count **`[Unverified]`**. |
| **Numocity** (`https://www.numocity.com/`) | Enterprise CPMS & Roaming Hub (powers OEM hubs e.g. Charge my Audi) | **`[Officially documented]` Enterprise API integration** (no open self-serve docs on `/`; HTTP `200`) | **`[Officially documented]` Yes (OCPI)** — exact minor version (`2.1.1`/`2.2.1`) not verified on `/` | **Requires commercial agreement** (Enterprise B2B sales; zero public sandbox). | **`Requires commercial agreement`** (`Locations`). | **`Requires commercial agreement`** (live status, dynamic tariffs, sessions, CDRs; reservations **`Unknown`**). | Enterprise custom pricing (**`Unknown`**). Strong enterprise/OEM Indian & international footprint; exact open station count **`[Unverified]`**. |
| **Tata Power EZ Charge** (`https://www.tatapower.com/ezcharge`) | Major National CPO | **No public dev API portal** (`HTTP 200` on `/ezcharge` links only to tender/franchise/partner forms) | **`[Inferred]` / Industry-reported OCPI `2.1.1/2.2.1`** for OEM/fleet B2B roaming (not publicly documented on `/ezcharge`) | **No public sandbox.** Requires **bilateral commercial agreement**. | Bilateral OCPI only (`Requires commercial agreement`). | Live availability/tariffs/reservations via bilateral B2B contract only (**`Unknown`** for 3rd-party startup onboarding). | Pricing/rev-share **`Unknown`**; minimum guarantees typical of large utility CPOs. Nationwide urban & highway network (exact live count **`[Unverified]`**, `173` in stale OCM snapshot). |
| **Statiq** (`https://www.statiq.in/`, `/partner-with-us`) | National CPO + Multi-CPO App Aggregator (e.g., OMC listings) | **No public dev API docs** (`/partner-with-us` focuses on charger hosts/franchise) | **`[Inferred]` OCPI interoperability** used for OMC/partner feeds; no public eMSP dev docs | **No public sandbox.** Requires **bilateral commercial agreement**. | Bilateral OCPI only. | Contract-dependent (**`Unknown`**). | Pricing **`Unknown`**. Strong North/urban & highway DC/AC coverage (`124` in stale OCM snapshot; exact total **`[Unverified]`**). |
| **ChargeZone** (`https://www.chargezone.co.in/`, `/about-us#partners`) | Highway Fast-Charging & Fleet CPO | **No public dev API portal** | **`[Inferred]` OCPI & UEI Alliance** participation; no public developer docs | **No public sandbox.** Requires **bilateral commercial agreement**. | Bilateral OCPI only. | Contract-dependent (**`Unknown`**). | Pricing **`Unknown`**. Strong highway DC fast-charging corridors (`145` in stale OCM snapshot; exact current count **`[Unverified]`**). |
| **Jio-bp pulse** (`https://www.jiobp.com/products-and-services/jio-bp-pulse`) | National Fuel-Station & Hub Fast-Charging CPO | **No public dev API portal** (`HTTP GET` timed out at `8s` on `2026-11-26`) | **`[Inferred]` / Platform OCPI** for OEM/enterprise B2B partners only | **No public sandbox.** Requires **bilateral enterprise agreement**. | Bilateral OCPI only. | Contract-dependent (**`Unknown`**). | Pricing **`Unknown`**. Major pan-India Reliance/bp forecourt footprint (`81` in stale OCM snapshot; exact total **`[Unverified]`**). |
| **Zeon Charging** (`https://zeoncharging.com/`) & **Bolt.Earth** (`https://bolt.earth/`) | Regional Fast CPO (Zeon, South India) & Large 2W/3W/4W Network (Bolt.Earth) | **No public self-serve dev API portal** (Bolt.Earth partners e.g. MapmyIndia via B2B agreements) | **B2B OCPI** cited in press/partner integrations | **No public sandbox.** Requires **commercial agreement**. | Bilateral OCPI only. | Contract-dependent (**`Unknown`**). | **Bolt.Earth CPO SaaS** software fee cites 2.5%–20% host tiers; **eMSP API access pricing `Unknown`** for both. Zeon strong South India (`171` in OCM); Bolt.Earth very large 2W/AC footprint (`4W CCS2` share **`[Unverified]`**). |

**Top Commercial Candidates (`[Inferred]`):** For a startup/product team without leverage for 10+ separate utility CPO contracts, **multi-CPO OCPI roaming aggregators (`Pulse Energy`, `Ionage`, `Kazam`)** are clearly superior to approaching Tata Power/Jio-bp/Statiq/ChargeZone one by one.

---

## 6. OCPI Availability and Onboarding Requirements

1. **Standard Protocol Capabilities (`[Officially documented]`):** OCPI `2.2.1` (used by **Ionage**, **Kazam**, and **Pulse Energy**) standardizes RESTful JSON endpoints over **`Versions`**, **`Credentials` (`Token A` -> mutual token exchange)**, **`Locations`** (coordinates, address, `opening_hours`, `evses`, `connectors` with `standard`/`power_type`/`max_amperage`/`max_voltage`/`max_electric_power`, plus dynamic `EVSE.status`: `AVAILABLE`, `CHARGING`, `INOPERATIVE`, `OUTOFORDER`, `RESERVED`, `UNKNOWN`), **`Tariffs`** (flat, kWh, time, step-size), **`Sessions`**, **`Commands`** (`START_SESSION`, `STOP_SESSION`, `RESERVE_NOW`, `CANCEL_RESERVATION`), and **`CDRs`**.
2. **Parallel Emerging Indian Standard (`UEI`):** **Unified Energy Interface (`UEI`)**, built on the open **Beckn Protocol** (backed by Kazam, Pulse Energy, ChargeZone, Sheru via `ueialliance.org`), provides UPI-style decentralized open-network discovery and booking without bilateral OCPI contracts per CPO. However, production maturity, CPO participation depth across top 4-wheeler DC highway chains, and commercial settlement SLAs remain **`[Unverified]`** for immediate mission-critical launch.
3. **Why Self-Serve Instant Keys Do Not Exist (`[Directly measured]` + `[Inferred]`):**
   - Unlike open weather/geocoding SaaS tools, OCPI hubs expose **live physical hardware state, settlement liabilities, GST billing/CDRs, and remote `START_SESSION` / `RESERVE_NOW` controls** across revenue-generating CPO assets.
   - Consequently, **Ionage** marks its Business SDK `"Closed Beta"` and gates `Developer APIs & Webhooks` to negotiated `Enterprise` / `Discovery API` onboarding; **Kazam** gates roaming behind `"Become a Partner"` / sales scoping; **Pulse Energy** gates aggregator APIs & sandboxes via partner intake; major direct CPOs require full bilateral commercial vetting.
4. **Realistic B2B Onboarding Sequence (`[Inferred]` from public flows):** NDA & business use-case review -> commercial term sheet (revenue share / per-kWh or per-call fee, settlement cycle e.g. `T+7`, minimum volume/SLA) -> OCPI `2.2.1` sandbox `Token A` provisioning -> connector/tariff/command certification testing -> production credentials & webhook endpoint activation.

---

## 7. Source-to-SafarAI Field Coverage Matrix

Inspected against SafarAI backend contracts: [schema.prisma](<../backend/prisma/schema.prisma>) (`ChargingStation`, `StationConnector`, `StationAvailability`, `ConnectorType`, `ProviderSourceType`, `AvailabilityState`, `BookingCapability`), [packages/types/src/station/index.ts](<../packages/types/src/station/index.ts>) (`ChargingStationDto`), [station.repository.ts](<../backend/src/repositories/station.repository.ts>), [station.mapper.ts](<../backend/src/repositories/station.mapper.ts>), [station.service.ts](<../backend/src/services/station.service.ts>), and [connector-compatibility.ts](<../backend/src/domain/routing/connector-compatibility.ts>).

| Prompt Required Field | SafarAI Backend Contract Mapping | `data.gov.in` (Measured Catalog) | BEE EV Yatra (Public Channel) | Delhi Open EV (`ev.delhi.gov.in`) | OCM Public Export (`ocm-export`) | OCM Auth API (`/v3/poi`) | Commercial OCPI `2.2.1` Aggregator (Partnered) |
|---|---|---|---|---|---|---|---|
| **Station name** | `ChargingStation.name` | **Unavailable** (national = counts; Thiruvananthapuram `2021` `403`/1-city) | **Unavailable** (no public API) | **Unavailable now** (TLS expired; Delhi-only) | **Available** (`AddressInfo.Title`, `1,871` IN POIs) | **Available** *(unverified live without key)* | **Available** (`Location.name`) |
| **Coordinates** | `ChargingStation.latitude`, `longitude`, PostGIS `location` | **Unavailable** nationally | **Unavailable** | **Unavailable now** | **Available** (`AddressInfo.Latitude/Longitude`; guard geo bounds) | **Available** | **Available** (`Location.coordinates`) |
| **Address** | `ChargingStation.address` | **Unavailable** nationally | **Unavailable** | **Unavailable now** | **Available** (`AddressLine1`, `Town`, `StateOrProvince`) | **Available** | **Available** (`Location.address`, `city`, `postal_code`) |
| **Connector types** | `StationConnector.connectorType` (`CCS2`, `TYPE2`, `CHADEMO`, `AC_TYPE1`, `GB_T`) | **Unavailable** nationally | **Unavailable** | **Unavailable now** | **Available** (`89.48%` mappable; `10.52%` `Unknown`/legacy sockets must be dropped) | **Available** | **Available** (`Connector.standard` -> strict enum map) |
| **Charging power** | `ChargingStation.maxPowerKw`, `StationConnector.powerKw` (`nullable`) | **Unavailable** nationally | **Unavailable** | **Unavailable now** | **Available** (`95.67%` have numeric `PowerKW > 0`; keep `null` if absent) | **Available** | **Available** (`Connector.max_electric_power` / voltage*amps) |
| **Number of charging points** | `StationConnector.quantity`, `ChargingStation.totalSlots` (`nullable`) | **Unavailable** nationally (state totals only) | **Unavailable** | **Unavailable now** | **Available** (`NumberOfPoints` = static bay total only, **never** free count) | **Available** | **Available** (count of `EVSE`s / connectors) |
| **Operating hours** | **Schema Gap:** `ChargingStation` has **no opening-hours column** in `schema.prisma` | **Unavailable** | **Unavailable** | **Unavailable now** | **Unavailable** (occasional unstructured `GeneralComments` text only) | **Unavailable** | **Available in OCPI** (`Location.opening_times`), requires Prisma schema extension if persisted |
| **Tariffs** | `ChargingStation.tariffPerKwh` (`nullable`), `ChargingStationDto.tariffPerKwh` | **Unavailable** | **Unavailable** | **Unavailable now** | **Unavailable as numeric** (`58.49%` unstructured `UsageCost` prose -> must stay `null`) | **Unavailable as numeric** | **Available** (`Tariffs` module — requires ToD/flat/kWh normalization) |
| **Live availability** | `StationAvailability.state` (`AVAILABLE`/`UNKNOWN` etc.), `availableCount`, `expiresAt` | **Unavailable** | **Unavailable** | **Unavailable now** | **Unavailable** (`DateLastStatusUpdate` is static edit time; keep `UNKNOWN`) | **Unavailable** | **Available** (`EVSE.status` via OCPI polling/webhooks -> populates `FRESH` state + TTL) |
| **Reservations** | `BookingCapability` (`RESERVATION` vs `LOCAL_HOLD`, `operatorConfirmed: false`) | **Unavailable** | **Unavailable** | **Unavailable now** | **Unavailable** (`bookSlot` stays `LOCAL_HOLD`) | **Unavailable** | **Contract-dependent** (`Commands.RESERVE_NOW`; `Available` if enabled by CPO/tier e.g. Ionage Enterprise) |
| **Source timestamps** | `fetchedAt`, `sourceUpdatedAt`, `lastVerifiedAt`, `observedAt`, `expiresAt` | **Available** (`changed` metadata only, no station row) | **Unavailable** | **Unavailable now** | **Partial** (`DateLastStatusUpdate` -> `sourceUpdatedAt`; **never** map `DateLastVerified` to `lastVerifiedAt`) | **Partial** (same field caveats; live delta unverified) | **Available** (`Location.last_updated` -> `sourceUpdatedAt` / `EVSE.last_updated` -> `observedAt` + explicit `lastVerifiedAt` if SLA-backed) |
| **Stable station ID** | `provider`, `providerStationId` *(Schema Gap: lacks composite unique constraint today)* | **Unavailable** (`uuid` on doc tables only) | **Unavailable** | **Unavailable now** | **Available** (`OCM` numeric `ID` + `UUID`, persistent across `ocm-export` & API) | **Available** (`OCM` `ID` + `UUID`) | **Available** (`country_code + party_id + location_id`) |
| **Licence and attribution** | `sourceType`, `sourceName` *(Schema Gap: no dedicated `license` column on `ChargingStation`)* | **Available** (`GODL-India`, royalty-free commercial reuse with attribution) | **Unavailable** | **Unverified** (commercial reuse & TLS broken) | **Available** (`DataProviderID = 1`, `CC BY 4.0`, mandatory *"Open Charge Map"* credit) | **Available with allowlist** (must block `NC`/`SA`/unapproved imports via `/referencedata`) | **Available per bilateral contract** (terms SLA-defined) |

*(Sources for contracts & fields inspected prior to final write: [schema.prisma](<../backend/prisma/schema.prisma>), [station/index.ts](<../packages/types/src/station/index.ts>), [station.service.ts](<../backend/src/services/station.service.ts>), [station.mapper.ts](<../backend/src/repositories/station.mapper.ts>), [DOCS/DATA-SOURCES.md](<../DOCS/DATA-SOURCES.md>), [SLICE-2.5.23](<SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md>).)*

---

## 8. Data Freshness and Trust Analysis

### 8.1 Source Freshness & Operational Mechanics

| Source | Update Frequency | Incremental Updates? | Deletions / Tombstones? | Source Timestamp Reliability | Independent Verification? | Historical Reconciliation & Stale Detection |
|---|---|---|---|---|---|---|
| **`data.gov.in` Aggregate / City CSVs** | Ad-hoc (Parliamentary questions; `2021` TVM CSV frozen since `2022`) | **No** (full table replacement per question) | **No** | **`High` for historical summary date**, **`Unusable`** for live station truth | None (submitted reports, not live telemetry) | N/A at station level (only useful for macro state benchmarks) |
| **`ocm-export` (`data/IN`)** | **Stopped `2026-04-23`** (~7 months frozen) | **No** (Git repository point-in-time export) | **No** (absent files only detectable via full ID set diff) | **Misleading if misused:** `100%` `DateLastVerified === DateLastStatusUpdate`; `61.22%` >180d old even at export | **No** (`12 / 1,872` comments; no CPO telemetry) | Detectable via `fetchedAt` / `sourceUpdatedAt` staleness; reconcile by `(provider, providerStationId)` |
| **OCM Authenticated API** | Continuous community edits (`Unverified` India velocity since Apr 2026) | **Yes** (`modifiedsince`) | **No guaranteed tombstones** (requires periodic full `sortby=id_asc` sweep) | **Partial:** reliable edit timestamps, **untrusted verification signal** (`DateLastVerified` mirrors status updates) | **No** (crowdsourced; `PRODUCTION_CONNECTOR_TRUST.trustedSources` must stay `[]`) | Pair `modifiedsince` with periodic full India keyset sweep + multi-scan miss quarantine |
| **Commercial OCPI `2.2.1` Hub** | Real-time (`Locations`/`EVSEs` push or webhooks; `10s–5min`) | **Yes** (`date_from` / `date_to` + `PATCH` EVSE push) | **Yes via `REMOVED` / `INOPERATIVE` / `OUTOFORDER` EVSE status & unlisting** | **High** when OCPP-backed CPO telemetry updates `EVSE.last_updated` (SLA-verified) | **Contract-dependent** (only eligible source for `ConnectorTrustPolicy` & `lastVerifiedAt`) | Native `country_code + party_id + location_id` keys + `StationAvailability.expiresAt` TTL |

### 8.2 Enforced SafarAI Data Integrity & Trust Invariants

All SafarAI ingestion designs **must uphold these 8 non-negotiable rules**:
1. Imported static directory records **never imply operational verification** (`lastVerifiedAt` remains `null` for `OPEN_CHARGE_MAP` / `BEE`).
2. `StationAvailability.state` **must remain `UNKNOWN`** (with `availableSlots: null`) unless populated by an authorized live feed within a bounded TTL (`expiresAt` checked by `toAvailabilityDto`).
3. Connector compatibility **must not be invented** (`PRODUCTION_CONNECTOR_TRUST.trustedSources` stays empty `[]` for crowdsourced/static imports; unmapped plugs like CEE 3-pin are dropped/quarantined, never coerced to `CCS2` or `TYPE2`).
4. Charging power (`maxPowerKw` / `powerKw`) **must remain `null`** if absent or `<= 0`.
5. Tariffs (`tariffPerKwh`) **must remain `null`** on unstructured free-text `UsageCost` prose.
6. Reservation capability (`BookingCapability`) **must never be inferred**; `StationService.bookSlot` stays explicitly `LOCAL_HOLD` (`operatorConfirmed: false`) until OCPI `RESERVE_NOW` is contracted and verified.
7. Source provenance and legal attribution (`provider`, `providerStationId`, `sourceType`, `sourceName`, reviewed license identifier) **must be preserved** on every row and surfaced cleanly via `ChargingStationDto.provenance`.
8. **Never execute physical `DELETE`** simply because an external source omits a station in a batch: track consecutive clean full-scan misses + a `7–14` day grace window, then transition to `OFFLINE` / quarantine so `ChargingSession` holds, foreign keys, and user reviews remain intact, enforcing priority `MANUAL_VERIFIED > OPERATOR_API/OCPI > BEE > OPEN_CHARGE_MAP > USER_REPORTED`.

---

## 9. Cost and Licensing Comparison

| Criteria | 1. Gov / Open-Data Only (`data.gov.in` + EV Yatra / States) | 2. OCM Public Export Only (`ocm-export`) | 3. OCM Authenticated API (`OPEN_CHARGE_MAP_API_KEY`) | 4. Commercial OCPI `2.2.1` Aggregator Only | 5. Staged Hybrid Architecture (`Recommended`) |
|---|---|---|---|---|---|
| **Direct Cost** | **`₹0` (`data.gov.in`)** (`GODL-India`), `api-key` free | **`₹0`** (`CC BY 4.0`), no key needed (`GitHub`) | **`₹0` API key** (non-profit fair-use; voluntary sponsorship encouraged) | **Unknown / Quote-based B2B** (`Ionage`: Enterprise custom or rev-share; CPO Starter `₹0+₹1.5/kWh` lacks API; `Pulse`/`Kazam`: custom B2B) | **`₹0` initial seed/adapter phase**; commercial OCPI spend only upon Phase C contract approval |
| **India Station Coverage** | **Near `0` usable national POIs** (Rajya Sabha aggregate tables + 1 city CSV from `2021`; Delhi TLS expired) | **Low (~`1,661` valid India-boxed usable POIs**, skews to top 10 CPOs) | **Low–Moderate (`>= 1,872`, exact post-Apr-2026 delta `Unknown`)** | **Moderate–High claimed (`10–15+` CPOs / thousands of chargers; overlap `Unverified`)** | **Grows cleanly:** starter seed (if desired) + multi-CPO OCPI live expansion |
| **Data Freshness** | **Static / ad-hoc** (no station refresh feed) | **Stale (~7 months frozen** since `2026-04-23`) | **Community cadence** (depends on contributors; `61%` >180d historically) | **Real-time (`OCPP` -> `OCPI 2.2.1` push/webhooks)** | **Clear separation:** static base (`UNKNOWN` live) -> real-time Phase C overlay |
| **Metadata Completeness** | **Inadequate** nationally | **High schema (`88.8%` connector+kW)**, prose tariffs (`58.5%`), no structured hours | Same schema as OCM export (`UsageCost` prose only) | **Complete structured specs** (`Locations`, `EVSE`, connectors, `Tariffs`) | **Complete once Phase C active**; honest `null` fields before then |
| **Live Availability & Booking** | **None** | **None** | **None** | **Yes** (`EVSE.status` + `RESERVE_NOW` if contracted) | **Honest `UNKNOWN` in Phases A/B; Live in Phase C** |
| **Licensing Risk** | **Very Low** (`GODL-India`) on official `data.gov.in`; **High** if scraping `evyatra`/`e-amrit`/`dataful.in` | **Low** (`100%` `ID 1` `CC BY 4.0` verified in `data/IN` snapshot) | **Low IF allowlisted**; **Moderate-High IF trusting `opendata=true` blindly** (`CC BY-NC-SA` leak) | **Low once contracted** (governed by bilateral SLA + eMSP license) | **Lowest risk:** strict `CC BY 4.0` allowlist + contract-backed OCPI |
| **API Limits & Quota Risk** | `api.data.gov.in` quota cited ~`10k/day` (not unlimited; official SLA unverified); asset CSV returned `403` to script | GitHub unauthenticated API limits (`60 req/hr` REST; zip/tarball clone avoids limit) | **Not unlimited:** uncalibrated non-profit fair-use throttling; periodic background sync only (never hot-path) | SLA-contracted rate limits & webhook push (eliminates polling pressure) | **PostGIS runtime discovery decouples users from external quotas** |
| **Integration Complexity & Ops** | Low if parsing CSVs, but **wasted effort** for zero national stations | **Low** (one-time parser + PostGIS upsert) | **Moderate** (`id_asc` full sweeps + `modifiedsince` + license allowlist + grace quarantine) | **High** (OCPI `Credentials`/`Locations`/`Tariffs`/`Sessions`/`Commands`, webhook idempotency, settlement/auth) | **Controlled progression:** adapter contract built cleanly once in Phase B |
| **Long-Term Scalability** | **Poor** (no developer ecosystem) | **Dead-end** without API/OCPI | **Poor alone** (cannot deliver live bays, tariffs, or India corridor density) | **High** (industry-standard roaming protocol) | **Optimal** (PostGIS + multi-provider adapters + OCPI `2.2.1` / `UEI` ready) |

---

## 10. Recommended Architecture

- **Evaluation of First Production-Ready Directory Options:**
  - **Government Data Only:** **`NO`** — `data.gov.in` provides national aggregate counts, `evyatra` has no public API & timed out, and `ev.delhi.gov.in` is Delhi-only with an expired TLS cert.
  - **OCM Public Export Only:** **`NO`** (long-term) — frozen on `2026-04-23`, covers ~`1,661` actionable India POIs, has zero live availability, and lacks dependable refresh.
  - **Combination of Approved Open Sources Only:** **`Insufficient for production launch`** — cleaner legally, but still cannot deliver nationwide coverage, structured tariffs, verified compatibility, or live bay occupancy.
  - **Commercial OCPI Provider Only (Jumping straight to integration now):** **`Premature`** — zero public sandboxes exist (`Pulse Energy`, `Ionage`, `Kazam`), pricing/coverage overlap are `Unknown`, and skipping local provider abstraction / DB schema uniqueness would couple backend/UI tightly to one vendor.
- **`RECOMMENDED:` Staged Hybrid Architecture** (keep **Ola Maps** strictly for driving directions + place autocomplete/geocoding, keep **PostGIS** as SafarAI's discovery source-of-truth, prepare provider-agnostic adapter + schema boundaries first, bootstrap an optional legal open catalog only if explicitly approved, and integrate a vetted Indian **OCPI `2.2.1` aggregator** for live production data):

1. **Phase A — Legally Clean Static Directory Baseline *(Optional Cold-Start Seed — Conditional on Product Tolerance)***:
   - If SafarAI needs an immediate non-empty developer/staging/pilot directory without waiting for commercial contracts or `OPEN_CHARGE_MAP_API_KEY`, ingest **strictly** the India-boxed `CC BY 4.0` subset (`1,661` POIs) from `openchargemap/ocm-export` (filtered by `DataProvider.ID = 1`, validated within India coordinates excluding `OCM-301542`, mapped only across `CCS2`/`TYPE2`/`CHADEMO`/`AC_TYPE1`/`GB_T`), OR refresh via OCM `/v3/poi` once `OPEN_CHARGE_MAP_API_KEY` is optionally provided.
   - Optionally overlay verified municipal `GODL-India` datasets if inspected directly with clean headers.
   - Persist `sourceType = 'OPEN_CHARGE_MAP'`, `sourceName = 'Open Charge Map contributors (CC BY 4.0)'`, `lastVerifiedAt = null`, `tariffPerKwh = null`, and `StationAvailability.state = 'UNKNOWN'`. Surface visible OCM `CC BY 4.0` attribution in UI (`ChargingStationDto.provenance`).
2. **Phase B — Provider Adapter Interface & Reconciliation Hardening *(High-Value Pre-OCPI Engineering)***:
   - Introduce a provider-agnostic port (`ChargingStationProviderAdapter` + normalized `ExternalStationCandidate` Zod schema) inside `backend/src/providers/charging/`, plus source-precedence resolver (`MANUAL_VERIFIED > OPERATOR_API/OCPI > BEE > OPEN_CHARGE_MAP > USER_REPORTED`).
   - Add a Prisma migration introducing a composite unique key on `(provider, providerStationId)` (plus ingestion run audit / `missedFullScans` tracking), conservative PostGIS `<= 75 m` spatial deduplication quarantine, and multi-scan grace-period `OFFLINE` transitions (**never physical `DELETE`**).
   - Keep `GET /stations`, `CorridorFinder`, and the Next.js frontend decoupled behind PostgreSQL/PostGIS and `ChargingStationDto`.
3. **Phase C — Commercial OCPI `2.2.1` Roaming Integration *(Required for True Production Utility)***:
   - Execute B2B NDA/sandbox evaluation (shortlist: **Pulse Energy**, **Ionage**, **Kazam**, and monitor **UEI** evolution).
   - Connect `Locations`, `EVSEs`, `Tariffs`, and `Commands` (`RESERVE_NOW` / `START_SESSION` if contracted) asynchronously into PostGIS (`StationConnector` + append-only `StationAvailability` with bounded `expiresAt`), gating `PRODUCTION_CONNECTOR_TRUST` strictly to SLA-verified OCPI sources.

---

## 11. Proposed Implementation Sequence

*(Architecture recommendation only — do NOT implement any slice without explicit user approval.)*

1. **Decision Gate (External Business + Product Choice):** Decide whether to seed a bounded static `ocm-export` `CC BY 4.0` catalog (`~1,661` stations, 7-month snapshot) now OR wait directly for OCM live key (`Slice 2.5.24A`) / commercial OCPI sandbox outreach (**Pulse Energy**, **Ionage**, **Kazam**).
2. **Engineering Slice (Phase B Foundation):** Schema uniqueness (`(provider, provider_station_id)`), sync manifest/quarantine model, and `ChargingStationProviderAdapter` interface + Zod normalizer (hermetic unit/integration tests; zero live keys required).
3. **Ingestion Slice (Phase A / OCM or GODL Adapter):** Implement license-allowlisted importer (`lastVerifiedAt = null`, `availability = UNKNOWN`, OCM/GODL UI attribution, no physical delete).
4. **Commercial Sandbox Validation & Phase C Slice:** After user executes commercial onboarding and supplies sandbox credentials, verify real India station overlap, live `EVSE.status` accuracy, and pricing tiers before shipping `OCPIProviderAdapter` + live tariffs/reservations.

---

## 12. GO / NO-GO Decision

- **`NO-GO` for declaring production-ready nationwide EV station discovery on currently available free/unauthenticated public data alone:**
  - `data.gov.in` national results are aggregate Rajya Sabha statistical tables, not coordinate directories; `beeindia.gov.in` / `evyatra` has no documented public developer API and timed out; `ev.delhi.gov.in` has an expired TLS certificate and covers Delhi only; and keyless `ocm-export` (`1,661` actionable India POIs) has been frozen since `2026-04-23`.
- **`GO (Conditional)` on the Staged Hybrid Engineering Strategy (`Phase B` Foundation + Commercial OCPI Outreach -> `Phase C`), with `Optional Phase A` Static Bootstrap:**
  - Proceed cleanly with `Phase B` adapter abstraction & deduplication schema hardening (when authorized), initiate B2B commercial/sandbox outreach to **Pulse Energy**, **Ionage**, and **Kazam** in parallel, and treat `ocm-export` (`1,661` CC BY 4.0 India POIs) **strictly** as an explicit, visibly attributed static starter catalog—never marketed as live or pan-India complete.

---

## 13. Exact Unresolved Blockers

1. **No Public Nationwide Government Station API:** BEE `EV Yatra` has no public API (and timed out at `10s`), `data.gov.in` holds Parliamentary aggregate counts plus a lone 2021 single-city CSV (`403` on direct script asset fetch), `e-amrit` timed out without documented API terms, and `ev.delhi.gov.in/openev` had an expired TLS certificate on `2026-11-26`.
2. **Commercial OCPI Terms, Pricing & True India Coverage Undocumented Publicly:** Exact aggregator fees, per-session/per-call pricing, rate limits, caching/PostgreSQL persistence clauses, reservation (`RESERVE_NOW`) SLAs, and non-duplicated active Indian DC/AC charger coverage across **Pulse Energy**, **Ionage**, **Kazam**, and **Numocity** are **`[Unverified]`** until user-led B2B NDA/sandbox onboarding.
3. **`OPEN_CHARGE_MAP_API_KEY` Unconfigured (`KEY_CONFIGURED: false`):** Live `/v3/referencedata` license updates and post-`2026-04-23` India POI velocity on OCM remain **`[Unverified]`**.
4. **Schema Gaps Identified in [schema.prisma](<../backend/prisma/schema.prisma>):** `ChargingStation` lacks a composite unique `(provider, providerStationId)` constraint (preventing race-safe upsert guarantees), has no structured operating-hours field, and has no dedicated license-identifier field distinct from `sourceName`.
5. **Local Database Test Environment:** Physical PostGIS verification of future ingestion/dedup migrations remains blocked until a disposable PostGIS instance runs with `SAFARAI_INTEGRATION_DB=1`.

---

## Primary & Reference Sources (Accessed `2026-11-26`)

- Open Government Data (OGD) Platform India (`https://www.data.gov.in/`, `/apis`, `/backend/dmspublic/v1/resources`) and Gazette Notification of GODL-India (`https://www.data.gov.in/sites/default/files/Gazette_Notification_OGDL.pdf`) — accessed `2026-11-26`.
- Bureau of Energy Efficiency (`https://beeindia.gov.in/`, `https://evyatra.beeindia.gov.in/` timed out) — accessed `2026-11-26`.
- Switch Delhi Open EV Portal (`https://ev.delhi.gov.in/openev`, expired TLS cert) & NITI Aayog E-Amrit (`https://e-amrit.niti.gov.in/`, timed out) — probed `2026-11-26`.
- Open Charge Map Export Repo (`https://github.com/openchargemap/ocm-export`) & API Documentation (`https://openchargemap.org/develop/api`) — accessed `2026-11-26`.
- Ionage Developer Hub & Pricing (`https://www.ionage.in/products/developer-tools`, `https://www.ionage.in/nexus-pricing`) — accessed `2026-11-26`.
- Kazam eRoaming Platform (`https://kazam.energy/products/roaming`) — accessed `2026-11-26`.
- Pulse Energy Platform & API (`https://pulseenergy.io/`, `https://pulseenergy.io/ev-charging-api`) — accessed `2026-11-26`.
- Numocity (`https://www.numocity.com/`), Statiq (`https://www.statiq.in/partner-with-us`), ChargeZone (`https://www.chargezone.co.in/about-us#partners`), Tata Power EZ Charge (`https://www.tatapower.com/ezcharge`), Zeon Charging (`https://zeoncharging.com/`), Bolt.Earth (`https://bolt.earth/`), Jio-bp pulse (`https://www.jiobp.com/products-and-services/jio-bp-pulse`, timed out) — accessed `2026-11-26`.
- UEI Alliance (`https://ueialliance.org/`) & Dataful Terms Context (`https://dataful.in/`) — referenced `2026-11-26` (non-primary redistribution context only; Dataful terms prohibit platform republishing).
- Prior SafarAI Audit Baselines: [SLICE-2.5.22](<SLICE-2.5.22-CHARGING-PROVIDER-FEASIBILITY.md>), [SLICE-2.5.23](<SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md>), SLICE-2.5.24A, and [SLICE-2.5.25](<SLICE-2.5.25-OLA-MAPS-EV-DISCOVERY-FEASIBILITY.md>).
