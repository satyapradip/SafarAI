# Final privacy and accessibility review

## Data and user controls

| Area | Implementation | Remaining acceptance |
| --- | --- | --- |
| Legal pages | Public `/privacy` and `/terms` enumerate actual practices and service limits. The footer and registration link to them. Terms cover operator payments where users buy charging separately. | Operator identity, general privacy contact, liability and dispute wording require legal review before publication. |
| Consent and cookies | Registration has an unselected required terms acknowledgement. There is no routine marketing or optional analytics consent because those integrations are absent in this candidate. The HTTP-only refresh cookie is necessary for sign-in. | Document the approved terms version and any evidence the operator needs to retain. Re-audit for analytics, ads or tracking before adding consent controls. |
| Account data request | Profile submits and reads a timestamp for the authenticated account. Repeat requests preserve the original timestamp. The response and interface describe the request as pending. | Operations must assign a reviewer, confirm identity and applicable exceptions, handle third-party requests where applicable, revoke sessions, remove eligible records and document backup retention. |
| SOS and trip location | Latest Live Trip position is retained during the lifecycle and cleared on completion or cancellation. A confirmed incident saves account ownership, location and timestamps only, expires after 24 hours, and is purged in batches. | Validate retention and database failure handling on the target infrastructure. |
| Expense and journal | Owner-scoped Postgres rows or trip fields. One private note per trip. Receipt links are accepted only as HTTP(S) metadata by the compatibility API. The expense interface sends the entered amount, category and current account identity for a personal split. | Verify cascades, continuation after service restart and retention. |
| Children, email and payments | The app has no age-specific onboarding, marketing subscription workflow or payment processor. | Establish target audience and applicable legal requirements before any age gate or parental consent work. Revisit unsubscribe and refunds if those product capabilities are introduced. |

Operators can locate pending requests on the approved database using `SELECT id, data_deletion_requested_at FROM users WHERE data_deletion_requested_at IS NOT NULL ORDER BY data_deletion_requested_at;`. A timestamp confirms receipt of a request. A release owner must establish a separate documented process for verified completion and retention exceptions.

## Third-party data inventory

| Dependency or service | Data and purpose | Location |
| --- | --- | --- |
| Ola Maps and Photon | Places the traveler searches, plus route coordinates for configured routing providers | Search requests and server adapter. The browser key is a separate public credential. |
| OpenStreetMap and CARTO | Tile coordinates, normal request metadata, tile attribution | Map components and attribution constants |
| Open-Elevation and OpenWeather | Coordinates relevant to route elevation and corridor weather | Server provider boundary, bounded requests and cached weather |
| Gemini | Prompt and applicable journey context | Server only. Deterministic planning remains available without generated narrative. |
| Open Charge Map | Station directory and source license metadata | Explicit server worker. Traveler account data is not part of its directory scan. |
| Fonts and analytics | Bundled WOFF2 and licenses. No external font call at build or runtime. No optional analytics SDK found in the current client. | Frontend assets and production dependency inventory |

## Accessibility scope

Semantic landmarks, route titles, focus indicators, field labels and error announcements use existing primitives. The redesign preserves keyboard behavior, includes a reduced-motion fallback and uses system light or dark mode. Main planner and profile actions have larger mobile targets. Demo place thumbnails use Next.js Image and decorative empty alt text because the place name already appears next to the image.

Primary actions use dedicated deep-blue fill and hover tokens in both themes. Against white text, the four fill and hover combinations exceed 9:1 contrast. Chrome confirmed the landing planner button's hover colors in both themes.

Chrome fixture coverage and remaining issues are recorded in [test evidence](FINAL-TEST-EVIDENCE.md). Full WCAG 2.2 AA conformance requires manual assistive-technology and contrast review on the deployed product.
