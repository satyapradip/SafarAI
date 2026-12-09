import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CONNECTION_NOTICE_COPY, REALTIME_GRACE_MS, connectionNotice } from './lib/connection-notice';
import { RAIL_COLLAPSED_KEY, RAIL_PREPAINT_SCRIPT } from './lib/navigation';

// Frontend rebuild, slice 1: design-system additions and shell changes.
const SRC = fileURLToPath(new URL('.', import.meta.url));
const code = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('contextual connection feedback', () => {
  const base = { browserOnline: true, realtimeConnected: false, realtimeWasConnected: false, realtimeDownForMs: 0 };

  it('says nothing when the realtime server was never reached (pages work over REST)', () => {
    expect(connectionNotice(base)).toBeNull();
    expect(connectionNotice({ ...base, realtimeDownForMs: 60_000 })).toBeNull();
  });

  it('reports a browser that is offline, whatever the realtime state', () => {
    expect(connectionNotice({ ...base, browserOnline: false })).toBe('browser-offline');
    expect(connectionNotice({ ...base, browserOnline: false, realtimeConnected: true, realtimeWasConnected: true })).toBe('browser-offline');
  });

  it('reports a lost realtime connection only after the grace period', () => {
    const lost = { ...base, realtimeWasConnected: true };
    expect(connectionNotice({ ...lost, realtimeDownForMs: REALTIME_GRACE_MS - 1 })).toBeNull();
    expect(connectionNotice({ ...lost, realtimeDownForMs: REALTIME_GRACE_MS })).toBe('realtime-lost');
    expect(connectionNotice({ ...lost, realtimeConnected: true, realtimeDownForMs: 0 })).toBeNull();
  });

  it('copy is truthful: emergency calls still work offline; nothing claims live data', () => {
    expect(CONNECTION_NOTICE_COPY['browser-offline'].body).toMatch(/emergency number/i);
    expect(JSON.stringify(CONNECTION_NOTICE_COPY)).not.toMatch(/\bLIVE\b|live data/);
  });

  it('the notice is a polite live region that exists before any message', () => {
    const notice = code('components/shared/ConnectionNotice.tsx');
    expect(notice).toContain('role="status" aria-live="polite"');
  });
});

describe('rail pre-paint script', () => {
  it('reads the same key the rail writes, tolerates blocked storage, and only sets the attribute', () => {
    expect(RAIL_PREPAINT_SCRIPT).toContain(`localStorage.getItem('${RAIL_COLLAPSED_KEY}')==='1'`);
    expect(RAIL_PREPAINT_SCRIPT).toMatch(/^try\{[\s\S]*\}catch\(e\)\{\}$/);
    expect(RAIL_PREPAINT_SCRIPT).toContain("setAttribute('data-rail','collapsed')");
  });

  it('runs as valid JavaScript', () => {
    expect(() => new Function(RAIL_PREPAINT_SCRIPT)).not.toThrow();
  });
});

