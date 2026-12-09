import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import tailwindConfig from '../tailwind.config';

// Phase 2 step 1 (DEC-057): the v5 design tokens. tokens.css must match DOCS/DESIGN.md §3.1/§5 exactly, Tailwind
// must map the tokens (one token system), fonts load through next/font, and legacy v4 usage can only go down.

const SRC = fileURLToPath(new URL('.', import.meta.url));
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');
const DESIGN = readFileSync(join(SRC, '..', '..', 'DOCS', 'DESIGN.md'), 'utf8');
const TOKENS = read('styles/tokens.css');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const uiFiles = ['app', 'components']
  .flatMap((d) => walk(join(SRC, d)))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

/** `--name: value;` declarations of a CSS block (comments removed). */
function declarations(css: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) map.set(m[1], m[2].trim());
  return map;
}

/** The first ```css block after a heading in DESIGN.md. */
function designCssBlock(heading: string): Map<string, string> {
  const start = DESIGN.indexOf(heading);
  expect(start, heading).toBeGreaterThan(-1);
  const block = DESIGN.slice(start).match(/```css\r?\n([\s\S]*?)```/);
  return declarations(block![1]);
}

const hexToChannels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');

const tokens = declarations(TOKENS.slice(0, TOKENS.indexOf(":root[data-theme='dark']")));
const theme = tailwindConfig.theme!.extend! as Record<string, Record<string, unknown>>;

describe('tokens.css matches DESIGN.md v5', () => {
  it('every §3.1 colour token exists with the documented value (as RGB channels)', () => {
    const colours = designCssBlock('## 3.1 Core tokens');
    expect(colours.size).toBeGreaterThan(20);
    for (const [name, value] of colours) {
      if (value.startsWith('#')) expect(tokens.get(name), name).toBe(hexToChannels(value));
      else expect(tokens.get(name), name).toBe(value.replace(/rgba\((\d+),(\d+),(\d+),([.\d]+)\)/, 'rgba($1, $2, $3, 0$4)'));
    }
  });

  it('every §5.1 radius and §5.2 shadow token exists with the documented value', () => {
    // Compare without whitespace and with leading zeros dropped (`0.06` and `.06` are the same value).
    const normal = (v: string | undefined) => v?.replace(/\s+/g, '').replace(/(^|[^\d])0\./g, '$1.');
    for (const heading of ['## 5.1 Radius', '## 5.2 Borders and shadows']) {
      for (const [name, value] of designCssBlock(heading)) {
        expect(normal(tokens.get(name)), name).toBe(normal(value));
      }
    }
  });

  it('defines no legacy decoration token and shares the translucent surface', () => {
    expect(TOKENS).not.toMatch(/--(?:shadow-)?(?:neo|glow|frost|glass)(?:-|:)/i);
    expect(tokens.get('--journey-glass-surface')).toBe('rgb(255 247 231 / 0.72)');
  });
});

describe('Tailwind maps the tokens (one token system)', () => {
  const colors = theme.colors as Record<string, Record<string, string> | string>;

  it.each([
    ['azure', '600'],
    ['azure', '500'],
    ['cyan', '500'],
    ['emerald', '600'],
    ['amber', '700'],
    ['crimson', '600'],
    ['slate', '900'],
    ['slate', '500'],
  ])('%s-%s comes from its CSS variable with opacity support', (palette, shade) => {
    expect((colors[palette] as Record<string, string>)[shade]).toBe(`rgb(var(--${palette}-${shade}) / <alpha-value>)`);
  });

  it('surfaces, radius, shadows, motion and fonts come from variables', () => {
    expect(colors.canvas).toBe('rgb(var(--canvas) / <alpha-value>)');
    expect(colors.obsidian).toBe('rgb(var(--obsidian) / <alpha-value>)');
    expect(theme.borderRadius).toEqual({
      badge: 'var(--radius-sm)',
      control: 'var(--radius-md)',
      card: 'var(--radius-lg)',
      panel: 'var(--radius-xl)',
      pill: 'var(--radius-pill)',
    });
    expect(theme.boxShadow).toMatchObject({ raised: 'var(--shadow-md)', overlay: 'var(--shadow-lg)', hairline: 'var(--shadow-sm)' });
    expect((theme.fontFamily as Record<string, string[]>).display[0]).toBe('var(--font-display)');
    expect((theme.fontFamily as Record<string, string[]>).sans[0]).toBe('var(--font-sans)');
    expect((theme.fontFamily as Record<string, string[]>).mono[0]).toBe('var(--font-mono)');
    expect(theme.transitionTimingFunction).toEqual({ standard: 'var(--ease-standard)' });
  });

  it('retired v4 palettes, shadows, fonts and animations are gone', () => {
    for (const retired of ['sand', 'charcoal', 'electric', 'dark', 'brand', 'sky']) expect(colors[retired], retired).toBeUndefined();
    const shadows = Object.keys(theme.boxShadow);
    expect(shadows.filter((s) => /glow|glass|antigravity|neo-(azure|emerald|amber|beige|white)/.test(s))).toEqual([]);
    expect((theme.fontFamily as Record<string, unknown>).script).toBeUndefined();
    // DEC-070 adds the landing's one-time route draw and rise-in, used only behind motion-safe:.
    expect(Object.keys(theme.animation)).toEqual(['slideLeft', 'slideRight', 'fadeIn', 'routeDraw', 'riseIn']);
  });
});

