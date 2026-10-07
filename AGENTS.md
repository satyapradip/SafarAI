# SafarAI — Agent Directives & Permanent Development Principles

> **Authority (updated 2026-10-07):** `CLAUDE.md` and the master documents in `DOCS/` take precedence over this file: `DOCS/ARCHITECTURE.md` (architecture), `DOCS/PRD.md` (product), `DOCS/PHASES.md` (order), `DOCS/DESIGN.md` (UI/UX), `DOCS/RULES.md` (invariants). Where a rule below conflicts with them, the `DOCS/` documents win. Never present fabricated data as real; unknown stays `UNKNOWN`.

## 1. Page Specification (interim): PAGES_SPECIFICATION.md
- **Interim Blueprint:** `DOCS/PAGES.md` does not exist yet. Until it does, [PAGES_SPECIFICATION.md](file:///e:/SafarAI/PAGES_SPECIFICATION.md) is the interim reference for layouts, tokens and existing route names. It is **not** authoritative where it conflicts with `DOCS/DESIGN.md` or `DOCS/ARCHITECTURE.md` (demo access, "guaranteed" reservations, "verified"/"safe" claims, simulated GPS, navigation model). See `DOCS/PAGES-MIGRATION-REPORT.md` for the open conflicts. Do not rename, add or delete pages until those are resolved. It is the authoritative specification for all pages across Mobile, Tablet, and PC (all buttons, navbars, links, texts, exact positions, tokens, and layouts).
- **Continuous Audit & Fix:** Whenever reviewing, building, or modifying any page or route, verify it against `PAGES_SPECIFICATION.md`. If anything is missing or does not match, report the divergence. Fix it only when it is within the scope of the approved task; do not modify unrelated code.

## 2. Global CoPilot AI Assistant
- The CoPilot AI chat assistant must be ubiquitous across all pages via the floating rounded action button (`FloatingCoPilotButton.tsx`) anchored at `fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40`.
- Clicking the button slides out `AIAssistantDrawer.tsx` (English/Hindi voice queries, Gemini 2.5 Flash Lite synthesis, audio equalizer wave, speech playback).
- Never remove, hide, or let this button collide with mobile bottom navigation (`MobileBottomNav`).

## 3. Antigravity UI/UX Standards (Weightless & Modern)
- Strictly adhere to `antigravity-design-expert` standards:
  - Multi-layered soft diffused shadows: `box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.08)` (Day) / `0 20px 40px -15px rgba(0, 0, 0, 0.4)` (Night HUD).
  - Glassmorphic surfaces with `backdrop-filter: blur(16px)` and subtle semi-transparent border refraction.
  - Smooth motion: All transitions $\ge 0.3$s with `cubic-bezier(0.16, 1, 0.3, 1)`. No abrupt or snapping UI.
  - Neo-brutalist tactile press feedback (`active:scale-[0.98]` or `active:translate-x-[1px] active:translate-y-[1px]`).
  - Driving-safe touch targets ($\ge 48$px mobile, $\ge 56$px HUD).
  - Audio cues via Web Audio API for navigational events (<300m turn countdown, overspeed, critical battery).
  - Never allow flat, boring, laggy, generic "AI-generated" appearance.
