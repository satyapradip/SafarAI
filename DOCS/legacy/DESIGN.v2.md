# SafarAI — Design System & UI/UX Specification

**Document Version:** 3.0.0 (Antigravity Spatial Depth, Neo-Brutalism & Dynamic Glassmorphism)  
**Status:** Authoritative Design System Baseline  
**Governing Standard:** Antigravity UI, Motion & Audio Engineering Standard  
**Location:** `/DOCS/DESIGN.md`  

---

## 1. Executive Aesthetic Identity

SafarAI crafts a visual identity called **Aero-Origami & Neo-Glassmorphic Travel Intelligence**. It blends three complementary design philosophies to deliver a state-of-the-art, weightless, and tactile driving & journey planning experience:

1. **Aero-Origami Dynamic Horizons:** Vibrant sky-blue and azure gradients that evoke open highway horizons, aerodynamic efficiency, and sustainable travel. Crisp geometric angles and subtle polyhedral vector guides represent mathematical journey precision.
2. **Neo-Brutalist Tactility & High Contrast:** Confident 2px dark slate borders (`border-2 border-slate-900`), solid offset drop shadows (`shadow-neo-sm`, `shadow-neo`, `shadow-neo-lg`), and pill-shaped segmented controls that give buttons and cards satisfying, tactile physical depth.
3. **Layered Glassmorphism & Weightless Depth:** Frosted glass panels (`backdrop-blur-xl bg-white/85`), soft diffused ambient glows, and delicate inner specular highlights (`border border-white/60`) that make information cards feel elevated and weightless above the map canvas.
4. **Distraction-Free OLED Dark HUD (Night/Driving Mode):** Ultra-high contrast OLED pitch black (`#030712`) canvas engineered for in-cabin windshield glare elimination, neon telemetry arcs (Cyan `#06b6d4`, Emerald `#10b981`, Amber `#f59e0b`, Crimson `#ef4444`), and driving-safe touch targets ($\ge 56$px).

```
+---------------------------------------------------------------------------------------------------------+
|                                        SafarAI Visual Ecosystem                                         |
+---------------------------------------------------------------------------------------------------------+
|  [ Sky Horizon Gradient ] ──> [ Neo-Glass Floating Wizard ] ──> [ Dual Mode High-Contrast Switcher ]     |
|  [ Multi-Day Route Timeline ] ──> [ Live Co-Pilot In-Car HUD ] ──> [ Safety Radar & Scam Warning Badges ]|
|  [ Radial SOC Telemetry Gauge ] ──> [ Interactive Leaflet Map ] ──> [ Post-Trip Photo Memory Journal ]  |
|  [ Global CoPilot AI Drawer ] ──> [ Mobile Bottom Dock ] ──> [ Reversible Undo Action Toasts ]          |
+---------------------------------------------------------------------------------------------------------+
```

---

## 2. Color Palette & Semantic Tokens

### 2.1 Color Matrix & Accessibility (WCAG AAA Compliant)

| Token Name | Hex Code | HSL Value | Semantic Role |
| :--- | :--- | :--- | :--- |
| `--sky-azure-50` | `#f0f7ff` | `210 100% 97%` | Subtle card backdrops, daytime active pills |
| `--sky-azure-500` | `#0a84ff` | `213 100% 52%` | Primary brand accent, active tabs, trajectory vectors |
| `--sky-azure-600` | `#0066cc` | `210 100% 40%` | Horizon transition, primary action hover |
| `--sky-azure-700` | `#0052a3` | `210 100% 32%` | Pressed states, high-contrast headings |
| `--energy-cyan` | `#06b6d4` | `189 94% 43%` | Live speed HUD, route polyline, simulator tracker |
| `--energy-emerald` | `#10b981` | `158 64% 52%` | Full battery (>50% SOC), verified safe zones, money saved |
| `--energy-amber` | `#f59e0b` | `38 92% 50%` | Medium battery (20–50% SOC), weather caution, advisory alert |
| `--energy-crimson`| `#ef4444` | `0 84% 60%` | Low battery (<20% SOC), emergency SOS trigger, danger alert |
| `--slate-obsidian` | `#0f172a` | `222 47% 11%` | Neo-brutalist borders, night-mode HUD background, display text |
| `--canvas-dark` | `#030712` | `222 84% 5%` | OLED True Black for night HUD and driving cockpits |
| `--frost-glass-light`| `rgba(255,255,255,0.85)`| `—` | Frosted glass panel backdrop with `backdrop-blur-xl` |
| `--frost-glass-dark` | `rgba(15,23,42,0.88)` | `—` | In-car dark mode glass HUD with `backdrop-blur-2xl` |

### 2.2 Tailwind CSS Extended Tokens

