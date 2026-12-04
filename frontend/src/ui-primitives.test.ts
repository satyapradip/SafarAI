import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { FOCUSABLE_SELECTOR, focusTrapTarget, isTopLayer, openLayerCount, pushLayer, removeLayer } from './lib/modal-stack';
import { prefersReducedMotion } from './lib/use-reduced-motion';
import { DATA_STATUS, dataStatusText, type DataStatusKind } from './lib/data-status';
import { buttonClasses } from './components/ui/button';
import { cn } from './lib/utils';

// Phase 2 step 2 (DEC-057): shared UI primitives. Logic is unit-tested here; component wiring is covered by
// source guards (no component rendering in this suite) and by browser QA.

const SRC = fileURLToPath(new URL('.', import.meta.url));
const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const uiFiles = ['app', 'components']
  .flatMap((d) => walk(join(SRC, d)))
  .filter((f) => /\.tsx$/.test(f))
  .map((f) => relative(SRC, f));

describe('modal layer stack', () => {
  it('only the innermost layer is on top, and layers are removed in any order', () => {
    const sheet = pushLayer();
    const dialog = pushLayer();
    expect(openLayerCount()).toBe(2);
    expect(isTopLayer(dialog)).toBe(true);
    expect(isTopLayer(sheet)).toBe(false);
    removeLayer(dialog);
    expect(isTopLayer(sheet)).toBe(true);
    removeLayer(sheet);
    removeLayer(sheet); // removing twice is harmless
    expect(openLayerCount()).toBe(0);
  });

  it.each([
    [3, 2, false, 0], // Tab on the last element wraps to the first
    [3, 0, true, 2], // Shift+Tab on the first wraps to the last
    [3, 1, false, null], // inside the layer: let the browser move focus
    [3, 1, true, null],
    [3, -1, false, 0], // focus outside the layer enters at the start…
    [3, -1, true, 2], // …or the end
    [0, -1, false, -1], // nothing focusable: keep focus on the panel
    [1, 0, false, 0],
    [1, 0, true, 0],
  ])('focusTrapTarget(count=%i, current=%i, backwards=%s) → %s', (count, current, backwards, expected) => {
    expect(focusTrapTarget(count, current, backwards)).toBe(expected);
  });

  it('focusable elements exclude disabled controls and tabindex=-1', () => {
    expect(FOCUSABLE_SELECTOR).toContain('button:not([disabled])');
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])');
  });
});

describe('reduced motion', () => {
  const fakeWindow = (matches: boolean) => ({ matchMedia: () => ({ matches }) as MediaQueryList });

  it('reports the media query and is false where it is unavailable', () => {
    expect(prefersReducedMotion(fakeWindow(true))).toBe(true);
    expect(prefersReducedMotion(fakeWindow(false))).toBe(false);
    expect(prefersReducedMotion(undefined)).toBe(false);
    expect(prefersReducedMotion({} as Window)).toBe(false);
  });
});

describe('data-status badges', () => {
  const kinds = Object.keys(DATA_STATUS) as DataStatusKind[];

  it('every kind has a text label and token-only classes', () => {
    for (const kind of kinds) {
      expect(DATA_STATUS[kind].label.length, kind).toBeGreaterThan(0);
      expect(DATA_STATUS[kind].className, kind).not.toMatch(/#|neo|glow|gradient|shadow/);
    }
  });

  it('only a live source may pulse', () => {
    expect(kinds.filter((k) => DATA_STATUS[k].pulse)).toEqual(['live']);
  });

  it('builds the text from label and detail', () => {
    expect(dataStatusText('estimated')).toBe('Estimated');
    expect(dataStatusText('sourced', 'Open Charge Map', 'Updated 3h ago')).toBe('Open Charge Map · Updated 3h ago');
    expect(dataStatusText('unknown', '  ', '  ')).toBe('Unknown');
  });
});

describe('buttons', () => {
  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)('%s uses tokens, not v4 styling', (variant) => {
    const classes = buttonClasses({ variant });
    expect(classes).not.toMatch(/neo|gradient|border-2|shadow-|font-black|uppercase/);
    expect(classes).toContain('focus-visible:ring-2');
    expect(classes).toContain('rounded-control');
  });

  it('sizes are 32 / 40 / 48px and the icon button is square', () => {
    expect(buttonClasses({ size: 'sm' })).toContain('h-8');
    expect(buttonClasses({ size: 'md' })).toContain('h-10');
    expect(buttonClasses({ size: 'lg' })).toContain('h-12');
    expect(buttonClasses({ size: 'icon' })).toMatch(/h-12 w-12 sm:h-10 sm:w-10/);
  });

  it('page overrides replace token radius and shadow instead of both applying', () => {
    expect(buttonClasses({ className: 'rounded-pill' })).not.toContain('rounded-control');
    expect(cn('rounded-card', 'rounded-2xl')).toBe('rounded-2xl');
    expect(cn('shadow-raised', 'shadow-sm')).toBe('shadow-sm');
    expect(cn('shadow-neo', 'shadow-raised')).toBe('shadow-raised');
  });
});

