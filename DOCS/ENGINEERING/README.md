# SafarAI engineering documentation

GitHub CI passed on `main` at `994e3d2`. The next milestone is Phase 12 infrastructure and release hardening. The candidate includes owner-scoped trip records and deletion requests, a bounded charging directory job, and the responsive beige, deep-blue, and black interface. [CI evidence](../../AUDIT/FINAL-TEST-EVIDENCE.md), [Phase 12 handoff](../PHASES.md#current-handoff)

| Current reference | What it verifies |
| --- | --- |
| [Backend inventory](../../AUDIT/FINAL-BACKEND-VERIFICATION.md) | All mounted APIs, roles, provider boundaries, jobs, Socket.IO events and Prisma models |
| [Frontend release review](../../AUDIT/FINAL-FRONTEND-REDESIGN-REPORT.md) | Page inventory, navigation, branding and app workflows |
| [Privacy and accessibility review](../../AUDIT/FINAL-PRIVACY-ACCESSIBILITY-REPORT.md) | Data, retention, provider disclosures, consent and remaining manual review |
| [Offline evidence](../../AUDIT/FINAL-TEST-EVIDENCE.md) | Tests, package audit, builds and browser fixtures |
| [Other-device checklist](../../AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md) | Migration, concurrency, recovery, provider and deployment tasks |

| Document | Covers |
|---|---|
| [01-system-architecture.md](01-system-architecture.md) | Product, system map, data flow, database relationships, providers |
| [02-api-contracts.md](02-api-contracts.md) | Endpoints, access rules, the itinerary contract |
| [03-trip-planning.md](03-trip-planning.md) | Trip planning dossier: pipeline, root causes, algorithm, limits |
| [04-feature-dossiers.md](04-feature-dossiers.md) | Every other feature: workflow, code, failures, status |
| [05-failure-and-security.md](05-failure-and-security.md) | Failure modes, recovery, security |
| [06-testing-evidence.md](06-testing-evidence.md) | Test strategy and exactly what has and has not been verified |
| [07-mvp-and-release.md](07-mvp-and-release.md) | MVP scope, backlog, blockers, release checklist |

The numbered documents and matrix below preserve earlier engineering analysis. Use the current references above for release decisions and the master documents for architecture and product rules.

For traveler release decisions, start with the [final map, auth, AI and database audit](FINAL-MAP-AUTH-AI-DATABASE-AUDIT.md) and the [planner and UI validation evidence](FEATURE-REFINEMENT-AND-VALIDATION.md). The audit distinguishes local fixture results, disposable database CI and hosted checks.

## Historical snapshot evidence

## Evidence levels

| Level | Meaning |
|---|---|
| **Real provider** | Ran against the live external service |
| **Real backend QA** | Ran in a browser against a local PostgreSQL and Redis (earlier slices; later code changes may have outdated it) |
| **HTTP, mocked deps** | Real Express routes through supertest, with Redis, Prisma or providers mocked |
| **Unit** | Automated tests of functions or services with mocks |
| **Source review** | Code was read; nothing was run |
| **Blocked** | Could not be run, with the reason recorded |

## MVP feature matrix

| Feature | Audit classification | Strongest evidence | Release status |
|---|---|---|---|
| Trip planning and itinerary | PARTIALLY WORKING: route-aware plan fixed; names no towns or venues | Real provider (route only) + unit | **Blocked** on browser QA and station data |
| Routing and distance | WORKING AND VERIFIED (Ola Maps primary); OSRM fallback only mocked | Real provider | Complete for Ola; fallback unverified |
| EV energy estimate | WORKING BUT INCOMPLETELY VERIFIED | Unit + earlier real backend QA | Blocked by the elevation dependency |
| Charging need decision | IMPLEMENTED BUT UNRELIABLE: Open-Elevation returned 503 on all 3 real runs, leaving charging `UNKNOWN` | Real provider | **Blocked** |
| Charging stop planning | WORKING BUT INCOMPLETELY VERIFIED: QA fixtures only | Earlier real backend QA with fixtures | **Blocked**: no real station source |
| Station discovery and details | PARTIALLY WORKING: search and details exist, no sourced data | Unit; query rewrite never run on a database | **Blocked** |
| Live Trip | PARTIALLY WORKING: never run on PostgreSQL; migration 0003 not applied | Unit, mocked | **Blocked** |
| Socket.IO realtime | WORKING BUT INCOMPLETELY VERIFIED | Unit + mocked sockets | **Blocked** |
| Authentication and sessions | WORKING BUT INCOMPLETELY VERIFIED | Earlier real backend QA + HTTP tests | Re-verify before release |
| Landing and guest planning | WORKING BUT INCOMPLETELY VERIFIED | Earlier real backend QA | Re-verify before release |
| Dashboard | WORKING BUT INCOMPLETELY VERIFIED | Earlier real backend QA | Re-verify before release |
| SOS and emergency help | PARTIALLY WORKING: calling works; incident records are lost on restart | Source review + simulated UI + HTTP tests | Calling can ship after QA; records are a documented limit or blocker (owner decision) |
| Vehicles | PARTIALLY WORKING: read-only, no way to add one | Source review | **Owner decision** |
| Battery | PARTIALLY WORKING: no way to record logs in the app, so health is always Unknown | Unit + simulated UI | Documented limit or defer |
| Trip history | WORKING BUT INCOMPLETELY VERIFIED: no pagination | Unit + simulated UI | Blocked on Live Trip QA |
| Profile | WORKING BUT INCOMPLETELY VERIFIED: read-only | Simulated UI | Re-verify before release |
| Copilot | WORKING BUT INCOMPLETELY VERIFIED: no places data in production | Unit | Limitation or defer (owner decision) |
| Expenses, post-trip summary | IMPLEMENTED BUT UNRELIABLE: process memory only | Unit | Recommend **deferred** |
| Local station bookings | DEFERRED: a local record, not a reservation | Unit | Deferred |
| Legacy `/routes/planner` | IMPLEMENTED BUT UNRELIABLE: assumed conditions, hardcoded preset, overwrites the active plan | Source review | Recommend **retire** |
| Fleet and admin surfaces | DEFERRED | Source review | Deferred |

The [other-device checklist](../../AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md) contains the current steps for database, provider, recovery and browser acceptance.
