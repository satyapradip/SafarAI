# SafarAI engineering guide

[All documentation](../README.md) · [Local setup](../../README.md#local-development) · [Current handoff](../PHASES.md#current-handoff)

At `87aaab8` the Next.js client calls an Express API with a shared TypeScript contract. The API obtains routes, evaluates energy and coordinates station discovery. PostgreSQL/PostGIS holds durable records, Redis stores temporary plans and Socket.IO delivers updates. Inspect process-local state before scaling horizontally.

| Guide | What you can verify |
| --- | --- |
| [01 · Architecture](01-system-architecture.md) | Runtime diagram, storage lifetimes, data relationships and code locations |
| [02 · HTTP and realtime](02-api-contracts.md) | Methods, paths, permissions, sample bodies and live events |
| [03 · Planning](03-trip-planning.md) | Road and preview distances, energy budget, reserve, day planning and costs |
| [04 · Feature map](04-feature-dossiers.md) | Browser routes, roles and the guest-to-account journey |
| [05 · Failure handling and security](05-failure-and-security.md) | Symptoms, ownership, token lifetimes, sensitive data and recovery |
| [06 · Verification](06-testing-evidence.md) | Local results, skipped cases and reproducible checks |
| [07 · Release](07-mvp-and-release.md) | Build and start commands, migration level, proxy checks and rollback considerations |

## Charging and operations

Read [source provenance](../DATA-SOURCES.md) before enabling [charger search and sync](CHARGING-DISCOVERY.md). [Local hold management](CHARGING-HOLD-MANAGEMENT.md) covers the separate booking lifecycle.

For isolated testing use [Docker topology](DOCKER-ARCHITECTURE.md), [database boundaries](DATABASE-STAGING-ARCHITECTURE.md) and [staging procedure](STAGING-RUNBOOK.md). A static web preview cannot establish API health, provider access or cookie behaviour.

## Earlier engineering records

The release, readiness, acceptance, review and remediation reports in this directory document specific checkouts. Use the commit in each report when interpreting failures. For example, the [earlier main audit](MAIN-BRANCH-FEATURE-COMPLETENESS-AUDIT.md) predates the current discovery contract. Reproduce issues against the candidate before treating them as open blockers.
