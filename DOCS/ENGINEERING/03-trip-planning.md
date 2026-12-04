# Trip planning dossier

This document preserves earlier planning analysis. See the [engineering index](README.md) for current provider and release evidence.

Decision record: DEC-072 in `DOCS/MEMORY.md`.

## Pipeline

```mermaid
sequenceDiagram
  actor T as Traveler
  participant F as Planner and results pages
  participant API as POST /itinerary/plan
  participant P as AiPlanningService
  participant R as Routing and elevation
  participant E as RangePredictor and charging
  participant W as Weather
  participant G as Gemini (optional)

  T->>F: Route, date, time, vehicle, conditions
  F->>API: intentSessionId, drivingConditions, connectors
  API->>API: Hydrate from the stored intent, validate with Zod
  API->>P: planItinerary
  P->>R: Provider route and elevation
  R-->>P: Route, or explicit error (no synthetic route)
  P->>E: Energy with stated conditions, then charging section
  E-->>P: Assessment and stops, or UNKNOWN / FAILED
  P->>P: planDaySegments: route split by drive time
  P->>W: Corridor weather, and each day's own date
  W-->>P: Forecast or UNAVAILABLE per day
  P->>P: buildDayTimeline: the deterministic plan
  opt Gemini configured
    P->>G: Day plan facts, asks only for words
    G-->>P: Title, themes, notes
    P->>P: Validate, or discard the AI text
  end
  P->>P: Apply owned facts, assert consistency, validate response
  P-->>F: Itinerary
  F-->>T: Days, times, notices
```

Code: `backend/src/services/ai-planning.service.ts`, `backend/src/domain/routing/day-planner.ts`,
`frontend/src/components/trip/ItinerarySection.tsx`, `frontend/src/lib/trip-results.ts`.

## Investigation results

| # | Question | Finding and root cause (before the fix) | Impact | Now |
|---|---|---|---|---|
| 1 | Why generic or unrealistic days? | `synthesizeHeuristicItinerary` was a fixed template, and production has no places data, so only its skeleton remained | Every trip looked the same | Each day is its own stretch of route |
| 2 | Why repeated driving slots? | Every day reset to 07:30, with one `DRIVE` item fixed at 60 minutes | A 9-hour route showed 1 hour of driving | Slots are computed from provider step durations |
| 3 | Missing departure or arrival? | A later day got a `DEPARTURE` only if a known stay existed; only the last day had an arrival, always at 18:30 | Days started nowhere and ended without a location | Every driving day has a start and an end point |
| 4 | Equal split? | **Yes.** `evenDailySplit` divided the totals by the day count | Unusable boundaries on routes with slow stretches | Split by drive time; short routes keep spare days free |
| 5 | Stops grounded in the route? | No. `Highway Corridor Sector N` used a point at a fixed share of vertices; places were cycled by day index | Named stops could be in the wrong order | Mid-route points are real geometry positions; places must project within 20 km of the route |
| 6 | AI rejected for unknown places? | **Yes.** `groundAiPlaces` rejected any item naming a place outside curated data. Production has none, so naming a town rejected the whole answer | AI was almost never shown (BUG-020) | The model writes only words; all earlier checks still run on anything it sends |
| 7 | Fallback produced generic sectors? | **Yes**, as above | Meaningless location names | Replaced with `Route km N` and a clear statement of what is unknown |
| 8 | Unsupported corridors honest? | Partly: nothing was invented, but nothing said why the plan was thin | Looked broken rather than limited | `placesSource` and an explicit notice. Real Kolkata–Siliguri run below |
| 9 | `startDate` consistent? | Captured and hydrated correctly, but `min(10)` accepted any text, `z.string()` on the itinerary, and an invalid date repeated on every day. The default used the UTC date, wrong before 05:30 IST | Bad dates accepted silently | Real calendar dates only; default uses India's date |
| 10 | Day count correct? | Count correct (1 to 7), but no check that the drive fits | 1,900 km in one day looked normal | `pace` flags LONG and EXCESSIVE and suggests a day count |
| 11 | Hardcoded assumptions? | **Yes.** 28 °C, AC on, 22 °C cabin, 75 kg per traveler, even though the form collects real values and the UI never sent them | Itinerary energy disagreed with `/routes/plan` | Sent and used. See limitation 5 |
| 12 | Consistent with the vehicle? | Not with the page's own result, for the same reason. `vehicleInputsConfirmed` was always false, so stops never appeared | Plan never showed charging stops | Same policy and energy as `/routes/plan` (tested); stops sit on the day that reaches them |
| 13 | Times and dates correct? | Departure always 07:30, arrival always 18:30. `formatTimeSlot` read hour 36 as AM. `computeDateOffset` mixed UTC and local time | Times unrelated to the route | Departure from input or labelled assumption; calendar arithmetic in UTC; past-midnight days flagged |
| 14 | UI matches the backend? | **No.** `ItinerarySection` rendered neither `date`, `distanceKm`, drive time nor `summary`, and showed "Day 1 · Day 1: departure day" | Users never saw dates or distances | All shown, with notices |
| 15 | Provider unavailable? | Route: explicit error. Stations: `FAILED`. Weather: `UNAVAILABLE`, **but a date outside the forecast window silently got the first forecast entry**. AI: template | Wrong-date weather | Out-of-window dates are `UNAVAILABLE`; the rest are kept and tested |

