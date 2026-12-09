# Charging hold management

Signed-in users can open **My charging holds** from the charging station directory or a successful hold confirmation. The list shows station name, the vehicle, the stored slot interval, creation time, the record reference and its provenance. The **View station** link opens the current station record. A history row cannot establish current charger availability, a specific connector, or operator confirmation. Connector and physical bay IDs are absent from the session DTO.

## Frontend

- `/stations/bookings` is protected by the existing application shell and sign-in return path. The route renders `ChargingHoldHistory`.
- The history and operation caches are in memory and scoped to the signed-in account and session epoch. Each hold has its own operation guard. Navigating away and back preserves unresolved operations. Sign-in and sign-out clear the caches, and late responses from the previous session cannot update the new account. History responses containing another account's record are rejected before they reach the cache. Full page reloads, other tabs, and other devices start with a separate cache and rely on the backend conditional update to protect persisted state.
- Loading, empty, offline and error states are explicit. Offline history hides cached rows and offers retry. Reconnect starts a fresh read. Retry or sign in again as indicated by API errors. Missing values remain unavailable. Timestamps show the viewer's time zone.
- Only a `BOOKED` record whose start is in the future can open the cancellation dialog. The display updates at the next slot-start boundary. The backend clock and database write decide eligibility when clocks differ.
- Offline confirmation closes the dialog with a message that nothing was sent. The existing API client dispatches a confirmed online DELETE directly, without a TanStack mutation queue. Reconnecting may refresh history. It never submits a cancellation.
- The dialog can close while the DELETE is pending. At the 10-second deadline, the page reports an unknown outcome and checks history. A transport error or unrecognizable response also leaves the outcome unknown. A still-`BOOKED` row is the latest committed snapshot and does not establish that the earlier DELETE failed. It stays protected even after repeated history refreshes, and other holds remain actionable.
- An already dispatched request can still return a terminal result after the deadline. The page closes its authorization retry window at the deadline. A recognized terminal rejection permits a new explicit confirmation only after fresh history shows the hold remains eligible. A confirmed cancellation keeps the guard until fresh history shows a recognized non-`BOOKED` status. The same authoritative state settles an unknown operation and retires its uncertainty notice; only a valid DELETE acknowledgement produces a success message, and a late acknowledgement updates feedback only if it still owns the active feedback slot and session epoch. A manual refresh sends GET.
- The booking confirmation displays the returned reference, station, start/end times and vehicle, with a link to history.

## Existing API contracts

Routes below are relative to `/api/v1`. Both require the existing authenticated session. The frontend reuses `apiClient` and its bearer token, refresh and normalized error handling.

| Endpoint | Request | Response and authorization |
| --- | --- | --- |
| `GET /stations/bookings/my` | No query or body | HTTP 200, `{ success: true, data: ChargingSessionDto[] }`. The API derives ownership from the verified subject and orders the caller's records by descending slot start. Returns station and vehicle identity and display names, slot start/end, status, timestamps, provenance and any eligible recorded financial/energy fields. The list sets `holdKind: UNKNOWN` and `operatorConfirmed: null` for persisted records because it has no persisted origin field. The response uses `Cache-Control: private, no-store`, including authentication and lookup failures. |
| `DELETE /stations/bookings/:id` | Charging-session UUID in the path, no body | HTTP 200, `{ success: true, data: { success: true, message: string } }`. The transaction locks the owned row before sampling the PostgreSQL clock once at full database precision. One conditional update matches ID, owner, `BOOKED` and `slotStartTime > decisionNow` and writes `CANCELLED`. A malformed, missing or other-account ID responds 404. An owned record at or after its start or in a non-`BOOKED` state receives 400 without changing status or `updatedAt`. A repeated request cannot apply a second transition. The result carries no updated DTO, so the client reloads the list. |
| `POST /stations/:id/book` | Existing body with owned `vehicleId`, ISO `slotStartTime` and supported `durationMinutes` string | HTTP 201 with a `ChargingSessionDto`. The creation response reports `LOCAL_HOLD` and `operatorConfirmed: false`. That proof applies to the creation response; the history endpoint retains unknown provenance. |

| Stored status | UI label | Cancellation |
| --- | --- | --- |
| `BOOKED` | Hold recorded | Available before the stored slot start only. |
| `ACTIVE` | Active record | Unavailable. |
| `COMPLETED` | Completed | Unavailable. |
| `CANCELLED` | Cancelled | Unavailable. |
| Unexpected value | Status unknown | Unavailable. |

## History, notification and release limits

- The interval boundary is strict. At the exact start, during the slot or after it ends, an owned `BOOKED` row remains part of history and cancellation is unavailable. No expiry status is synthesized. A rejected request leaves historical fields and local capacity unchanged.
- For historical records SafarAI cannot verify whether the charging operator confirmed the hold. The UI preserves that uncertainty. Capacity and live charger availability remain separate concepts.
- Cancellation acknowledges the committed database write. The post-commit station lookup and Socket.IO notification are best effort. A failure logs a safe operational warning and does not change the acknowledgement. Realtime messages preserve the existing unknown availability value.
- Operator reservations, payment and charger activation require authoritative integration and verification. The current workflow manages SafarAI records.
- The gated time-boundary and concurrency tests execute the SQL predicate against disposable PostGIS when explicitly enabled. See the implementation report for checks run and deployment limitations. [Implementation report](CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md)
