# Failure modes and security

This document preserves earlier analysis. See the [engineering index](README.md) for current runtime, security and recovery references.

## Planning failure modes

| Failure | Behaviour | User sees | Evidence |
|---|---|---|---|
| Routing provider down | OSRM fallback, then a canonical error | "The route could not be planned", with retry | Unit and HTTP, mocked |
| No drivable route | `NO_ROUTE_FOUND` | Clear message; no line drawn | Unit |
| Elevation unavailable | Terrain `NOT_MODELLED`, charging `UNKNOWN` | Warning: need for charging not confirmed | **Real provider (503)** + unit |
| Station query fails | Charging `FAILED`; route and plan kept | Charging card states the failure | Unit |
| No stations on route | Charging outcome says so; none invented | Notice on the plan | Unit |
| Weather key missing or fails | `UNAVAILABLE` | No weather shown | Unit |
| Date beyond the forecast | That day's weather `UNAVAILABLE` | No forecast for that day | Unit (regression) |
| Gemini fails or answers badly | AI text discarded | Full plan, no AI badge | **Real (HTTP 503)** + unit |
| No places provider | No venue named | Notice, plus `Route km N` points | **Real run** + unit |
| Route too long for the days | `pace` EXCESSIVE or LONG | Warning with suggested days | **Real run** + unit |
| Timeline past midnight | `endsNextDay` true | Summary says it is too long for one day | Unit |
| Missing driving conditions | Assumption labelled; no stops itemised | Prompt for conditions, plus notice | Unit |
| Redis down in development | Falls back to process memory | Normal, but not durable | Earlier reports |
| Redis down in production | Fails closed; readiness reports it | Requests fail clearly | `redis-failure.test.ts` |
| Intent expired (24 h) | 404 | "No longer available", with replan option | Real backend QA |

## Recovery

- **Route and plan requests** are idempotent reads and can be retried. Queries retry once on 5xx or no response, never on 4xx (DEC-064).
- **Live Trip lifecycle** uses `expectedVersion`, so a stale client gets a conflict rather than overwriting. Not yet run on a real database.
- **Live Trip start** is one per plan, via a unique `source_intent_id`.
- **Process-memory stores** (SOS incidents, expenses, summaries) do not survive a restart. There is no recovery path.

## Security

| Area | Control | Status |
|---|---|---|
| Authorization | One access rule per resource; foreign resources answer 404 | HTTP tests with real tokens |
| Intent sessions | Signed-in sessions for their creator; guest sessions by a 122-bit random id | HTTP tests |
| Itinerary hydration | Stored values override the body; missing vehicle facts answer 400 | HTTP tests, extended in DEC-072 |
| Input validation | Zod on requests and provider responses | Unit and HTTP |
| AI input and output | Context marked untrusted; output validated; only safe fields logged | Unit |
| Secrets | Server keys server-side; keys in headers where supported | Source review. **Ola key exposure remains open** |
| Rate limits | Per route, in-memory store | **Per process: blocker with more than one instance** |
| Cookies | httpOnly, `SameSite=Strict`, `Secure` in production | Real backend QA. Deployment constraint applies |
| Dependencies | Advisories patched (DEC-058) | Recorded 2026-10-31 |

**Open, and owner action required:** revoke or rotate the Ola Maps credential, and use a separate domain-restricted
browser key (`CLAUDE.md` Known blocker).

**Housekeeping:** `backend/.env` contains a stray line, `.playwright-mcp/`, with no value. It looks like a
misplaced ignore entry. `.env` files were not edited.

A dedicated penetration test has not been performed.
