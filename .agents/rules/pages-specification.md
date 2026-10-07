# SafarAI — Page Specification Rule (Interim)

> **Updated 2026-10-07:** `DOCS/PAGES.md` does not exist yet, so `PAGES_SPECIFICATION.md` is only an **interim** reference for layout, tokens and existing route names. It is not authoritative where it conflicts with `DOCS/DESIGN.md` or `DOCS/ARCHITECTURE.md` (demo access, "guaranteed" reservations, "verified"/"safe" claims, simulated GPS, navigation model). Open conflicts are listed in `DOCS/PAGES-MIGRATION-REPORT.md`. Do not rename, add or delete pages until they are resolved.

This rule mandates that all frontend and backend UI engineering across SafarAI MUST strictly conform to the specifications set out in `PAGES_SPECIFICATION.md`.

---

## 1. Ground Truth Specification
- **Reference Document:** [PAGES_SPECIFICATION.md](file:///e:/SafarAI/PAGES_SPECIFICATION.md) is the interim reference for page layouts, components, button placements, responsive behavior, typography, colors, and routing.
- **Continuous Audit:** Before implementing or modifying any page or component, verify the exact layout, buttons, navbars, links, texts, and positions described in `PAGES_SPECIFICATION.md`.
- **Divergence Resolution:** If any existing code deviates from `PAGES_SPECIFICATION.md`, report the mismatch. Align the code only within the scope of an approved task, and never against the master documents in `DOCS/`.

---

## 2. Navigation & CoPilot Ubiquity
- **Global Floating CoPilot Launcher:** The CoPilot AI chat assistant must be accessible across ALL pages via a weightless, floating rounded action button (`FloatingCoPilotButton.tsx`) anchored at `fixed bottom-6 right-6 z-40` (or `bottom-20 right-4` on mobile above `MobileBottomNav`).
- **Navbar Links:** Every primary navbar (`LandingNavbar.tsx`, `Navbar.tsx`, `Sidebar.tsx`) must feature unambiguous, non-colliding navigation paths as defined in the specification.

---

## 3. Antigravity Motion & Tactile Standards
- **Weightlessness:** Elevated cards must use layered soft drop-shadows: `box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.08)`.
- **Glassmorphism:** Frosted surfaces must use `backdrop-filter: blur(16px)` with semi-transparent border refraction.
- **Transitions:** All interactive hover/focus states must transition with `0.3s cubic-bezier(0.16, 1, 0.3, 1)`.
- **Zero AI Generic Feel:** Reject flat, boring, laggy layouts. Use high-contrast gradients, neon accents, tactile neo-press feedback, and driving-grade ergonomics.