Also removed: template costs (₹200 toll per day, meal and hotel amounts by budget tier), and the "Guaranteed
Charging Bays" headline.

## Algorithm

Rules are in `DAY_PLANNING_RULES`. These are **product rules, not route facts**, and the owner may want to tune them.

| Rule | Value |
|---|---|
| Target driving per day | 6 h |
| Long day | over 8 h |
| Excessive day | over 10 h |
| Break after continuous driving | 2 h 30 m, for 20 min, skipped if under 30 min of driving remains |
| Minimum rest duration for timer reset | 20 min (stops < 20 min do not reset the continuous driving timer) |
| Default departure, if none entered | 08:00, reported as `PLANNING_ASSUMPTION` |

1. **Geometry validation & fail-fast.** Coordinates are validated before processing (rejecting empty arrays, single points, non-finite values, and coordinates out of geographic bounds). Throws typed `InvalidRouteGeometryError`, mapped to HTTP 400 `BadRequestError(INVALID_ROUTE_GEOMETRY)`.
2. **Route axis.** `RouteAxis` maps route km to geometry and to cumulative drive time, using provider steps and
   scaling exactly to provider totals. `pointAtKm` safely clamps coordinates to ensure it never returns undefined.
3. **Driving days & boundary monotonicity.** `drivingDays = min(days requested, ceil(total drive / 6 h))`, at least 1. Boundary snapping strictly enforces positive km and minutes per segment, preventing boundary collisions and zero-distance driving days. Totals telescope exactly to provider totals.
4. **Time & rest accounting.** Uses absolute elapsed minutes internally. `computeEventClockTime` tracks calendar dates across midnight, month ends, and leap years. Rest duration is separated from continuous drive time: stops only reset the rest timer if they meet the configured 20-minute threshold or have an explicit rest flag.
5. **Timeline.** Departure, then drive stretches interrupted by stops in route order and suggested breaks. `validateTimelineEntries` verifies that entries are strictly non-overlapping and chronologically monotonic.
6. **Stops.** A charging stop is projected onto the route and placed on the first day reaching it (with confirmed inputs only). A stay is used only within 30 route km of the day's end.
7. **Overnight honesty.** Unconfirmed overnight points are explicitly labelled with notice that SafarAI has no verified accommodation or rest facilities on record and that the traveler must arrange lodging. No fake hotel names, amenities, or availability claims are ever produced.
8. **Short routes & flexible days.** Non-driving days at the destination emit a structured `REST_STOP` flexible-day item rather than empty lists, preventing blank screens while avoiding fabricated activities.

## AI boundary

AI text can never change an item, time, distance, cost or charging fact. The title, themes and notes pass the
DEC-055 narrative charging guard, and an answer failing any check is discarded whole. A note stating a distance or
duration is dropped, not edited. Any failure leaves the complete deterministic plan.

**Known weakness:** the prompt forbids naming towns or venues outside the provided data, but only charging claims are
enforced in code. In the real run, notes spoke generally of "scenic nature spots" in Nashik. They are labelled as AI,
but this is unverified colour. See backlog P2.

## Real provider evidence (2026-11-07)

Ola Maps and Gemini were real. `DATABASE_URL` and `REDIS_URL` pointed at nothing, so no shared data was touched.

**Kolkata → Siliguri, 2 days, leaving 07:00 (572.31 km, 545 min)**

| Day | Date | Stretch | Drive | Timeline |
|---|---|---|---|---|
| 1 | 20 Nov | km 0 to 259 | 259.1 km, 4h 33m | Leave 07:00, break at km 117, end of day at km 259 by 12:03 |
| 2 | 21 Nov | km 259 to 572 | 313.2 km, 4h 32m | Set off 07:00, break at km 436, arrive 12:02 |

The two days have equal drive time but differ by 54 km, because the provider's first stretch out of Kolkata is
slower. An even split would have shown 286 km each.

**Kolkata → Siliguri, 1 day:** `pace: LONG`, 9h 5m driving, three breaks, arrive 17:15, suggests 2 days.

**Pune → Nashik, 3 days (214.34 km, 254 min):** one driving day, then two no-driving days, not three 71 km fragments.

All three runs: `places=UNAVAILABLE`; elevation 503, so charging `UNAVAILABLE` / `DEPENDENCY_UNAVAILABLE` with
requirement `UNKNOWN`. Gemini: 2 of 3 accepted; 1 HTTP 503 fell back to the deterministic plan.

## Known limitations

1. **No town names.** End-of-day points are `Route km N`. Naming them needs reverse geocoding: a new provider call, needing approval.
2. **No road names with Ola Maps.** The adapter leaves `roadName` null, so "via …" appears only with OSRM.
3. **No restaurants, hotels or sights in production:** no verified places provider. The plan says so.
4. **Multi-day EV state of charge is simplified.** Charging stops assume one continuous drive; overnight charging is not modelled, so SOC is shown only at the first departure and at charging stops.
5. **The assumed energy run still exists** for an EV request sent without `drivingConditions` (such as `GET /trips/:id`). It is labelled `PLANNING_ASSUMPTION`, unconfirmed, and itemises no stops. Removing it changes the charging notice contract, so it needs approval.
6. **Conditions are not stored with the intent.** They live in the URL and on the device. A shared link keeps them; a plan reopened elsewhere asks again.
7. **Drive times exclude traffic and stops**, and arrival is not checked against daylight.
8. **Interests and food preferences affect only AI notes**, because no places data exists to filter.
