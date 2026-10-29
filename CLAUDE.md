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
| Data providers and provenance | `DOCS/DATA-SOURCES.md` (partial: the R1-E audit of seeded/unsourced data and release blockers; do not assume provider capabilities it does not record) |
| Page inventory | `DOCS/PAGES.md` (not yet written; see `DOCS/PAGES-MIGRATION-REPORT.md`) |
| Decision history | `DOCS/MEMORY.md` (historical; entries marked SUPERSEDED are not current) |
| Migration audit | `DOCS/MIGRATION-AUDIT.md` (audit/reference snapshot of the repo against the master architecture, 2026-10-07; **not an authority**, it never overrides `DOCS/ARCHITECTURE.md`, `PRD.md`, `RULES.md`, `PHASES.md`, `DESIGN.md` or `PAGES.md`) |

`DOCS/legacy/`, `STATUS_REPORT.md`, `DOCS/STATUS_REPORT.md` and `architecture.md` are historical or unverified. They never override the documents above. `PAGES_SPECIFICATION.md` is an interim page/layout reference only; it does not override `DOCS/DESIGN.md` or `DOCS/ARCHITECTURE.md`.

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

A hardcoded Ola Maps fallback credential was committed in `frontend/src/lib/olamaps.ts` (`128372b`, 2026-10-04). On `refactor/trip-plan-contract` the file reads only `NEXT_PUBLIC_OLA_MAPS_API_KEY` (fixed in `3bbbcea`; re-verified 2026-10-29), but the literal is **still in the current source of `main`** (`8d50c71`, the default branch) until PR #1 is merged, and it stays in history reachable from every remote branch. The repository is private, but any frontend built from `main` without the variable set would ship the key in public JavaScript. Treat it as exposed: revoke/rotate it at the provider (Krutrim Cloud credentials). History is not rewritten. A `NEXT_PUBLIC_*` key is visible to every browser, so it must be a separate, domain-whitelisted browser credential, never the backend's `OLA_MAPS_API_KEY`. Do not copy or print any key.

## Monorepo

pnpm + Turborepo: `frontend/` (Next.js), `backend/` (Express, Prisma, Redis, Socket.IO), `packages/types` (shared types and Zod), `packages/config`. Next.js conventions: see `frontend/AGENTS.md`.