```typescript
// frontend/tailwind.config.ts extension tokens
module.exports = {
  theme: {
    extend: {
      colors: {
        azure: {
          50: '#f0f7ff',
          100: '#e0effe',
          500: '#0a84ff',
          600: '#0066cc',
          700: '#0052a3',
          900: '#0c2e59',
        },
        energy: {
          emerald: '#10b981',
          cyan: '#06b6d4',
          amber: '#f59e0b',
          crimson: '#ef4444',
        },
      },
      boxShadow: {
        'neo-sm': '2px 2px 0px 0px #0f172a',
        'neo': '4px 4px 0px 0px #0f172a',
        'neo-lg': '6px 6px 0px 0px #0f172a',
        'neo-glow': '0 0 20px -5px rgba(6, 182, 212, 0.4)',
        'soft-float': '0 20px 40px -15px rgba(0, 0, 0, 0.08)',
        'soft-float-dark': '0 20px 40px -15px rgba(0, 0, 0, 0.45)',
        'glass-glow': '0 0 25px rgba(10, 132, 255, 0.20)',
      },
      borderRadius: {
        'pill': '9999px',
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
    },
  },
};
```

---

## 3. Typography Architecture

* **Display & Headings:** `Plus Jakarta Sans` or `Outfit` (weights 800, 900). Bold, geometric, modern travel presence with tight tracking (`tracking-tight`).
* **Body & UI Labels:** `Inter` (weights 500, 600, 700). Ultra-legible at small sizes (11px to 14px) on smartphone screens and in-car dashboards.
* **Telemetry & Numeric Data:** `JetBrains Mono` or tabular numerals (`font-mono font-bold`) for vehicle speed (km/h), remaining battery (%), and trip cost (₹/$) to eliminate horizontal number jitter.

---

## 4. UI Component Archetypes

### 4.1 The Dual-Mode Toggle Switcher
* **Visual Presentation:** An arched, high-contrast segmented control at the top of the trip setup wizard:
  * Left Pill: `⚡ Electric Odyssey (EV)` (Emerald glow, battery badge, charging optimizer).
  * Right Pill: `🚗 Scenic Explorer (Petrol/Tourist)` (Amber glow, scenic camera icon, authentic food guide).
* **States:** Active pill elevates with `bg-white text-slate-900 border-2 border-slate-900 shadow-neo-sm`. Inactive pill remains translucent with gentle hover feedback.

### 4.2 Multi-Day Timeline & Time-Slot Cards
* **Visual Presentation:** A vertical dashed line representing the journey timeline. Each time block (e.g. `09:30 AM — Breakfast at Highway Dhaba`) is encapsulated in a frosted card.
* **Badges:**
  * `🌤️ Weather Checked`: Reordered due to rain alert.
  * `🛡️ Verified Safe`: Women safety verified establishment.
  * `🔌 Fast Charger`: High-speed DCFC bay with reservation link.
  * `⚠️ Scam Warning`: Precautionary note about local touts.

### 4.3 Live In-Car Co-Pilot HUD
* **Visual Presentation:** High-contrast, glare-resistant dark obsidian background (`bg-slate-900/95` or `#030712`) engineered for daytime clarity and night-driving comfort.
* **Key Widgets:**
  * **Radial Battery & SOC Gauge:** Circular SVG gauge transitioning smoothly from Emerald (>50%) to Amber (20–50%) to Crimson (<20%).
  * **Radial Speedometer Gauge:** 240° cyan arc with overspeed pulsing border.
  * **Turn-by-Turn Maneuver Pill:** Oversized text showing distance to next exit (`In 2.4 km — Turn right onto NH48`).
  * **Quick SOS Trigger:** Distinctive crimson button requiring a 3-second tactile hold with visual circular progress ring to prevent accidental presses while driving.

### 4.4 Global Floating CoPilot AI Assistant
* **Floating Launcher Button:** Anchored at `fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40`.
* **Drawer Panel (`AIAssistantDrawer.tsx`):** Slide-out sheet supporting English and Hindi voice/text queries, real-time Gemini synthesis, live animated audio wave equalizer, and text-to-speech audio feedback.

---

## 5. Motion, Animation & Performance Guidelines

* **Spring Physics Transitions:** Modal openings, wizard step transitions, and drawer expansions use natural spring curves:
  ```css
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  ```
* **Zero Layout Shift (CLS < 0.05):** Skeleton placeholders with exact aspect ratios must occupy space while map tiles, elevation charts, and route polylines are loading.
* **Micro-Interactions:**
  * Button clicks: Tactile scale depression (`active:scale-[0.98] active:translate-x-0.5 active:translate-y-0.5`).
  * Card hovers: Subtle lift (`hover:-translate-y-1 hover:shadow-neo-lg`).
  * Map pin clicks: Smooth camera pan with auto-scrolling timeline sync.
* **Audio Cues (Web Audio API):**
  * `< 300m` turn countdown chime.
  * Overspeed limit alert tone.
  * Critical battery (<15% SOC) warning ping.

---

## 6. Multi-Device Priority Hierarchy

1. **Mobile (<640px) — Priority 1:** Single column, sticky bottom dock (`MobileBottomNav`), $\ge 48$px touch targets, clamped map view (`h-[40vh]`) with Map/List floating pill.
2. **Tablet (640px–1024px) — Priority 2:** 2-column adaptive layout, touch-friendly drawers, fluid typography.
3. **Desktop (>1024px) — Priority 3:** Split-screen layout (sticky map + scrollable timeline), expanded sidebar, rich data tables, hover micro-animations.
