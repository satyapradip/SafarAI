# Final frontend redesign

SafarAI’s shared tokens use beige for the light canvas, black for the dark canvas, and deep blue for section backgrounds and actions. The sun and moon toggle follows the device setting initially and remembers an explicit choice. Open rows and dividers replace many landing and dashboard boxes. Frosted surfaces mark the navigation, trip starter, and featured dashboard journey. The logo and favicon share an S-shaped route mark. Space Grotesk sets headings and navigation, Inter sets body text, and Instrument Serif italic accents the landing headline.

| Surface | Candidate behavior and design |
| --- | --- |
| Landing and account entry | The illustrative EV photograph fills the desktop hero and spans the phone layout. The glass journey starter hands both places to the planner. Account and legal screens also expose the theme toggle. |
| Dashboard and profile | Shared navigation and cards, recorded-trip values including zero, garage writes, profile update and a confirmed privacy-request panel. |
| Journey planner and results | Existing route and deterministic energy flows, verified input handling and truth states. The legacy estimator labels conditions and requires explicit confirmation. |
| My trips and saved details | Filtered/paged history, recorded measurements with decimals, server-confirmed edits, an owned journal and saved expenses on the existing detail route. |
| Live Trip and SOS | Stage transitions preserve server authority. Driving controls stay focused, and optional private SOS saves follow explicit confirmation. |
| Chargers and local holds | Shared surfaces, filters, station details and role-scoped admin forms. Local hold and operator availability distinctions remain visible. |
| Battery and fleet | Recorded evidence and unknown states, with ownership and fleet boundaries preserved. |
| Places, weather and CoPilot | Features stay on their existing trip and assistant surfaces. Unsupported provider states are visibly unavailable. |
| Legal and recovery routes | Public privacy and terms, real footer links, current year, clickable logo, metadata and an existing custom 404. |

The old page specification describes multiple duplicate or future routes, a ceremonial post-trip certificate and simulated telemetry. Current routes prioritize the checked-in page inventory and product scope. Journal and expense tools use the existing trip-detail route. Separate place, weather, onboarding and advanced journal URLs are deferred because the active workflows already have entry points. [Current route inventory](../DOCS/PAGES.md)

The hero image was created with the built-in ImageGen tool and bundled as `frontend/src/assets/ev-road-hero.webp`. Prompt direction was a photorealistic editorial image of one unbranded navy EV on a highway in beige Deccan-style hills, with warm light, no text and no claims about a real route. The figure labels it as illustrative.
