import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Source guards: a provider credential must never be committed in frontend code again. An Ola Maps key was
// once a hardcoded fallback in lib/olamaps.ts (CLAUDE.md "Known blocker"). No key value appears here.

const srcDir = fileURLToPath(new URL('..', import.meta.url));
const olamaps = readFileSync(join(srcDir, 'lib/olamaps.ts'), 'utf8');

/**
 * A quoted literal that looks like an opaque credential: 32+ key characters with both letters and digits,
 * no spaces, not a UUID. Identifiers such as test ids (letters and hyphens only) are not credentials.
 */
const OPAQUE_LITERAL = /['"`]([A-Za-z0-9_-]{32,})['"`]/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const looksLikeCredential = (value: string) => /[0-9]/.test(value) && /[A-Za-z]/.test(value) && !UUID.test(value);

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(full);
  }
  return files;
}

describe('Ola Maps key comes only from the environment', () => {
  it('reads NEXT_PUBLIC_OLA_MAPS_API_KEY with no literal fallback', () => {
    expect(olamaps).toMatch(/process\.env\.NEXT_PUBLIC_OLA_MAPS_API_KEY\?\.trim\(\) \|\| undefined/);
    expect(olamaps).not.toMatch(/NEXT_PUBLIC_OLA_MAPS_API_KEY[^\n;]*\|\|\s*['"`]/);
  });

  it('no frontend source file contains an opaque credential-like literal', () => {
    const offenders = sourceFiles(srcDir).filter((file) =>
      [...readFileSync(file, 'utf8').matchAll(OPAQUE_LITERAL)].some(([, value]) => looksLikeCredential(value))
    );
    expect(offenders).toEqual([]);
  });

  it('the detector flags a key-shaped fallback and ignores ids and UUIDs (synthetic values, not real keys)', () => {
    const synthetic = `const k = process.env.X || '${'Ab1'.repeat(14)}';`;
    expect([...synthetic.matchAll(OPAQUE_LITERAL)].some(([, v]) => looksLikeCredential(v))).toBe(true);
    expect(looksLikeCredential('arrival-soc-assessment-reason-id')).toBe(false);
    expect(looksLikeCredential('0b0b0b0b-0000-4000-8000-0000000000b2')).toBe(false);
  });
});

describe('Ola Maps endpoints', () => {
  it('frontend source calls only the documented Ola endpoints it uses (Places autocomplete and geocode)', () => {
    // Ola documents no z/x/y raster tile endpoint; a guessed one returned HTTP 400 with a valid key.
    const paths = sourceFiles(srcDir).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/https:\/\/api\.olamaps\.io(\/[^?`'"\s]*)/g)].map(([, path]) => path)
    );
    expect(new Set(paths)).toEqual(new Set(['/places/v1/autocomplete', '/places/v1/geocode']));
  });
});
