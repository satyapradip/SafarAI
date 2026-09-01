# SafarAI — Web Performance, Neo-Brutalist Glassmorphism & Code Quality Standard

## 1. Web Performance & Sub-Second Loading Rules
* **SSR-Safe Dynamic Imports:** All heavy geospatial, mapping, and data visualization libraries (`leaflet`, `react-leaflet`, `recharts`) MUST be dynamically imported with `{ ssr: false }` and wrapped in lightweight placeholder skeletons to prevent main-thread blocking and hydration mismatches.
* **GPU-Accelerated Micro-Animations:** All animated UI elements must use GPU-composited CSS properties (`transform: translate3d(...)`, `opacity`, `scale`) with `will-change: transform`. Unbounded box-shadow loops or non-hardware-accelerated filter animations that degrade framerates are strictly banned.
* **Optimized Image & Asset Pipelines:** Curated travel assets and vector graphics must use responsive sizing, explicit aspect ratios, and lazy-loading attributes to achieve sub-second initial contentful paint (LCP < 1.2s).
* **Bundle Tree-Shaking:** Import only specific icons and modules from `lucide-react`, `date-fns`, and `@tanstack/react-query` to maintain minimal client bundle overhead.

---

## 2. Professional Neo-Brutalist + Glassmorphism + Beige Design Philosophy
* **Warm Sophisticated Palette:** The primary canvas background uses curated warm beige, sand, and cream neutrals (`#fbfbfa`, `#f5f4ed`, `#eeeae1`), complemented by deep obsidian charcoal (`#18181b`) and high-energy electric accents (`#0a84ff`, `#10b981`).
* **Tactile Neo-Brutalist Foundations:** 
  * Defined, crisp borders (`border-2 border-slate-900/10` or `border-slate-900/80`).
  * Hard offset shadow geometry (`shadow-[3px_3px_0px_0px_rgba(15,23,42,0.9)]` or `shadow-neo`).
  * Tactile interactive click physics (`active:translate-x-[2px] active:translate-y-[2px] active:shadow-none`).
* **Frosted Glassmorphism Depth:**
  * Translucent floating overlays with high-refraction blurs (`backdrop-blur-xl bg-white/80` or `bg-slate-900/80`).
  * Subtle inner specular highlights (`box-shadow: inset 0 1px 0 0 rgba(255,255,255,0.4)`).
* **Human-Crafted Visual Distinction (Anti-Generic):**
  * Avoid generic AI template styling (plain centered cards, cookie-cutter purple/blue gradients).
  * Layer rich, contextual EV travel photography (scenic coastal highways, mountain ghats, hypercharging hubs) and live telemetry badges.
* **100% WCAG AA Legibility & High-Contrast Typography:**
  * Dark, readable text (`text-slate-900`, `text-slate-800`) on all light and beige surfaces.
  * Crisp, luminous text (`text-slate-100`, `text-white`) on dark cockpit panels.
  * No washed-out low-contrast gray text on light backgrounds.
* **Universal Back Navigation:**
  * Every non-root sub-page (e.g. `/login`, `/register`, `/stations/[id]`, `/routes/planner`) MUST feature an intuitive, clearly visible **"← Back to SafarAI"** navigation button with an arrow icon.

---

## 3. Code Optimization & Commenting Standard
* **Architectural Intent Comments:** Every major UI component, layout shell, and business engine MUST include clear header docstrings and inline comments detailing:
  1. Component responsibility and user role access.
  2. State management and data flow (e.g. TanStack Query cache, Socket.io subscriptions).
  3. Design rationale for animations, layout grids, and performance guards.
* **Maintainable Modularity:** Separate complex UI components into self-contained sub-modules rather than monolithic multi-thousand line files.
