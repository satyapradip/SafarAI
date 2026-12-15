# SafarAI design context

SafarAI helps EV travelers plan a route, compare charging stops and review their trips. The Next.js frontend uses React, TypeScript and Tailwind CSS.

Use [the project design guide](../DOCS/DESIGN.md) and [shared tokens](../frontend/src/styles/tokens.css) for application screens. Keep both light and dark themes legible.

## Landing page

Cinematic Himalayas, Rajasthan and Goa, with independent trip inputs, a winding-road mark and reduced-motion alternatives. The scene changes every ten seconds. Keep the trip form mounted across changes. Give the assistant its own place in navigation and in the page below the hero.

## Interaction

Keep route edits intact when scenery changes. Honor reduced motion and provide manual scene controls. Keep controls clear of route fields and the primary action.