describe('design-system additions', () => {
  it('the display type scale is defined once in Tailwind and used by PageHeader', () => {
    const tw = readFileSync(join(SRC, '..', 'tailwind.config.ts'), 'utf8');
    for (const t of ['display-hero', 'display-1', 'display-2', 'display-3']) expect(tw).toContain(`'${t}': [`);
    expect(code('components/ui/page-header.tsx')).toContain('text-display-2');
  });

  it('Notice announces critical messages as alerts and others as status', () => {
    expect(code('components/ui/notice.tsx')).toContain("role={tone === 'critical' ? 'alert' : 'status'}");
  });

  it('Select shares the field control styling and touch height', () => {
    expect(code('components/ui/field.tsx')).toMatch(/export const Select[\s\S]*?cn\(CONTROL, 'min-h-\[44px\]/);
  });

  it('one brand mark is shared by the app header', () => {
    expect(code('components/shared/Navbar.tsx')).toContain("import { Brand } from './Brand';");
    expect(code('components/shared/Brand.tsx')).toContain('aria-label="SafarAI home"');
  });
});

// Frontend rebuild, slice 2: the landing page.
describe('landing page redesign', () => {
  const landing = ['app/page.tsx', ...['LandingHeader', 'LandingHero', 'JourneyStarter', 'LandingSections', 'LandingFooter'].map((n) => `components/landing/${n}.tsx`)];

  // Source without comments, so a comment stating what is absent is not mistaken for content.
  const source = (f: string) =>
    code(f)
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('uses no neo-brutalist or decorative legacy styling and no emoji', () => {
    for (const f of landing) {
      const src = source(f);
      expect(src, f).not.toMatch(/shadow-neo|btn-neo|border-2 border-slate-900|font-black|gradient-sky-hero|antigravity|animate-(pulse|ping|bounce)/);
      expect(src, f).not.toMatch(/\p{Emoji_Presentation}/u);
    }
  });

  it('has no pricing tiers, statistics or stock imagery', () => {
    for (const f of landing) expect(source(f), f).not.toMatch(/₹|\/mo\b|per month|unsplash|<img\b|testimonial/i);
  });

  it('labels the hero artwork as an illustration and gives it no numbers', () => {
    const art = code('components/landing/LandingHero.tsx');
    expect(art).toContain('<figcaption');
    expect(art).toMatch(/alt="Illustration of a deep-blue electric car/);
    const caption = art.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1];
    expect(caption).toContain('Illustrative image');
    expect(caption).not.toMatch(/\d+\s?(km|%|kWh|min|kW)\b/);
  });

  it('the landing header has a working mobile menu and no app bottom bar on the page', () => {
    expect(code('components/landing/LandingHeader.tsx')).toContain('aria-label="Open menu"');
    expect(code('app/page.tsx')).not.toContain('MobileBottomNav');
  });

  it('the Copilot section opens the real assistant', () => {
    expect(code('components/landing/LandingSections.tsx')).toMatch(/const \{ open \} = useCopilot\(\);[\s\S]*onClick=\{open\}/);
  });
});

// Frontend rebuild, slice 3: sign-in and registration.
import { validateRegistration } from './lib/auth-validation';

describe('auth pages', () => {
  it.each([
    ['A', 'Password1', { name: 'Enter at least 2 characters.' }],
    ['Asha', 'Pass1', { password: 'Use at least 8 characters.' }],
    ['Asha', 'password1', { password: 'Include at least one uppercase letter (A–Z).' }],
    ['Asha', 'Password', { password: 'Include at least one number (0–9).' }],
    ['  Asha  ', 'Password1', {}],
  ])('validateRegistration(%j, %j) mirrors the backend rules', (name, password, expected) => {
    expect(validateRegistration(name, password)).toEqual(expected);
  });

  it('registration signs the user in through AuthProvider (no token-only session) and sends only real fields', () => {
    const reg = code('app/(auth)/register/page.tsx');
    expect(reg).toContain("apiClient<{ user: UserDto; accessToken: string }>('/auth/register'");
    expect(reg).toContain('await login(normalizedEmail, password);');
    expect(reg).not.toMatch(/setAccessToken|travelMode|setTravelMode/);
  });

  it('connects sign-in to the implemented recovery forms and keeps legal links honest', () => {
    expect(code('app/(auth)/login/page.tsx')).toContain('href="/forgot-password"');
    expect(code('app/(auth)/forgot-password/page.tsx')).toContain('<RecoveryForm');
    expect(code('app/(auth)/reset-password/page.tsx')).toContain('<RecoveryForm reset');
    for (const page of ['app/(auth)/login/page.tsx', 'app/(auth)/register/page.tsx', 'components/auth/AuthShell.tsx']) {
      const src = code(page);
      expect(src, page).not.toMatch(/Terms of Service|Privacy Policy/);
      expect(src, page).not.toMatch(/shadow-neo|btn-neo|font-black|border-2 border-slate-900|unsplash|<img\b/);
    }
  });

  it('the demo account stays development-only and labelled', () => {
    const login = code('app/(auth)/login/page.tsx');
    expect(login).toMatch(/\{DEMO_SIGN_IN_ENABLED && \(/);
    expect(login).toContain('Not available in');
  });

  it('password visibility is a toggle button with a stable name and pressed state', () => {
    const shell = code('components/auth/AuthShell.tsx');
    expect(shell).toContain('aria-label="Show password"');
    expect(shell).toContain('aria-pressed={shown}');
  });
});
