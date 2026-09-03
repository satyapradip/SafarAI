# SafarAI — Frontend Architecture, Production Design System & UI/UX Standard

This standard establishes the non-negotiable frontend engineering and visual design rules required to build, review, and ship production-grade, state-of-the-art web applications for the SafarAI platform.

---

## 1. Modern 3D Hero & Visual Centerpiece Standard

Every primary landing page, explorer cockpit, and major dashboard section MUST feature a breathtaking, modern centerpiece:
* **Spatial Depth & 3D Layering:** Implement CSS 3D perspective (`perspective: 1200px`, `transform-style: preserve-3d`) with layered depth planes. Foreground interactive cards or cockpit telemetry badges must float with subtle elevation above background gradients.
* **High-Impact Typography & Gradient Accents:**
  * Clean, geometric typefaces (`Outfit`, `Inter`, `Plus Jakarta Sans`).
  * Energetic gradient headlines (`bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-500 bg-clip-text text-transparent` or warm cream-to-amber on dark backdrops).
  * High-contrast text shadows (`drop-shadow-sm` or multi-layer glow) ensuring 100% legibility on any background.
* **Live Telemetry Badges:** Incorporate live status chips (e.g. `● Live Telemetry Active` with an animated pinging ring `animate-ping`) showing real-time road conditions, weather, or battery stats.
* **Dual Action CTAs:** Pair a primary high-energy button with tactile neo-brutalist shadow alongside a secondary frosted glass button with subtle border refraction.

---

## 2. Animated UI, Micro-Interactions & Physics Standard

* **Hardware-Accelerated Transforms:** All animated elements MUST strictly use GPU-composited CSS properties:
  * `transform: translate3d(...)`, `opacity`, `scale`.
  * Specify `will-change: transform` during active transitions and clean up afterwards.
  * Never animate costly layout-triggering properties (`width`, `height`, `margin`, `padding`, `top`, `left`).
* **Staggered Entrances:** Grids of cards, stations, waypoints, and telemetry metrics must animate into view sequentially (stagger delay `0.05s` to `0.08s`) rather than appearing abruptly as a monolith.
* **Physics-Based Spring Easing:** Use dynamic cubic-bezier curves (e.g. `cubic-bezier(0.16, 1, 0.3, 1)` or `cubic-bezier(0.34, 1.56, 0.64, 1)`) for tactile responsiveness.
* **Accessibility (`prefers-reduced-motion`):** All animations and transitions MUST be conditionally disabled or reduced to instantaneous opacity fades when `prefers-reduced-motion: reduce` is active.

---

## 3. Production-Grade Button & Interactive Elements Standard

All buttons across the application must adhere to the standardized component hierarchy:
* **Tactile Physics:**
  * **Rest State:** Crisp border, defined shadow (`shadow-[3px_3px_0px_0px_rgba(15,23,42,0.9)]` or `shadow-md`), high contrast.
  * **Hover State:** Elevation lift (`-translate-y-0.5`), specular edge highlight, and enhanced shadow depth.
  * **Active / Click State:** Tactile press displacement (`active:translate-x-[2px] active:translate-y-[2px] active:scale-[0.98] active:shadow-none`).
* **Loading & Submitting States:**
  * When executing async mutations (`isLoading` or `isSubmitting`), replace the button icon with an accessible loading spinner (`animate-spin`).
  * Retain fixed button width or min-width (`min-w-[140px]`) to prevent layout shifts during loading.
  * Disable interaction during submission (`disabled:cursor-not-allowed disabled:opacity-75`).
* **Focus Rings (WCAG AA):**
  * All interactive elements must show high-contrast focus rings:
  * `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900`.

---

## 4. Smooth Scrolling, Navigation Padding & Back-to-Top Standard

* **Native Smooth Scrolling:** Enforce `html { scroll-behavior: smooth; }` in global CSS.
* **Collision-Free Anchor Jumps:** Every anchor section must declare explicit scroll margin to avoid getting obscured by the sticky header:
  ```html
  <section id="features" class="scroll-mt-24 sm:scroll-mt-28">
  ```
* **Floating Back-to-Top Button:**
  * Floating action button (FAB) at `fixed bottom-6 right-6 z-40 sm:bottom-8 sm:right-8`.
  * Automatically transitions into view when user scrolls past 300px (`scrollY > 300`).
  * Features a frosted glass pill/circle, arrow icon (`ArrowUp`), smooth click physics (`window.scrollTo({ top: 0, behavior: 'smooth' })`), and tooltip hint.

---

## 5. Skeleton Loading Standard (Zero Blank Screens & Zero CLS)

* **Content-Matched Geometry:** Never display generic fullscreen loading spinners. Loading states must use content-shaped skeleton cards:
  * Route cards with skeleton polyline boxes, distance pills, and station tags.
  * Charging station list items with avatar skeletons, rating stars, and power badges.
  * Battery telemetry gauges with circular skeleton rings.