describe('fonts and global CSS', () => {
  const layout = read('app/layout.tsx');
  const globals = read('app/globals.css');

  it('loads Space Grotesk, Inter and one editorial font through next/font', () => {
    expect(layout).toMatch(/import localFont from 'next\/font\/local';/);
    for (const name of ['space-grotesk-latin-wght-normal', 'inter-latin-wght-normal', 'instrument-serif-latin-400-italic']) {
      expect(layout).toContain(`${name}.woff2`);
      expect(readFileSync(join(SRC, 'assets', 'fonts', `${name}.woff2`)).subarray(0, 4).toString()).toBe('wOF2');
    }
    expect(layout).toContain("variable: '--font-display'");
    expect(layout).toContain("variable: '--font-sans'");
    expect(layout).toContain("variable: '--font-editorial'");
    expect(layout).toContain('className={`${display.variable} ${inter.variable} ${editorial.variable}`}');
    expect(TOKENS).toMatch(/:root\[data-theme='dark'\][\s\S]*--canvas: 0 0 0/);
  });

  it('has no render-blocking font import, CDN stylesheet or duplicate font load', () => {
    expect(globals).not.toMatch(/@import\s+url|fonts\.googleapis/);
    expect(layout).not.toMatch(/unpkg\.com|fonts\.googleapis|inter\.className/);
    expect(layout).toContain("import 'leaflet/dist/leaflet.css';");
    expect(layout.indexOf("import '@/styles/tokens.css';")).toBeLessThan(layout.indexOf("import './globals.css';"));
  });

  it('globals.css uses the tokens, keeps a visible focus default and respects reduced motion', () => {
    expect(globals).toContain('@apply bg-canvas font-sans text-slate-900');
    expect(globals).toMatch(/:focus-visible \{\s*outline: 2px solid rgb\(var\(--azure-500\)\);/);
    expect(globals).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*html \{\s*scroll-behavior: smooth;/);
    expect(globals).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*scroll-behavior: auto !important;/);
    // Unused v4 classes and the unused shadcn variables are removed.
    expect(globals).not.toMatch(/\.glass-|\.card-neo|\.embossed-tile|\.electric-border|\.gradient-text|classyFloat|antigravity-float|--background:/);
  });

  it('next is pinned to an exact version', () => {
    const pkg = JSON.parse(readFileSync(join(SRC, '..', 'package.json'), 'utf8'));
    expect(pkg.dependencies.next).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('no utility classes that do not exist in Tailwind 3.4', () => {
  // These generated no CSS (tailwindcss-animate is not installed; the sizes are not in the scale).
  const undefinedUtility = /(^|[\s"'`:])(animate-in|animate-out|fade-in(-\d+)?|fade-out(-\d+)?|zoom-in(-\d+)?|slide-in-from-[a-z]+(-\d+)?|pb-safe|[wh]-1[57])(?=[\s"'`]|$)/m;

  it.each(uiFiles.map((f) => [relative(SRC, f)]))('%s', (rel) => {
    expect(read(rel)).not.toMatch(undefinedUtility);
  });
});

// Legacy v4 values (LEGACY_V4 in tailwind.config.ts, the legacy block in globals.css) may only be removed, never
// added. Lower a ceiling when a restyle removes usages; never raise it.
describe('legacy v4 usage can only go down', () => {
  const prefix = '(bg|text|border|from|via|to|ring|fill|stroke|divide|placeholder|outline|decoration|accent)';
  const ceilings: Array<[string, RegExp, number]> = [
    ['beige palette', new RegExp(`\\b${prefix}-beige-\\d+\\b`, 'g'), 22],
    ['v4-only azure shades', new RegExp(`\\b${prefix}-azure-(200|300|400|800|950)\\b`, 'g'), 50],
    ['shadow-neo*', /\bshadow-neo(-sm|-lg)?\b/g, 69],
    ['shadow-soft-float', /\bshadow-soft-float\b/g, 51],
    ['shadow-embossed-icon', /\bshadow-embossed-icon\b/g, 1],
    ['btn-neo-press', /\bbtn-neo-press\b/g, 4],
    ['antigravity-card', /\bantigravity-card\b/g, 7],
    ['gradient-sky-hero', /\bgradient-sky-hero\b/g, 1],
  ];
  const all = uiFiles.map((f) => readFileSync(f, 'utf8')).join('\n');

  it.each(ceilings)('%s stays at or below its ceiling', (_name, pattern, ceiling) => {
    expect((all.match(pattern) ?? []).length).toBeLessThanOrEqual(ceiling);
  });
});
