# SafarAI documentation

**Source baseline** · `main` at `87aaab8`, reviewed 18 December 2026. These pages describe the repository at that revision. Check a deployed commit and its enabled providers separately.

## Start here

| I need to… | Read |
| --- | --- |
| Run the project | [Setup and local services](../README.md#local-development) |
| Explain how the system works | [Runtime diagram, data model and ownership](ENGINEERING/01-system-architecture.md) |
| Trace a trip from coordinates to charge estimates | [Trip planning and worked example](ENGINEERING/03-trip-planning.md) |
| Check an API or client URL | [65 HTTP endpoints](ENGINEERING/02-api-contracts.md) and [26 pages](ENGINEERING/04-feature-dossiers.md) |
| Understand why chargers may be missing | [Sources and confidence](DATA-SOURCES.md), [search checks](ENGINEERING/CHARGING-DISCOVERY.md) and [failure diagnosis](ENGINEERING/05-failure-and-security.md) |
| Run checks and prepare a release | [Evidence](ENGINEERING/06-testing-evidence.md), [release steps](ENGINEERING/07-mvp-and-release.md) and [isolated staging](ENGINEERING/STAGING-RUNBOOK.md) |

## Design and decisions

The [engineering index](ENGINEERING/README.md) describes the implementation. The masters also include planned capabilities. Preserve their numbered sections when referring to design decisions.

- [Product requirements](PRD.md) and [development phases](PHASES.md#current-handoff) describe goals and delivery priorities.
- [Master architecture](ARCHITECTURE.md) and [engineering rules](RULES.md) define system boundaries and invariants.
- [Page specification](PAGES.md) and [design system](DESIGN.md) describe target surfaces and UI behaviour.
- [Project memory](MEMORY.md) preserves the decision history. Read subsequent supersession notes alongside older entries.

## Historical evidence

[Migration audit](MIGRATION-AUDIT.md), [legacy specifications](legacy/), [status report](STATUS_REPORT.md), [engineering deep dive](ENGINEERING-DEEP-DIVE.md) and [audit records](../AUDIT/README.md) retain earlier findings. Their original dates, commands, branches and test counts apply to their own snapshots.

When changing a runtime contract, update the corresponding guide, shared schema, page inventory or API row and the tests covering it. Record new evidence against the tested commit and preserve earlier reports.
