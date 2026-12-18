# SafarAI — Claude Code Project Instructions

SafarAI is an **existing project**. It is migrated **incrementally** toward the master architecture. It is not rebuilt from scratch. Inspect and reuse working code before replacing anything.

## Document authority

| Concern | Authority |
|---|---|
| Architecture, domain boundaries, data model | `DOCS/ARCHITECTURE.md` |
| Product scope and requirements | `DOCS/PRD.md` |
| Implementation order | `DOCS/PHASES.md` |
| UI/UX and design system | `DOCS/DESIGN.md` |
| Engineering invariants | `DOCS/RULES.md` |
| Data providers and provenance | [Current source matrix](DOCS/DATA-SOURCES.md) and historical audit. Confirm configured capabilities separately. |
| Current implementation | [Engineering index](DOCS/ENGINEERING/README.md) and [mounted endpoints](DOCS/ENGINEERING/02-api-contracts.md) |
| Page inventory | `DOCS/PAGES.md` |
| Decision history | `DOCS/MEMORY.md` (historical; entries marked SUPERSEDED are not current) |
| Migration audit | `DOCS/MIGRATION-AUDIT.md` (audit/reference snapshot of the repo against the master architecture, 2026-10-07; **not an authority**, it never overrides `DOCS/ARCHITECTURE.md`, `PRD.md`, `RULES.md`, `PHASES.md`, `DESIGN.md` or `PAGES.md`) |

`DOCS/legacy/`, `STATUS_REPORT.md`, `DOCS/STATUS_REPORT.md` and `architecture.md` are historical or unverified. They never override the documents above. `PAGES_SPECIFICATION.md` is a historical layout reference only; it does not override `DOCS/DESIGN.md` or `DOCS/ARCHITECTURE.md`.

## Non-negotiables

1. Unknown real-world data stays `UNKNOWN`. Never fabricate stations, availability, reservations, routes, weather, safety facts or emergency dispatch in production.
2. AI does not own deterministic truth. Route, distance, ETA, SOC, energy, reachability, connector compatibility and charging calculations are deterministic code. AI explains and summarizes validated structured facts. Core trip planning must work when the LLM fails.
3. External providers go through adapters with timeout, retry, schema validation (Zod), normalization and provenance (`source`, `observedAt`, `fetchedAt`, freshness, confidence). The frontend never calls private provider APIs and never holds provider secrets.
4. Routing, energy and charging are separate engines. Do not build a routing engine. Do not present fabricated geometry as navigation.
5. REST/database state is authoritative over realtime state.
6. A local lock or local booking is not a charger reservation.

## Working rules

- **Plan before implementing.** State the plan, the files involved and the doc sections that apply. Wait for approval on non-trivial work. Follow `DOCS/PHASES.md` order.
- **Do not modify unrelated code during a feature.** Keep changes scoped. Never run `git reset`, `git clean` or `git checkout` over uncommitted work.
- **Do not invent** provider endpoints, credentials, DB fields or types. Search `packages/types` and reuse existing Zod schemas first.
- Never place secrets in source or in `NEXT_PUBLIC_*` variables. Never write secret values into documentation.
- **Definition of done:** tests, typecheck and lint pass (`pnpm test`, `pnpm typecheck`, `pnpm lint`), plus the feature checklist in `DOCS/ARCHITECTURE.md` §47. Report failures as they are.
- Update the relevant `DOCS/*.md` when a boundary or decision changes. Mark replaced decisions in `DOCS/MEMORY.md` as SUPERSEDED. Do not delete them.

## Known blocker

A hardcoded Ola Maps fallback credential was committed in `frontend/src/lib/olamaps.ts` at `128372b`. The current client uses backend place lookup through `POST /api/v1/places/search`. The old credential remains in Git history. Keep provider-side revocation or rotation as a release gate until the owner records it. DEC-073 moves place searches to the backend. Remove `NEXT_PUBLIC_OLA_MAPS_API_KEY` and keep `OLA_MAPS_API_KEY` server-side. [Release handoff](DOCS/ENGINEERING/07-mvp-and-release.md)

## Monorepo

pnpm + Turborepo: `frontend/` (Next.js), `backend/` (Express, Prisma, Redis, Socket.IO), `packages/types` (shared types and Zod), `packages/config`. Next.js conventions: see `frontend/AGENTS.md`.
