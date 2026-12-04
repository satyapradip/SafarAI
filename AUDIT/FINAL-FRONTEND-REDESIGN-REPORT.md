# Final frontend redesign

SafarAI’s shared tokens use beige as the main daytime surface, near-black at night, and deep blue for actions and focus. The shell, auth, account, trip, station and administrative surfaces share the palette and existing primitives. Translucent navigation and restrained scroll motion leave forms and data tables visually quiet. Inter and Space Grotesk provide the main hierarchy. Instrument Serif italic appears in the landing headline. All three are bundled and licensed.

| Surface | Candidate behavior and design |
| --- | --- |
| Landing and account entry | Updated responsive EV heading and journey starter, lightweight editorial image, accessible form fields, real privacy and terms links. |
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
