# Trip planning and charging

Use the [API reference](02-api-contracts.md) for methods and permissions. A route describes roads. The energy model evaluates a vehicle on those roads. Discovery finds possible stops. Only the charging planner assesses a stop sequence.

## From search to route

- A traveler selects coordinates through server-side Ola place lookup with Photon as a secondary geocoder. Browser map rendering uses Leaflet and OpenStreetMap tiles.
- The preview calls [trip-estimates.ts](../../backend/src/services/trip-estimates.ts). Great-circle distance times 1.25, rounded to whole kilometres, is a rough estimate. Invalid or sub-kilometre estimates return no preview. Never use this number as measured road distance.
- The [intent service](../../backend/src/services/trip-access.service.ts) stores the submitted plan under a random `intent_` identifier. It checks owner scope on retrieval. Device-specific conditions need to be available when opening a link on a different device.
- [RoutingService](../../backend/src/services/routing.service.ts) validates a fresh Redis result or asks Ola Maps for route geometry, steps, distance and time. The provider factory registers Ola only. An OSRM adapter in the repository does not enable failover. A failed request with no usable cache returns an explicit route error.
- Defaults in [server configuration](../../backend/src/config/index.ts) include an 8,000 ms routing deadline and 1,800 second cache TTL. The TTL is configurable up to 1,800 seconds. An invalid cached response is a miss.

## Energy and uncertainty

[RouteService](../../backend/src/services/route.service.ts) resolves the starting charge and rated capacity. A saved vehicle needs an authorised account. Only supported vehicle facts enter the plan. Preserve the source of each value, including estimates and assumptions.

| Input | Meaning |
| --- | --- |
| Rated capacity in kWh | Entered value or authorised vehicle capacity |
| Usable fraction | Defaults to 0.92, configurable. This is a planning allowance. |
| Base consumption | Explicit consumption or a labelled 0.145 kWh/km default, equivalent to 14.5 kWh/100 km |
| Starting charge and reserve | State of charge in percent. The predictor defaults to a 15% reserve. |
| Segment inputs | Road distance, duration and speed, temperature, cabin demand, payload and available elevation |

[RangePredictor](../../backend/src/domain/prediction/range-predictor.ts) adds rolling, speed, net elevation and cabin/electronics energy per step. It adjusts climbing and recovery for efficiency and limits regeneration at high charge. Dividing net step energy by usable capacity and multiplying by 100 gives the charge consumed in percentage points. Check the unrounded reserve along the route. A later descent can mask an earlier breach.

**Worked example.** A 63 kWh battery with a 92% usable fraction gives 57.96 kWh. At 98% departure charge with a 15% reserve, the usable budget above reserve is 57.96 × (0.98 − 0.15) = 48.1068 kWh. A demand estimate of 87.67 kWh leaves a 39.56 kWh shortfall after rounding. This example does not predict the bill, charging losses or number of stops.

| Evidence | Formal assessment | Display behaviour |
| --- | --- | --- |
| Complete terrain, reserve breached | `REQUIRED` | Evaluate candidates. A station query can still fail separately. |
| Complete terrain, reserve respected | `NOT_REQUIRED` | Report the model result with its assumptions. |
| Missing or misaligned elevation | `UNKNOWN` and `NOT_MODELLED` | Preserve the terrain-free estimate. Warn when `belowReserveEstimate` is true. Offer discovery independently. |
| Non-EV plan | Charging section is inapplicable | Skip EV status and reserve claims. |

## Discovery versus a confirmed stop

[Discovery](../../backend/src/services/discovery.service.ts) combines configured feeds with the directory. It supports a point or an origin and destination. PostGIS checks the route corridor. External queries can simplify or sample the line and recheck hits against the original route. The service batches up to four lookups, preserves successful results on partial failure, merges duplicates and returns up to 50 primary results. With a plug filter, unverified plugs stay separate. The largest displayed gap is a distance along the line, including endpoints. It is neither battery range nor proof of complete coverage.

[CorridorFinder](../../backend/src/domain/routing/corridor-finder.ts) evaluates the charge profile, projected position, reserve and connector evidence. Confirming a chain requires verified access and connector data, known power, precise positions and a feasible continuation. Default trust does not verify access or connectors. A discovery match cannot silently become a confirmed stop. Missing detour values remain unknown. Read [charging discovery](CHARGING-DISCOVERY.md) for source limits and [local holds](CHARGING-HOLD-MANAGEMENT.md) for slot semantics.

## Itinerary and costs

[Day planning](../../backend/src/domain/routing/day-planner.ts) uses provider geometry and step times, a six-hour daily target and long-day thresholds of eight and ten hours. A suggested 20-minute break follows 150 minutes of continuous driving subject to proximity rules. A kilometre marker is a route position. It does not identify a verified hotel. Weather depends on forecast coverage.

[Itinerary generation](../../backend/src/services/ai-planning.service.ts) can add bounded narrative to the deterministic schedule. Reject unsupported figures, place names or claims using the [narrative checks](../../backend/src/domain/routing/itinerary-narrative-boundary.ts). Model failure must leave the underlying schedule usable.

For cost, send distance, efficiency and the traveler's price to the backend. EV quantity is km × kWh per 100 km ÷ 100. Petrol quantity is km ÷ km per litre. Multiply by the user rate. A blank price leaves cost unknown. Zero is an explicit price. The simple rate calculation excludes changing tariffs and charging losses.