describe('primitives are used for overlays, links and fields', () => {
  it('the dialog layer is a labelled modal with a focus trap, Escape and focus return', () => {
    const dialog = code('components/ui/dialog.tsx');
    expect(dialog).toContain('role="dialog"');
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain("event.key === 'Escape'");
    expect(dialog).toContain('focusTrapTarget(');
    expect(dialog).toContain('previouslyFocused?.focus?.()');
    expect(dialog).toContain("document.body.style.overflow = 'hidden'");
    expect(dialog).toContain('createPortal(');
  });

  it.each([
    ['components/copilot/AIAssistantDrawer.tsx', 'Sheet', 'copilot-drawer-title'],
    ['components/copilot/TripExpenseTracker.tsx', 'Sheet', 'expense-wallet-title'],
    ['components/copilot/TripExpenseTracker.tsx', 'Dialog', 'add-expense-title'],
    ['components/copilot/QuickSOSButton.tsx', 'Dialog', 'quick-sos-title'],
  ])('%s opens its overlay through <%s> named by #%s', (rel, component, titleId) => {
    const src = code(rel);
    // A bounded window, not [^>]*: props such as onClose={() => …} contain ">".
    expect(src).toMatch(new RegExp(`<${component}\\s[\\s\\S]{0,300}?aria-labelledby="${titleId}"`));
    expect(src).toContain(`id="${titleId}"`);
  });

  it('no hand-rolled full-screen overlay is left in the Copilot components', () => {
    for (const rel of ['components/copilot/AIAssistantDrawer.tsx', 'components/copilot/TripExpenseTracker.tsx', 'components/copilot/QuickSOSButton.tsx']) {
      expect(code(rel), rel).not.toMatch(/fixed inset-0 z-50|fixed inset-y-0 right-0 z-50/);
    }
  });

  it('no link wraps a button anywhere (use <ButtonLink>)', () => {
    const nested: string[] = [];
    for (const rel of uiFiles) {
      if (/<Link\b[^>]*>\s*<Button\b/.test(code(rel))) nested.push(rel);
    }
    expect(nested).toEqual([]);
  });

  it('only v5 button variants are used', () => {
    for (const rel of uiFiles) {
      expect(code(rel), rel).not.toMatch(/<Button[^>]*variant=["'{]+['"]?(neo[a-z-]*|outline|outline-pill|sky|emerald|glass|default|destructive)['"]/);
    }
  });

  it('Field links its label, hint and error to the control', () => {
    const field = code('components/ui/field.tsx');
    expect(field).toContain('htmlFor={controlId}');
    expect(field).toContain("'aria-describedby': describedBy");
    expect(field).toContain("'aria-invalid': error ? true : undefined");
  });

  it('the place search is built on the shared combobox', () => {
    expect(code('components/wizard/PlaceSearchField.tsx')).toContain('<Combobox<LocationHub>');
  });

  it('superseded unused primitives are removed', () => {
    expect(existsSync(join(SRC, 'components/ui/input.tsx'))).toBe(false);
    // ui/badge.tsx was the v4 badge (removed). The file now holds the v5 general Badge (frontend rebuild,
    // slice 1): token tones, sentence case, never the v4 uppercase/black styling. Provenance stays <StatusBadge>.
    const badge = code('components/ui/badge.tsx');
    expect(badge).toContain("export type BadgeTone = 'neutral' | 'info' | 'positive' | 'warning' | 'critical'");
    expect(badge).not.toMatch(/uppercase|font-black|shadow-neo|border-slate-900/);
  });

  // Browser QA finding: the quick SOS could only be held with a mouse or touch, so keyboard users could not
  // trigger it (WCAG 2.1.1). Holding Space or Enter now uses the same hold-to-activate guard.
  it('the quick SOS can be held from the keyboard, with an accessible name', () => {
    const sos = code('components/copilot/QuickSOSButton.tsx');
    expect(sos).toMatch(/onKeyDown=\{\(e\) => \{\s*if \(\(e\.key === ' ' \|\| e\.key === 'Enter'\) && !e\.repeat\) startHold\(e\);/);
    expect(sos).toMatch(/onKeyUp=\{\(e\) => \{\s*if \(e\.key === ' ' \|\| e\.key === 'Enter'\) cancelHold\(\);/);
    expect(sos).toContain('onBlur={cancelHold}');
    expect(sos).toContain('aria-label="Emergency SOS. Press and hold for 3 seconds."');
  });

  it('the 404 canvas loop and tilt respect reduced motion', () => {
    const scene = code('components/error/LostHorizonScene.tsx');
    expect(scene).toContain('const reducedMotion = useReducedMotion();');
    expect(scene).toContain('if (!reducedMotion) animationFrameId = requestAnimationFrame(render);');
    expect(scene).toMatch(/if \(!interactive \|\| reducedMotion \|\| !containerRef\.current\) return;/);
  });
});

// Labels not linked to a control (no htmlFor) in pages not yet restyled. They are fixed with <Field> as each
// page is restyled; the count may only go down.
describe('unlinked labels can only go down', () => {
  it('stays at or below the ceiling', () => {
    const count = uiFiles
      .map((rel) => (readFileSync(join(SRC, rel), 'utf8').match(/<label\b[^>]*>/g) ?? []).filter((t) => !/htmlFor=/.test(t)).length)
      .reduce((a, b) => a + b, 0);
    expect(count).toBeLessThanOrEqual(44);
  });
});
