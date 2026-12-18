# Feature and page guide

The [Next.js page tree](../../frontend/src/app) has 26 page entries at `87aaab8`. Route groups such as `(dashboard)` organise files and do not appear in URLs. Some pages are visible to guests while individual actions require sign-in. Check access on the [API](02-api-contracts.md) even when a navigation item is hidden.

## Page inventory

| Browser path | Purpose | What to check |
| --- | --- | --- |
| `/` | Scenic landing page and trip entry | Responsive scenes, theme and reduced motion. Start with two places. |
| `/login` | Sign in | Returning users can recover a valid session. An idle session must sign in again. |
| `/register` | Create an account | Invalid details and duplicate accounts receive clear responses. |
| `/forgot-password` | Request recovery | Mail delivery depends on server configuration. |
| `/reset-password` | Redeem recovery token | Reject expired or previously used tokens. |
| `/dashboard` | Account overview | Check empty states against the signed-in account. |
| `/profile` | Personal details, garage and privacy | Add and edit a vehicle. Handle conflicts on deletion. Deletion requests enter review. |
| `/battery` | Personal battery records | Distinguish recorded observations from predictions and missing data. |
| `/fleet/battery` | Fleet battery view | Check fleet manager access on the API. |
| `/trips/plan` | Current planning wizard | Guests can select places, set EV inputs and request a preview. |
| `/trips/[id]` | Plan details | Read the route, assumptions, warnings, optional station results and day plan. |
| `/trips/[id]/live` | Tracking | Sign in to start. Check pause, resume, finish and denied location permission. |
| `/trips/[id]/summary` | Post-trip review | Keep estimated values separate from submitted metrics, expenses and journal. |
| `/trips` | Trip history | Read only the account’s saved trips. |
| `/trips/itinerary` | Compatibility entry | Resolves a target trip and redirects to its details. |
| `/routes/planner` | Earlier planner | Check compatibility separately. Direct new users to `/trips/plan`. |
| `/stations` | Search charging locations | Distinguish the local directory from multi-source discovery. |
| `/stations/[id]` | Directory entry | Check connectors, evidence and whether local slots exist. |
| `/stations/[id]/book` | Request a local hold | Sign in. Check conflicts and reconcile an uncertain request with My Charging Holds. |
| `/stations/bookings` | My Charging Holds | Show the owner’s records and eligible cancellation actions. |
| `/admin/stations` | Operator workspace | The station admin can manage authorised records. |
| `/admin/stations/new` | Add a managed station | Validate station details with station admin permissions. |
| `/sos` | Emergency contacts and incident recording | Helplines are public. Private records require authentication. |
| `/privacy` | Privacy information | Review alongside personal data controls. |
| `/terms` | Terms of use | Verify that the stated capabilities match the deployment. |
| `/404` | Explicit missing-page screen | An HTML error for an API call suggests a routing problem. |

## From guest plan to saved history

The [plan](03-trip-planning.md) starts with selected coordinates and preferences. A guest intent is temporary. A signed-in intent is scoped to its creator. Sharing a URL does not transfer ownership or grant another browser the original device’s local settings.

A saved vehicle supplies authorised values. Manual inputs let a guest plan without a garage. Battery logs describe individual observations. The range model uses planning inputs and road segments. Treat a recorded battery measurement, an assumption and an estimated arrival charge as three different values.

A signed-in traveler starts tracking from the intent. The server checks each lifecycle change. Only the latest location belongs to the active trip and the end transition clears it. Socket events prompt reconciliation. The tracking view provides telemetry without turn-by-turn navigation.

After completion, the traveler can submit measurements. The summary can then separate what the planner predicted from what the traveler recorded. A saved trip’s expenses persist in PostgreSQL. Intent expenses use temporary process storage. Settlement calculates balances without moving money. The journal is private to the trip owner.

## Charging decisions

| Traveler question | Where to look | Interpretation |
| --- | --- | --- |
| Will I breach my reserve? | Energy profile | A missing elevation profile leaves formal charging need unknown. The estimate can still warn about a shortfall. |
| Which stations might be nearby? | [Discovery](CHARGING-DISCOVERY.md) | Read source, freshness, compatibility and coverage. Results can be incomplete. |
| Can a sequence of stops work? | Charging planner | An assessed sequence needs evidence for the vehicle, connectors, access, power and continuation. |
| Can I hold a time slot? | [Hold management](CHARGING-HOLD-MANAGEMENT.md) | A supported local station can accept a 30-minute SafarAI hold. Operator confirmation requires separate evidence. |

Station reports enter a review path. An unreviewed submission cannot confirm a stop. Staff station management, station browsing and third-party evidence each have different access rules.

## Assistant and SOS

CoPilot uses the query and permitted travel context. The backend controls access to saved trip labels. Local responses are available. Optional language models can phrase supported information. Route geometry, range calculations and booking state come from their respective services.

SOS offers a helpline list and an authenticated private record with a 24-hour lifetime. Saving an incident does not contact an emergency service. Test the recording boundary with synthetic fixtures and avoid placing emergency calls.

[Architecture](01-system-architecture.md) · [Error handling](05-failure-and-security.md) · [Test evidence](06-testing-evidence.md)
