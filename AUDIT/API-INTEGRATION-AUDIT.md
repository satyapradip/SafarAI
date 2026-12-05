# SafarAI — API & Integration Audit (Phase 0)

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

Date: 2026-10-31 · Backend `backend/src` at HEAD `9de2dc9` (backend has no uncommitted changes).
Method: source inspection + automated tests. Backend not started (remote DB/Redis; see FUNCTIONALITY-AUDIT).

## 1. REST inventory (`/api/v1`) and frontend use

| Area | Endpoint | Auth | Used by frontend |
|---|---|---|---|
| auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/me` | rate-limited; `/me` auth | register page, AuthProvider |
| routes | `POST /routes/plan` · `POST /routes/calculate` | optional, rate-limited | planner (`/plan`); `/calculate` unused |
| itinerary | `POST /itinerary/plan` · `GET /itinerary/weather` | optional, rate-limited | trip results (`/plan`); weather via itinerary |
| trips | `POST /trips/intent` · `GET /trips/intent/:sessionId` · `GET /trips/:tripId` · `POST /trips` · `GET /trips` · `POST /trips/:tripId/complete` · `GET /trips/:tripId/summary` | mixed | intent endpoints only; `GET /trips`, `POST /trips`, complete, summary **unused** |
| vehicles | `GET /vehicles` (optional) · `GET /vehicles/:id` | | battery, planner, booking. **No create/update/delete** |
| stations | `GET /stations` · `GET /stations/:id` · `GET /stations/:id/slots` · `POST /stations/:id/book` · `GET /stations/bookings/my` · `DELETE /stations/bookings/:id` · admin `POST/PUT/PATCH` · `GET /stations/admin/mine` | mixed, RBAC `STATION_ADMIN` | explorer, details, booking, admin |
| battery | `GET /battery/my` · `GET /battery/vehicle/:id` · `POST /battery/vehicle/:id/logs` · `GET /battery/fleet/:id` (`FLEET_MANAGER`) | auth | battery, fleet |
| places | `GET /places/corridor` | optional | planner corridor card |
| safety | `GET /safety/corridor` | optional | planner badge |
| sos | `POST /sos` (auth, rate-limited) · `GET /sos/helplines` · `GET /sos/:id` | | SOS page |
| copilot | `POST /copilot/query` · `GET /copilot/context` | optional, rate-limited | drawer |
| expenses | `/trips/:tripId/expenses` (+ settlement, delete) | auth | live-trip tracker |
| health | `GET /health` | none | — |

Response envelope `{ success, data }` / `{ success:false, error }` (`envelope.middleware.ts`), unwrapped by `frontend/src/lib/api-client.ts`.

## 2. Contract gaps blocking the product brief
| Gap | Needed for | Note |
|---|---|---|
| No place search / geocode / reverse-geocode endpoint | Ola-only, no browser provider calls (PAGES §11.4) | New contract: `GET /places/search?q=` (Ola adapter, Zod, timeout, provenance) |
| No vehicle create/update/delete | Vehicle garage, onboarding, battery, booking | New contracts; `Vehicle` model exists in Prisma |
| No profile / emergency contacts | `/profile`, SOS contacts | New model + endpoints (`SOS_CONTACTS_NOT_CONFIGURED` today) |
| No trips list UI though `GET /trips` exists | My Trips | Frontend only |

## 3. External providers
| Provider | Adapter | Config state | Behaviour on failure | Issue |
|---|---|---|---|---|
| Ola Routing | `providers/routing/ola-maps.provider.ts` (timeout, retry, Zod, provenance) | key set | falls through to next provider | — |
| OSRM | `providers/routing/osrm.provider.ts` | **set to public demo host** | — | Non-Ola fallback; public demo server not for production |
| Ola Places / Geocode | **frontend** `lib/olamaps.ts` | `NEXT_PUBLIC_` key set | silent `[]` | Browser-side, no Zod/timeout/provenance |
| Photon (komoot) | **frontend** `lib/geocoding.ts:187` | none | — | OSM geocoder; violates Ola-only |
| Open-Elevation | backend | public host | terrain `NOT_MODELLED` | Public service, no SLA |
| OpenWeather | backend `weather.service.ts` | **key absent** | UNKNOWN (honest) | Weather never available |
| Open Charge Map | backend | key empty | DB stations only | — |
| Gemini | backend `copilot.service.ts` | key set; model default `gemini-3.5-flash-lite` | heuristic fallback | Model id not verified live |

## 4. Data stores
| Store | Finding | Severity |
|---|---|---|
| Redis | `REDIS_URL` in `backend/.env` is **not a URL**: it contains a `redis-cli -u redis://…` command. Config accepts any string (`config/index.ts:30` `z.string()`). `db/redis.ts` then falls back to an **in-process Map in every environment**; `/health` reports "in-memory fallback" but nothing fails. Redis holds: access-token denylist and per-user revocation (`auth.service.ts:175-227`, `auth.middleware.ts:55-60`), trip intents/itineraries with owner (`trip-access.service.ts`), route cache. In fallback these are per-process and lost on restart: logout/revocation would not survive a restart or reach other instances. | **High** |
| Rate limiting | express-rate-limit in-memory store, per process (documented in `rate-limit.middleware.ts:14-15`) | Medium (multi-instance) |
| Postgres | Remote Neon instance (pooled). Not contacted. PostGIS integration suite skipped (needs DB). | Unknown |

## 5. Realtime (Socket.IO, `realtime/socket.ts`)
Server emits `station:occupancy_changed` (room `stations`, `station:<id>`); handles `join_room`, `leave_room`, `trip:join`, `trip:leave`, `telemetry:push`, `disconnect`. Frontend shows connection state only; no page consumes events (REST authoritative, by design). `telemetry:push` has no client producer.

## 6. Security notes from this audit
- **During this audit a command of mine printed the full `REDIS_URL` line, including its password, into the session output.** Treat that Redis credential as exposed and rotate it. Its value is not written in any report.
- The Ola key committed in `128372b` (CLAUDE.md known blocker) — rotation status not verified.
- `NEXT_PUBLIC_OLA_MAPS_API_KEY` is a browser key by definition; must be a separate, domain-restricted key.
- CORS: `CORS_ORIGIN` single origin with credentials (`app.ts`), helmet enabled.
