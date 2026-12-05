# SafarAI — Production Readiness Audit (Phase 0)

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

Date: 2026-10-31 · Branch `feat/ui-foundation` · HEAD `9de2dc9` + uncommitted app-shell work.
**Verdict: not production-ready.** Three blockers are below the UI (dependencies, Redis, map provider).

## 1. Verified (evidence today)
| Item | Evidence |
|---|---|
| Unit/integration tests | backend 1,143 passed / 12 skipped; frontend 496 passed; `packages/types` 16 files passed (`pnpm -r test`) |
| Typecheck | `pnpm -r typecheck` exit 0 |
| Lint | 0 errors; 4 `@next/next/no-img-element` warnings (login, HeroHorizon, ScenicCorridorsGrid, CorridorPlacesCard) |
| Frontend production build | `next build` succeeded (17 routes) |
| Opt-in geolocation, no default location, honest SOS | Browser QA at 390/768/1440 with mocked backend |
| Secrets not in frontend source | Ola key read only from env (`olamaps.ts`); GitGuardian guard tests exist (`ce1243f`) |

## 2. Partially verified
| Item | What is missing |
|---|---|
| App shell accessibility | Skip link, single `<main>`, `aria-current`, dialog focus trap verified; no screen-reader pass, no contrast measurement, no 1024 px pass, background not `inert` |
| Responsive layout | No overflow at 390/768/1440 on 9 routes; 1024 not tested; tablet nav gap (consistency F5) |
| Provider honesty | Code and tests show UNKNOWN states; live providers not contacted |

## 3. Not verified
- Any live flow against a real backend: auth session lifecycle, planning, itinerary, stations from PostGIS, battery, copilot answers, SOS record, socket reconnection.
- PostGIS queries (integration suite skipped without a DB).
- Performance: bundle size, route loading, map init cost, memory/listener leaks.
- Reduced-motion behaviour in the browser.

## 4. Blockers
| # | Blocker | Evidence | Severity | Needed |
|---|---|---|---|---|
| B1 | **Next.js 16.3.8 has critical advisories** (unauthenticated RCE in Image Optimization and in `use cache`; DoS via Server Actions) | `pnpm audit --prod`: fix `next >=16.4.1` | **Critical** | Your approval to upgrade `next` (and re-test) |
| B2 | Other production advisories: `proxy-addr` (critical, IP spoofing; via express), `engine.io` (high, DoS; via socket.io), `body-parser` (high), `zod` (high, memory), `sharp` (high, via next), `source-map-js` (high, build-time), `qs` ×3 (moderate) | same | High | Approval to bump express / socket.io / zod / body-parser within compatible ranges |
| B3 | **Redis misconfigured → silent in-memory fallback** in all environments; token denylist, revocation and trip intents become per-process and are lost on restart | API-INTEGRATION-AUDIT §4 | High | Fix `REDIS_URL` in your `backend/.env` (I will not edit `.env`); approve making the fallback development-only and validating the URL at startup |
| B4 | **Redis credential exposed in this session's output** (my command printed it) | — | High | Rotate the Redis password |
| B5 | Map rendering is OpenStreetMap; routing falls back to public OSRM; place search falls back to Photon | MAP-PROVIDER-AUDIT | High (product rule) | Decisions listed there |
| B6 | Ola key committed in history (`128372b`) | CLAUDE.md | High | Confirm rotation; browser key domain-restricted |
| B7 | No vehicle CRUD, onboarding, profile, My Trips | FUNCTIONALITY-AUDIT | High (MVP) | New contracts (Phases 5–7) |
| B8 | Weather provider key absent → weather UNKNOWN everywhere | `backend/.env` has no `OPENWEATHER_API_KEY` | Medium | Provide key or keep weather hidden |
| B9 | Rate limiting per process | `rate-limit.middleware.ts:14` | Medium (multi-instance) | Redis store later |
| B10 | Live verification needs a database | `backend/.env` → remote Neon + remote Redis; Docker not running | — | Tell me which DB I may use (local Docker or a non-production Neon branch) |

## 5. Security review summary (static)
- Auth: access token in memory, refresh in httpOnly cookie, rotation + denylist (Redis-dependent, B3); RBAC via `requireRole` on admin/fleet routes; ownership tests exist (`*.ownership.test.ts`).
- CORS single origin with credentials; helmet enabled; JSON body limit 1 MB.
- Logging: log-scrub and privacy tests exist (`log-safety.test.ts`, `logging.privacy.test.ts`).
- Frontend calls Ola and Photon directly from the browser (key exposure by design; third-party request with user query text).
- No frontend route guard; protection relies on API auth (acceptable for data, but UX shows empty states to guests).
