# API contracts

This document preserves earlier contract analysis. See the [current mounted API inventory](../../AUDIT/FINAL-BACKEND-VERIFICATION.md).

Base path `/api/v1`. Responses use `{ success, data }` or `{ success: false, error: { code, message, details? } }`.
Contracts live in `packages/types`. Another user's resource answers 404, like a missing one.

## Endpoints

| Method and path | Access | Purpose |
|---|---|---|
| `POST /auth/register`, `/auth/login`, `/auth/refresh` | Public, rate limited | Account and session |
| `POST /auth/logout`, `GET /auth/me` | Public / authenticated | End session; current user |
| `POST /trips/intent`, `GET /trips/intent/:id` | Optional auth | Store and read a plan (24 h, Redis) |
| `POST /routes/plan` | Optional auth, rate limited | Route, energy, charging |
| `POST /routes/calculate` | Optional auth, rate limited | Provider route only |
| `POST /itinerary/plan` | Optional auth, rate limited | Day-by-day plan |
| `GET /itinerary/weather` | Optional auth, rate limited | Corridor forecast |
| `GET /trips/:id` | Optional auth, rate limited | Itinerary for an intent session (no conditions, so unconfirmed) |
| `GET /trips`, `POST /trips` | Authenticated | History (no pagination); completed-trip log |
| `POST /trips/live`, `GET /trips/:id/live` | Owner | Start and read a Live Trip |
| `POST /trips/:id/transition`, `/location` | Owner, rate limited | Lifecycle with `expectedVersion`; location |
| `POST /trips/:id/complete`, `GET /trips/:id/summary` | Owner | Post-trip metrics (process memory) |
| `/trips/:id/expenses` (`GET`, `POST`, `DELETE`, `settlement`) | Owner | Expenses (process memory) |
| `GET /stations`, `/stations/:id`, `/stations/:id/slots` | Optional auth | Search needs a location or name |
| `POST /stations/:id/book`, `DELETE /stations/bookings/:id`, `GET /stations/bookings/my` | Authenticated | Local booking, **not a charger reservation** |
| `POST`, `PUT /stations`, `PATCH /stations/:id/status`, `GET /stations/admin/mine` | `STATION_ADMIN` | Station admin (deferred) |
| `GET /vehicles`, `GET /vehicles/:id` | Optional / authenticated | Read only; no create, update or delete |
| `GET /battery/my`, `/battery/vehicle/:id`, `POST /battery/vehicle/:id/logs` | Authenticated | Health; log ingest has no UI |
| `POST /sos`, `GET /sos/:id` | Authenticated, rate limited | Incident record; never dispatches |
| `GET /sos/helplines` | Public | 112 and NHAI 1033 |
| `POST /copilot/query`, `GET /copilot/context` | Optional auth, rate limited | Copilot |
| `GET /places/corridor`, `/safety/corridor` | Optional auth | 503 in production: no verified source |
| `GET /health` | Public | Liveness and readiness |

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