* **Shimmer Animation:** Skeletons must feature a subtle light-sweep shimmer gradient or `animate-pulse` with dark-mode safe neutral tones (`bg-slate-200 dark:bg-slate-800/80`).
* **Zero Cumulative Layout Shift (CLS):** Skeleton placeholders must match the exact height and aspect ratio of incoming content (`min-h-[220px]`, `aspect-video`).

---

## 6. Sticky Header & Dual Responsive Navigation Standard

### Laptop & Desktop Navigation (Sticky Glassmorphism)
* **Position & Backdrop:** `sticky top-0 z-50 backdrop-blur-xl bg-white/80 dark:bg-slate-900/80 border-b border-slate-200/50 dark:border-slate-800/50`.
* **Dynamic Scroll Elevation:** The header must detect scroll position and apply a deep boundary shadow once `scrollY > 20px`.
* **Active State Indicator:** Current route highlighted with a tactile background capsule or indicator pill (`bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 font-semibold`).
* **Quick Action Dock:** Contains quick action CTA (e.g. "Plan New Trip"), notification bell, and user avatar / profile menu.

### Mobile Navigation (Modern Bottom Dock)
* **Fixed Thumb-Friendly Dock:** `fixed bottom-0 inset-x-0 z-50 sm:hidden`.
* **Safe Area Padding:** Accommodates mobile browser address bars and iOS home indicators (`pb-safe pb-3 pt-2`).
* **Tactile Tabs:** 4 to 5 core navigation icons (Home, Route Planner, Stations, Battery Health, Profile) with active indicator glow, high-contrast labels, and haptic tap animations.
* **Drawer / Sheet Secondary Menu:** Secondary navigation links and user account settings must open in an animated slide-up bottom sheet.

---

## 7. Feedback Systems: Actionable Undo Toasts & Progress Bars

### Actionable Undo Toasts
* **Reversible State Changes:** Destructive or state-altering actions (e.g., cancelling a slot reservation, deleting a trip log, clearing waypoint draft) MUST spawn an actionable Undo Toast.
* **Countdown Progress Bar:** The toast must show a visual 5-second draining progress bar (`transition-all duration-5000 ease-linear w-0`).
* **Immediate Undo Action:** Tapping "Undo" immediately cancels the pending mutation and restores the previous UI state without reloading.

### Dynamic Multi-Step Progress Bars
* All multi-step flows (Trip Intent Wizard, Slot Booking, Onboarding) must include an interactive progress tracker:
  * Visual progress bar fill (`bg-emerald-500 h-1.5 transition-all duration-500 ease-out`).
  * Step indicator nodes (completed steps show checkmark `✓`, active step glows, upcoming steps are muted).
  * Estimated time to complete ("Step 2 of 4 • ~1 min remaining").

---

## 8. Form State Validation & Visual Feedback Standard

Every input, select, slider, and toggle must communicate unambiguous visual state:
* **Default State:** Subtle border, crisp typography, accessible placeholder text.
* **Focus State:** Luminous emerald ring (`ring-2 ring-emerald-500 ring-offset-2`).
* **Error State:**
  * High-visibility border (`border-rose-500 dark:border-rose-400`).
  * Subtle red tint background (`bg-rose-50/50 dark:bg-rose-950/20`).
  * Inline validation message with warning icon (`AlertCircle`) placed directly beneath the invalid input.
* **Success State:**
  * Validated confirmation ring (`border-emerald-500 dark:border-emerald-400`).
  * Trailing checkmark icon (`CheckCircle2`).

---

## 9. Media & Image Pipeline Standard (WebP / AVIF & Zero CLS)

* **Next-Gen Formats:** All photographic and raster graphics MUST be in `.webp` or `.avif` format. PNGs are reserved solely for transparent vector graphics where SVG cannot be used.
* **Next.js `<Image />` Component:**
  * Always specify explicit `width`, `height`, or `fill` with `sizes` to prevent layout reflows.
  * Above-the-fold hero images must declare `priority={true}` for sub-second LCP.
  * Use low-quality blur placeholders (`placeholder="blur"`).
* **Curated Travel & EV Assets:** Use rich, authentic Indian highway photography, Western Ghats vistas, hypercharger stations, and vehicle cockpit imagery rather than generic stock graphics.

---

## 10. Temporal Freshness & Production Hygiene

* **Dynamic Copyright & Timestamps:** Never hardcode stale years. Always compute copyright years dynamically (`new Date().getFullYear()`).
* **Relative Live Timestamps:** Live telemetry, battery logs, and slot availability must display human-readable relative times ("Updated 2 mins ago", "Checked just now") with a live green pulse indicator.
* **Dedicated Production 404 Page:**
  * The `/not-found.tsx` page must be styled with the full SafarAI design aesthetic:
  * Spatial glassmorphism container, travel-themed vector/illustration, bold `404` headline, reassuring copy ("Looks like this route went off-grid"), and explicit navigational rescue buttons ("← Return to SafarAI", "Explore Stations").
* **Universal Back Navigation:** Every non-root sub-page MUST feature an intuitive, clearly visible "← Back to SafarAI" navigation link or button.
