import type { Config } from 'tailwindcss';

/**
 * Tailwind theme for SafarAI — DOCS/DESIGN.md v5.0.0 (DEC-057).
 *
 * v5 values come only from the CSS variables in src/styles/tokens.css (§33: one token system). Colours are
 * channel variables, so opacity modifiers work (`bg-azure-600/10`). Overrides of Tailwind's default palettes
 * (slate, emerald, amber, cyan) set only the token shades; the other default shades are unchanged.
 *
 * `LEGACY_V4` holds v4 values that unrestyled pages still use. They are migration debt, not part of the design
 * system: no new code may use them (src/design-tokens.test.ts caps their usage), and each is removed when its
 * last user is restyled.
 */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const LEGACY_V4 = {
  /** v4 azure shades with no v5 token (v5 defines 50, 100, 500, 600, 700, 900). */
  azure: { 200: '#b9dffe', 300: '#7cc2fd', 400: '#36a2fa', 800: '#004485', 950: '#022549' },
  beige: {
    50: '#fdfcf7',
    100: '#f7f5ed',
    200: '#eee9dc',
    300: '#ded7c4',
    400: '#c8bfa7',
    500: '#b8ab90',
    600: '#9b8d71',
    700: '#7e7156',
    800: '#645944',
    900: '#4e4536',
    950: '#2b251c',
  },
  boxShadow: {
    neo: '3px 3px 0px 0px rgba(15, 23, 42, 0.95)',
    'neo-sm': '2px 2px 0px 0px rgba(15, 23, 42, 0.95)',
    'neo-lg': '5px 5px 0px 0px rgba(15, 23, 42, 0.95)',
    'soft-float': '0 20px 40px -15px rgba(0, 50, 120, 0.09)',
    'embossed-icon': 'inset 0 2px 4px rgba(255, 255, 255, 0.8), 0 8px 20px -4px rgba(0, 102, 204, 0.16)',
  },
};

const config: Config = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        azure: {
          50: token('azure-50'),
          100: token('azure-100'),
          500: token('azure-500'),
          600: token('azure-600'),
          700: token('azure-700'),
          900: token('azure-900'),
          ...LEGACY_V4.azure,
        },
        cyan: { 500: token('cyan-500'), 700: token('cyan-700') },
        emerald: { 50: token('emerald-50'), 600: token('emerald-600'), 700: token('emerald-700') },
        amber: { 50: token('amber-50'), 500: token('amber-500'), 700: token('amber-700') },
        crimson: { 50: token('crimson-50'), 600: token('crimson-600'), 700: token('crimson-700') },
        slate: {
          50: token('slate-50'),
          100: token('slate-100'),
          200: token('slate-200'),
          300: token('slate-300'),
          400: token('slate-400'),
          500: token('slate-500'),
          600: token('slate-600'),
          700: token('slate-700'),
          800: token('slate-800'),
          900: token('slate-900'),
        },
        action: { DEFAULT: token('brand-fill'), pressed: token('brand-pressed') },
        obsidian: token('obsidian'),
        'obsidian-panel': token('obsidian-panel'),
        canvas: token('canvas'),
        surface: {
          DEFAULT: token('surface'),
          subtle: token('surface-subtle'),
          // A fixed translucent value for map overlays only; it takes no opacity modifier.
          overlay: 'var(--surface-overlay)',
        },
        beige: LEGACY_V4.beige,
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
        editorial: ['var(--font-editorial)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      // Editorial display scale (DESIGN.md §4 "Scale"): fluid between the mobile and desktop sizes, Outfit,
      // sentence case, tight tracking. Body and caption use Tailwind's text-base / text-sm / text-xs.
      fontSize: {
        'display-hero': ['clamp(2.75rem, 1.9rem + 3.6vw, 5.25rem)', { lineHeight: '1.02', letterSpacing: '-0.03em' }],
        'display-1': ['clamp(2.125rem, 1.7rem + 1.8vw, 3.5rem)', { lineHeight: '1.08', letterSpacing: '-0.025em' }],
        'display-2': ['clamp(1.75rem, 1.5rem + 1vw, 2.5rem)', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
        'display-3': ['clamp(1.25rem, 1.15rem + 0.45vw, 1.625rem)', { lineHeight: '1.25', letterSpacing: '-0.015em' }],
      },
      borderRadius: {
        badge: 'var(--radius-sm)',
        control: 'var(--radius-md)',
        card: 'var(--radius-lg)',
        panel: 'var(--radius-xl)',
        pill: 'var(--radius-pill)',
      },
      boxShadow: {
        // `xs` and `hairline` are the v5 small shadow; `raised` and `overlay` are §5.3's surfaces.
        xs: 'var(--shadow-sm)',
        hairline: 'var(--shadow-sm)',
        raised: 'var(--shadow-md)',
        overlay: 'var(--shadow-lg)',
        ...LEGACY_V4.boxShadow,
      },
      dropShadow: {
        xs: '0 1px 1px rgba(15, 23, 42, 0.12)',
      },
      transitionTimingFunction: {
        standard: 'var(--ease-standard)',
      },
      transitionDuration: {
        micro: 'var(--duration-micro)',
        card: 'var(--duration-card)',
        drawer: 'var(--duration-drawer)',
      },
      // Purposeful motion only (§30): drawer and dialog entry. Reduced motion is handled in globals.css.
      animation: {
        slideLeft: 'slideLeft var(--duration-drawer) var(--ease-standard) both',
        slideRight: 'slideRight var(--duration-drawer) var(--ease-standard) both',
        fadeIn: 'fadeIn var(--duration-card) var(--ease-standard) both',
        // Landing (DEC-070): the hero route draws once; content rises in. Used only with motion-safe:.
        routeDraw: 'routeDraw 0.9s var(--ease-standard) 0.15s both',
        riseIn: 'riseIn 0.45s var(--ease-standard) both',
      },
      keyframes: {
        // slideLeft enters from the right edge; slideRight enters from the left edge (navigation sheet).
        slideLeft: {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        slideRight: {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(0)' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        routeDraw: {
          from: { strokeDashoffset: '1' },
          to: { strokeDashoffset: '0' },
        },
        riseIn: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
