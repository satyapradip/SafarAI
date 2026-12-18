# SafarAI — Agent Directives & Permanent Development Principles

> **Authority (updated 2026-10-07):** `CLAUDE.md` and the master documents in `DOCS/` take precedence over this file: `DOCS/ARCHITECTURE.md` (architecture), `DOCS/PRD.md` (product), `DOCS/PHASES.md` (order), `DOCS/DESIGN.md` (UI/UX), `DOCS/RULES.md` (invariants). Where a rule below conflicts with them, the `DOCS/` documents win. Never present fabricated data as real; unknown stays `UNKNOWN`.

## 1. Page specification

- Use [the page specification](DOCS/PAGES.md), [design system](DOCS/DESIGN.md) and [current web routes](DOCS/ENGINEERING/04-feature-dossiers.md#page-inventory). The old root page specification is historical.
- Report discrepancies. Preserve existing paths until the corresponding migration decisions are resolved. Make changes only within the approved scope.

## 2. Global CoPilot AI Assistant
- Preserve CoPilot access across the app. The landing page uses header, menu and section entry points. On screens with a floating button keep it clear of the mobile navigation.
- The backend owns assistant context and optional Mistral or Gemini wording. Respect local mode and the restrictions on model-generated facts.

- Where present, never remove, hide, or let this button collide with mobile bottom navigation (`MobileBottomNav`).

## 3. UI standards

The [current design system](DOCS/DESIGN.md) supersedes conflicting historical visual directions below. Navigation audio examples refer to future capabilities. Live tracking does not provide turn instructions.
- Strictly adhere to `antigravity-design-expert` standards:
  - Multi-layered soft diffused shadows: `box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.08)` (Day) / `0 20px 40px -15px rgba(0, 0, 0, 0.4)` (Night HUD).
  - Glassmorphic surfaces with `backdrop-filter: blur(16px)` and subtle semi-transparent border refraction.
  - Smooth motion: All transitions $\ge 0.3$s with `cubic-bezier(0.16, 1, 0.3, 1)`. No abrupt or snapping UI.
  - Neo-brutalist tactile press feedback (`active:scale-[0.98]` or `active:translate-x-[1px] active:translate-y-[1px]`).
  - Driving-safe touch targets ($\ge 48$px mobile, $\ge 56$px HUD).
  - Audio cues via Web Audio API for navigational events (<300m turn countdown, overspeed, critical battery).
  - Never allow flat, boring, laggy, generic "AI-generated" appearance.
