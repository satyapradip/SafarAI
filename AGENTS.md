# SafarAI — Agent Directives & Permanent Development Principles

## 1. Ground Truth Specification: PAGES_SPECIFICATION.md
- **Mandatory Blueprint:** Always build according to [PAGES_SPECIFICATION.md](file:///e:/SafarAI/PAGES_SPECIFICATION.md). It is the authoritative specification for all pages across Mobile, Tablet, and PC (all buttons, navbars, links, texts, exact positions, tokens, and layouts).
- **Continuous Audit & Fix:** Whenever reviewing, building, or modifying any page or route, verify it against `PAGES_SPECIFICATION.md`. If anything is missing or does not match, identify the divergence and fix it immediately.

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
