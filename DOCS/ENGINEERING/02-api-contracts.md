# API contracts

The [Express router](../../backend/src/routes/index.ts) mounts 65 method and path pairs under `/api/v1`. Prefix every HTTP path below once. The trip and expense routers share a prefix. Look up request types in [shared contracts](../../packages/types/src) and resource checks in the [services](../../backend/src/services).

## Calling conventions

- **Optional** permits guests. A supplied identity can change the result. A private resource still needs its owner. **User** requires a valid bearer access token. Station and fleet administration require `STATION_ADMIN` and `FLEET_MANAGER` respectively.
- Send JSON for request bodies. Enable credentials for cookie flows. Refresh uses the HttpOnly cookie on the auth path. Never place tokens in query strings.
- Normal successes carry `success` and `data`. Failures generally carry `success: false` and an `error` with a code and message. Preserve request IDs for diagnostics. Health endpoints return their own status objects. Check the HTTP status and content type before reading a body.
- Handle validation errors (400), missing credentials (401), forbidden access (403), missing or concealed records (404), conflicts (409), rate limits (429) and dependency failures separately. Do not turn failures into successful empty arrays.

## Endpoints

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /auth/register` | Public | Create a traveler account. |
| `POST /auth/login` | Public | Verify credentials and issue a session. |
| `POST /auth/refresh` | Cookie | Rotate the refresh token and issue access. |
| `POST /auth/logout` | Cookie | End the session and clear the cookie. |
| `POST /auth/forgot-password` | Public | Request password recovery when configured. |
| `POST /auth/reset-password` | Recovery token | Consume the reset token. |
| `GET /auth/me` | User | Read the account. |
| `PATCH /auth/me` | User | Update permitted profile fields. |
| `GET /auth/me/privacy` | User | Read privacy details. |
| `POST /auth/me/privacy/deletion` | User | Request deletion review. This does not immediately erase records. |
| `GET /health` | Public | Dependency summary, UP or DEGRADED. |
| `GET /health/live` | Public | Process liveness, ALIVE and uptime. |
| `GET /health/ready` | Public | Readiness, 200 READY or 503 NOT_READY. |
| `POST /routes/estimate` | Optional | Rough preview or rate-based cost. |
| `POST /routes/plan` | Optional | Evaluate the road plan, energy and charging with vehicle inputs. |
| `POST /routes/calculate` | Optional | Return the routing outcome plus rounded distance and duration totals. |
| `GET /vehicles` | Optional | List owned vehicles. Guests receive an empty list. |
| `GET /vehicles/:id` | User | Read one owned vehicle. |
| `POST /vehicles` | User | Add a vehicle. |
| `PATCH /vehicles/:id` | User | Edit an owned vehicle. |
| `DELETE /vehicles/:id` | User | Remove an owned vehicle subject to reference checks. |
| `POST /trips/intent` | Optional | Store a temporary trip intent. |
| `GET /trips/intent/:sessionId` | Optional | Restore the intent in its access scope. |
| `POST /trips/live` | User | Start a live trip from an intent. |
| `GET /trips/:tripId/live` | User | Read the authoritative live snapshot. |
| `POST /trips/:tripId/transition` | User | Apply a lifecycle event with a version check. |
| `POST /trips/:tripId/location` | User | Submit a location for the tracked trip. |
| `POST /trips/:tripId/complete` | User | Record post-trip measurements after completion. Use transition to end tracking. |
| `GET /trips/:tripId/summary` | User | Read the trip summary. |
| `GET /trips/:tripId/journal` | User | Read the private journal. |
| `PUT /trips/:tripId/journal` | User | Save the private journal. |
| `GET /trips/:tripId` | Optional | Resolve a permitted intent or saved trip. |
| `POST /trips` | User | Record a trip. |
| `GET /trips` | User | List the account’s trips with validated query parameters. |
| `POST /stations/discover` | Optional | Discover nearby or along-route listings and coverage. |
| `POST /stations/reports` | User | Queue a public-location report for review. |
| `GET /stations` | Optional | Browse the station directory by text or location. |
| `GET /stations/bookings/my` | User | List this account’s charging holds. |
| `GET /stations/admin/mine` | Station admin | List managed stations. |
| `GET /stations/:id` | Optional | Read a directory station. |
| `GET /stations/:id/slots` | Optional | Inspect local time slots. |
| `POST /stations/:id/book` | User | Request a local slot hold. |
| `DELETE /stations/bookings/:id` | User | Cancel an owned hold by booking ID. |
| `POST /stations` | Station admin | Create a managed station. |
| `PUT /stations/:id` | Station admin | Update station details. |
| `PATCH /stations/:id/status` | Station admin | Set station status. |
| `GET /battery/my` | User | Read primary vehicle battery health. |
| `GET /battery/vehicle/:vehicleId` | User | Read battery history for an owned vehicle. |
| `POST /battery/vehicle/:vehicleId/logs` | User | Add an authorised vehicle observation. |
| `GET /battery/fleet/:fleetId` | Fleet manager | Read the permitted fleet view. |
| `POST /places/search` | Optional | Resolve place input to candidate locations. |
| `GET /places/corridor` | Optional | Query corridor places. |
| `GET /safety/corridor` | Optional | Query corridor safety information. |
| `POST /itinerary/plan` | Optional | Generate a day plan with optional narrative. |
| `GET /itinerary/weather` | Optional | Request weather within forecast coverage. |
| `POST /sos` | User | Record a private SOS incident. |
| `GET /sos/helplines` | Public | Read the helpline list. |
| `GET /sos/:id` | User | Read an owned incident before expiry. |
| `POST /copilot/query` | Optional | Ask the assistant with scoped context. |
| `GET /copilot/trips/:id` | User | Resolve an owned travel record to a display label. |
| `GET /copilot/context` | Optional | Read permitted assistant context. |
| `POST /trips/:tripId/expenses` | User | Add an expense. |
| `GET /trips/:tripId/expenses` | User | List expenses in scope. |
| `GET /trips/:tripId/expenses/settlement` | User | Calculate settlement balances. |
| `DELETE /trips/:tripId/expenses/:expenseId` | User | Delete a scoped expense. |

## Discovery and cost examples

Send this body to `POST /stations/discover`. Remove `destination` for nearby discovery.

```json
{
  "kind": "chargers",
  "origin": { "latitude": 26.85, "longitude": 80.9995 },
  "destination": { "latitude": 22.5892, "longitude": 88.3433 },
  "radiusKm": 25,
  "connectors": []
}
```

The [schema](../../packages/types/src/discovery.ts) rejects the zero-coordinate pair, accepts at most five connectors and defaults the radius to 25 km. Use whole kilometres from 1 to 50 nearby or 1 to 25 along a route. Other kinds are `tourist_attraction`, `restaurant`, `lodging` and `hospital`.

Read `data.items` alongside `sources`, `failedSources`, `limited`, `placesEnabled` and `largestGapKm`. At most 50 main results and 10 separate `unverifiedPlugs` can appear. Nullable road distance, duration, power and observation fields mean unknown. Only a local station ID can lead into the local hold flow.

For `POST /routes/estimate` a cost request uses strings for efficiency and price.

```json
{"kind":"cost","mode":"EV","km":200,"efficiency":"15","price":"12"}
```

This gives 30 kWh and ₹360. The [planning guide](03-trip-planning.md) explains why this differs from the thermal and terrain model.

## Live synchronization

1. Send `intentSessionId` and, optionally, an owned `vehicleId` to `POST /trips/live`. Use the returned trip ID for subsequent reads and writes.
2. Read `stateVersion` from the latest snapshot. For example, when an active trip has version 3, a pause request to `POST /trips/:tripId/transition` is `{"to":"PAUSED","expectedVersion":3}`. Refresh after a conflict. Valid targets depend on current state.
3. A position must be at most two minutes old, at most five seconds in the future and have reported accuracy within 1,000 metres. The server accepts at most one fix per trip every five seconds. Denying GPS permission must never create a synthetic location.
4. Complete tracking with a transition to `COMPLETED`. Only then submit measured values to `POST /trips/:tripId/complete`.

The [live contract](../../packages/types/src/trip/live.ts) separates REST state changes from Socket.IO updates. Join or leave authorised trips with `trip:join` and `trip:leave`. Reconcile `trip:state` and `trip:location` against the snapshot after reconnecting. A station occupancy event is a reason to refetch. A client cannot use it as confirmation of a booking.

## `POST /itinerary/plan`: changes in DEC-072

All additions are optional, so existing callers and itineraries stored before this change still parse.
**One deliberate tightening:** `startDate` must now be a real `YYYY-MM-DD` calendar date on both this endpoint and
`POST /trips/intent`. Text like `not-a-real-date` or `2026-02-31` was accepted before and now answers 400.

### Request additions

```ts
departureTime?: 'HH:mm';              // Absent: the response reports a planning assumption
drivingConditions?: {                 // Same bounds as POST /routes/plan
  ambientTemperatureC: number;        // -30..60
  hvacActive: boolean;
  targetCabinTempC?: number;          // 16..30, required while hvacActive (400 otherwise)
  payloadKg: number;                  // 0..1000
  baseConsumptionKwhKm?: number;      // > 0
  safetyMarginPercent?: number;       // 5..30
};
```

With `intentSessionId`, the stored intent supplies the route, dates, preferences and vehicle facts. The body cannot
override those. Its `departureTime` applies if sent; otherwise the stored one does. `drivingConditions` and
`supportedConnectors` come from the body, because intents do not store them.

### Response additions

```ts
pace?: { status: 'COMFORTABLE' | 'LONG' | 'EXCESSIVE'; longestDayDriveMinutes; drivingDays; noDrivingDays; suggestedMinimumDays };
departure?: { time: 'HH:mm'; source: 'USER_PROVIDED' | 'PLANNING_ASSUMPTION' };
energyConditions?: { source: 'USER_PROVIDED' | 'PLANNING_ASSUMPTION'; ambientTemperatureC; hvacActive; targetCabinTempC; payloadKg };
placesSource?: 'UNAVAILABLE' | 'DEMO_SEED';
days[].narrative?: string;            // AI note; never a figure, time or charging fact
days[].segment?: {
  kind: 'DRIVING' | 'NO_DRIVING'; startKm; endKm;
  start: { name: string | null; roadName: string | null; coordinates };
  end:   { name: string | null; roadName: string | null; coordinates };
  roads: string[]; endsNextDay: boolean;
};
```

### Behaviour changes for existing fields

| Field | Before | Now |
|---|---|---|
| `days[].distanceKm`, `estimatedDriveTimeMinutes` | Route total divided by days | That day's stretch; 0 on a no-driving day; days sum to the route total |
| `days[].items` | Fixed template | Timeline from drive times; **may be empty** on a no-driving day |
| `items[].estimatedCost` | Template amounts for tolls, meals, stays | `null` (UNKNOWN) unless sourced, such as a known charging tariff |
| `totalEstimatedCost` | Mostly template amounts | Sum of known costs only, often 0 |
| `days[].theme`, `summary` | AI could write `summary` | `summary` is always the planner's; AI can write `theme` and `narrative` |
| `generatedBy` | Who wrote the itinerary | `AI` means AI wrote the title, themes and notes only |
| `chargingNotice.vehicleInputsConfirmed` | Always false in production | True when `drivingConditions` were sent |

`GET /itinerary/weather` with a `date` outside the forecast window now reports weather `UNAVAILABLE` instead of
another day's forecast. `modeHeadline` no longer claims "Guaranteed Charging Bays".
