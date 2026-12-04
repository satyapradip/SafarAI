import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  assertIntegrationTarget,
  assertPhase1Target,
  assertResetConfirmed,
  DbTargetGuardError,
  loadAfterIntegrationGuard,
  parseNeonUrl,
} from './target-guard.js';

const EP = 'ep-quiet-sky-123456';
const DEV_EP = 'ep-shared-dev-777777';
const direct = `postgresql://${EP}.ap-south-1.aws.neon.tech/db?sslmode=require`;
const pooled = `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?sslmode=require`;
const devDirect = `postgresql://${DEV_EP}.ap-south-1.aws.neon.tech/db?sslmode=require`;
const devPooled = `postgresql://${DEV_EP}-pooler.ap-south-1.aws.neon.tech/db?sslmode=require`;
const main = 'postgresql://ep-other-main-999999-pooler.ap-south-1.aws.neon.tech/db';

const ok = { expectedEndpoint: EP, databaseUrl: pooled, directUrl: direct };

describe('assertPhase1Target', () => {
  it('accepts the approved endpoint with a matching pooled + direct pair', () => {
    expect(assertPhase1Target(ok).endpointId).toBe(EP);
  });

  it.each([
    ['missing expected endpoint', { ...ok, expectedEndpoint: undefined }],
    ['placeholder endpoint', { ...ok, expectedEndpoint: 'ep-xxxxxxxx' }],
    ['malformed endpoint', { ...ok, expectedEndpoint: 'not-an-endpoint' }],
    ['missing DATABASE_URL', { ...ok, databaseUrl: undefined }],
    ['missing DIRECT_URL', { ...ok, directUrl: undefined }],
    ['wrong DATABASE_URL endpoint', { ...ok, databaseUrl: main }],
    ['wrong DIRECT_URL endpoint', { ...ok, directUrl: main.replace('-pooler', '') }],
    ['pooled DIRECT_URL', { ...ok, directUrl: pooled }],
    ['non-Neon host', { ...ok, directUrl: 'postgresql://localhost:5432/db' }],
    ['non-URL', { ...ok, databaseUrl: 'garbage' }],
  ])('fails closed: %s', (_label, input) => {
    expect(() => assertPhase1Target(input)).toThrow(DbTargetGuardError);
  });

  it('never leaks credentials in errors', () => {
    // Credentials are assembled at runtime so no credential-shaped URL literal exists in source.
    const withCreds = new URL('postgresql://ep-other-1-pooler.x.neon.tech/db');
    withCreds.username = 'secretuser';
    withCreds.password = 'secretpw';
    try {
      assertPhase1Target({ ...ok, databaseUrl: withCreds.toString() });
    } catch (e) {
      expect(String((e as Error).message)).not.toMatch(/secret/);
    }
  });
});

describe('assertResetConfirmed', () => {
  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['incorrect', 'ep-other-main-999999'],
    ['partial', 'ep-quiet-sky'],
    ['a URL instead of the endpoint ID', direct],
  ])('refuses when confirmation is %s', (_label, value) => {
    expect(() => assertResetConfirmed(value, EP)).toThrow(DbTargetGuardError);
  });
  it('accepts the exact endpoint ID', () => {
    expect(() => assertResetConfirmed(EP, EP)).not.toThrow();
  });
  it('does not echo the supplied value', () => {
    try {
      assertResetConfirmed('wrong-secret-value', EP);
    } catch (e) {
      expect(String((e as Error).message)).not.toMatch(/secret/);
    }
  });
});

describe('parseNeonUrl', () => {
  it('detects pooler hosts', () => {
    expect(parseNeonUrl(pooled, 'x')).toEqual({ endpointId: EP, pooled: true });
    expect(parseNeonUrl(direct, 'x')).toEqual({ endpointId: EP, pooled: false });
  });
});

describe('assertIntegrationTarget', () => {
  const localUrl = 'postgresql://safarai_val:localpw@127.0.0.1:5433/safarai_validate_disposable?schema=public';
  const localhostUrl = 'postgresql://localhost:5432/t';
  const prodUrl = 'postgresql://admin:pw@prod-db.safarai.internal:5432/safarai';

  it('requires explicit SAFARAI_INTEGRATION_DB=1 opt-in (rejects missing, empty, whitespace, and 0)', () => {
    for (const optIn of [undefined, '', '   ', '0', 'true']) {
      expect(() =>
        assertIntegrationTarget({
          SAFARAI_INTEGRATION_DB: optIn,
          DATABASE_URL: localUrl,
          DIRECT_URL: localUrl,
        }),
      ).toThrow(DbTargetGuardError);
    }
  });

  it('accepts matching disposable local loopback DATABASE_URL + DIRECT_URL even when SAFARAI_PHASE1_ENDPOINT exists in env', () => {
    expect(
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: localUrl,
        DIRECT_URL: localUrl,
        SAFARAI_PHASE1_ENDPOINT: DEV_EP,
      }).endpointId,
    ).toBe('local');

    expect(
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: localhostUrl,
        DIRECT_URL: localhostUrl,
      }).endpointId,
    ).toBe('local');
  });

  it('accepts an isolated disposable Neon branch only via SAFARAI_INTEGRATION_ENDPOINT distinct from SAFARAI_PHASE1_ENDPOINT', () => {
    expect(
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: pooled,
        DIRECT_URL: direct,
        SAFARAI_INTEGRATION_ENDPOINT: EP,
        SAFARAI_PHASE1_ENDPOINT: DEV_EP,
      }).endpointId,
    ).toBe(EP);
  });

  it('rejects the shared Phase 1 development Neon endpoint whether referenced by SAFARAI_PHASE1_ENDPOINT or reused as SAFARAI_INTEGRATION_ENDPOINT', () => {
    // Only SAFARAI_PHASE1_ENDPOINT set (not interchangeable with SAFARAI_INTEGRATION_ENDPOINT)
    expect(() =>
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: devPooled,
        DIRECT_URL: devDirect,
        SAFARAI_PHASE1_ENDPOINT: DEV_EP,
      }),
    ).toThrow(DbTargetGuardError);

    // Explicitly passing the dev endpoint inside SAFARAI_INTEGRATION_ENDPOINT must also reject
    expect(() =>
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: devPooled,
        DIRECT_URL: devDirect,
        SAFARAI_PHASE1_ENDPOINT: DEV_EP,
        SAFARAI_INTEGRATION_ENDPOINT: DEV_EP,
      }),
    ).toThrow(DbTargetGuardError);

    // One URL points to the dev endpoint even if another URL or endpoint var points elsewhere
    expect(() =>
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: pooled,
        DIRECT_URL: devDirect,
        SAFARAI_PHASE1_ENDPOINT: DEV_EP,
        SAFARAI_INTEGRATION_ENDPOINT: EP,
      }),
    ).toThrow(DbTargetGuardError);
  });

  it('rejects DATABASE_URL safe + DIRECT_URL unsafe and DATABASE_URL unsafe + DIRECT_URL safe', () => {
    // DATABASE_URL safe local, DIRECT_URL unsafe / remote / missing / mismatched
    for (const unsafeDirect of [
      undefined,
      '',
      '   ',
      prodUrl,
      devDirect,
      direct,
      'postgresql://127.0.0.1:5432/other_db',
      'postgresql://localhost:5432/safarai_prod',
    ]) {
      expect(() =>
        assertIntegrationTarget({
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: localUrl,
          DIRECT_URL: unsafeDirect,
        }),
      ).toThrow(DbTargetGuardError);
    }

    // DATABASE_URL remote Neon safe, DIRECT_URL pooled or wrong endpoint or local
    for (const badDirect of [pooled, devDirect, localUrl, undefined, '   ']) {
      expect(() =>
        assertIntegrationTarget({
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: pooled,
          DIRECT_URL: badDirect,
          SAFARAI_INTEGRATION_ENDPOINT: EP,
        }),
      ).toThrow(DbTargetGuardError);
    }

    // DATABASE_URL unsafe, DIRECT_URL safe local
    for (const unsafeDb of [undefined, '', '   ', prodUrl, devPooled, pooled, 'postgresql://localhost:5432/safarai_prod']) {
      expect(() =>
        assertIntegrationTarget({
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: unsafeDb,
          DIRECT_URL: localUrl,
        }),
      ).toThrow(DbTargetGuardError);
    }
  });

  it.each([
    ['production-like AWS/custom hostname', prodUrl, prodUrl, EP],
    ['remote IP address host', 'postgresql://u:p@10.0.0.5:5432/safarai', 'postgresql://u:p@10.0.0.5:5432/safarai', undefined],
    ['malformed non-URL', 'not-a-url', localUrl, undefined],
    ['non-postgres scheme', 'http://localhost:5432/test', 'http://localhost:5432/test', undefined],
    ['missing database name on local URL', 'postgresql://localhost:5432/', 'postgresql://localhost:5432/', undefined],
    ['missing database name on Neon URL', `postgresql://${EP}.ap-south-1.aws.neon.tech/`, `postgresql://${EP}.ap-south-1.aws.neon.tech/`, EP],
    ['whitespace-only DATABASE_URL', '   ', localUrl, undefined],
    ['whitespace-only DIRECT_URL', localUrl, '   ', undefined],
    ['remote without SAFARAI_INTEGRATION_ENDPOINT', pooled, direct, '   '],
    ['remote mismatched db names', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db_a`, `postgresql://${EP}.ap-south-1.aws.neon.tech/db_b`, EP],
    ['remote mismatched Neon region suffixes', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db`, `postgresql://${EP}.us-east-2.aws.neon.tech/db`, EP],
    ['remote mismatched Neon ports', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech:5432/db`, `postgresql://${EP}.ap-south-1.aws.neon.tech:6543/db`, EP],
    ['remote prod db name', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/safarai_prod`, `postgresql://${EP}.ap-south-1.aws.neon.tech/safarai_prod`, EP],
    ['local same host with different db names', 'postgresql://localhost:5432/db_a', 'postgresql://localhost:5432/db_b', undefined],
    ['local same host with different ports', 'postgresql://localhost:5432/safarai_test', 'postgresql://localhost:5433/safarai_test', undefined],
    ['local different hosts with same db name (localhost vs 127.0.0.1)', 'postgresql://localhost:5432/safarai_test', 'postgresql://127.0.0.1:5432/safarai_test', undefined],
    ['local different hosts with same db name (localhost vs IPv6 ::1)', 'postgresql://localhost:5432/safarai_test', 'postgresql://[::1]:5432/safarai_test', undefined],
    ['non-loopback IPv6 remote host', 'postgresql://u:p@[2001:db8::1]:5432/safarai_test', 'postgresql://u:p@[2001:db8::1]:5432/safarai_test', undefined],
    ['malformed percent-encoding in credentials', 'postgresql://user%ZZ:pw@localhost:5432/safarai_test', localUrl, undefined],
    ['malformed percent-encoding in database name', 'postgresql://localhost:5432/safarai%ZZ', 'postgresql://localhost:5432/safarai%ZZ', undefined],
    ['percent-encoded production database name bypass attempt', 'postgresql://localhost:5432/safarai%5fprod', 'postgresql://localhost:5432/safarai%5fprod', undefined],
    ['multi-segment database path', 'postgresql://localhost:5432/db_a/extra', 'postgresql://localhost:5432/db_a/extra', undefined],
    ['double-slash empty prefix database path', 'postgresql://localhost:5432//db', 'postgresql://localhost:5432//db', undefined],
    ['url without trailing slash or database name', 'postgresql://localhost:5432', 'postgresql://localhost:5432', undefined],
    ['percent-encoded whitespace-only database name', 'postgresql://localhost:5432/%20%20', 'postgresql://localhost:5432/%20%20', undefined],
    ['lowercase encoded forward slash (/db%2fextra)', 'postgresql://localhost:5432/db%2fextra', 'postgresql://localhost:5432/db%2fextra', undefined],
    ['encoded forward slash prod bypass (/safarai%2fprod)', 'postgresql://localhost:5432/safarai%2fprod', 'postgresql://localhost:5432/safarai%2fprod', undefined],
    ['uppercase encoded forward slash (/db%2Fextra)', 'postgresql://localhost:5432/db%2Fextra', 'postgresql://localhost:5432/db%2Fextra', undefined],
    ['encoded backslash (/db%5cextra)', 'postgresql://localhost:5432/db%5cextra', 'postgresql://localhost:5432/db%5cextra', undefined],
    ['encoded dot production database name (/safarai%2eprod)', 'postgresql://localhost:5432/safarai%2eprod', 'postgresql://localhost:5432/safarai%2eprod', undefined],
    ['libpq host query-parameter override bypass on DATABASE_URL', 'postgresql://u:p@localhost:5432/safarai_test?host=prod-db.internal', 'postgresql://u:p@localhost:5432/safarai_test', undefined],
    ['libpq hostaddr query-parameter override bypass on DIRECT_URL', 'postgresql://u:p@localhost:5432/safarai_test', 'postgresql://u:p@localhost:5432/safarai_test?hostaddr=10.0.0.5', undefined],
    ['raw options=endpoint= override on safe Neon DATABASE_URL', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?options=endpoint=${DEV_EP}`, direct, EP],
    ['URL-encoded options=endpoint%3D override on safe Neon DATABASE_URL', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?options=endpoint%3D${DEV_EP}`, direct, EP],
    ['URL-encoded options parameter key (%6Fptions) on Neon DIRECT_URL', pooled, `postgresql://${EP}.ap-south-1.aws.neon.tech/db?%6Fptions=endpoint%3D${DEV_EP}`, EP],
    ['conflicting options=endpoint= referencing same EP explicitly', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?options=endpoint%3D${EP}`, direct, EP],
    ['repeated options parameters with mixed safe/override flags', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?sslmode=require&options=-c%20search_path%3Dpublic&options=endpoint%3D${DEV_EP}`, direct, EP],
    ['malformed percent encoding inside options query value', `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?options=endpoint%ZZbad`, direct, EP],
    ['empty or valueless options query parameter on local URL', 'postgresql://localhost:5432/safarai_test?options', 'postgresql://localhost:5432/safarai_test', undefined],
    ['local options query parameter (-c statement_timeout)', 'postgresql://localhost:5432/safarai_test?options=-c%20statement_timeout=1000', 'postgresql://localhost:5432/safarai_test', undefined],
    ['local URLs with unexpected SAFARAI_INTEGRATION_ENDPOINT', localUrl, localUrl, EP],
  ])('fails closed on %s', (_label, databaseUrl, directUrl, integrationEp) => {
    expect(() =>
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: databaseUrl,
        DIRECT_URL: directUrl,
        SAFARAI_INTEGRATION_ENDPOINT: integrationEp,
      }),
    ).toThrow(DbTargetGuardError);
  });

  it('parses local IPv6 loopback and encoded ordinary DB names safely and rejects case-variant SAFARAI_PHASE1_ENDPOINT reuse', () => {
    expect(
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: 'postgresql://u%40name:p%2Fss@[::1]:5433/safarai_ipv6_test',
        DIRECT_URL: 'postgresql://u%40name:p%2Fss@[0:0:0:0:0:0:0:1]:5433/safarai_ipv6_test',
      }).endpointId,
    ).toBe('local');

    expect(
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: 'postgresql://127.0.0.1:5433/safarai%5ftest',
        DIRECT_URL: 'postgresql://127.0.0.1:5433/safarai_test',
      }).endpointId,
    ).toBe('local');

    // Uppercase SAFARAI_PHASE1_ENDPOINT must still match lowercased hostname endpointId and reject.
    expect(() =>
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: devPooled,
        DIRECT_URL: devDirect,
        SAFARAI_PHASE1_ENDPOINT: DEV_EP.toUpperCase(),
        SAFARAI_INTEGRATION_ENDPOINT: DEV_EP,
      }),
    ).toThrow(DbTargetGuardError);

    // Non-matching host / options bypass attempts never leak credentials or query values in error.
    for (const badUrl of [
      'postgresql://secretuser:secretpw@localhost:5432/safarai_test?host=secret-prod.internal',
      `postgresql://secretuser:secretpw@${EP}-pooler.ap-south-1.aws.neon.tech/db?options=endpoint%3Dsecret-ep-999`,
    ]) {
      try {
        assertIntegrationTarget({
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: badUrl,
          DIRECT_URL: badUrl.includes('neon.tech') ? direct : 'postgresql://secretuser:secretpw@localhost:5432/safarai_test',
          SAFARAI_INTEGRATION_ENDPOINT: badUrl.includes('neon.tech') ? EP : undefined,
        });
        expect.unreachable('should throw');
      } catch (err) {
        expect(err).toBeInstanceOf(DbTargetGuardError);
        expect(String((err as Error).message)).not.toMatch(/secret|secret-prod\.internal|secret-ep-999/);
      }
    }
  });

  it('never leaks URLs, usernames, passwords, or query tokens in integration guard errors', () => {
    try {
      assertIntegrationTarget({
        SAFARAI_INTEGRATION_DB: '1',
        DATABASE_URL: 'postgresql://secretuser:secretpw@prod.safarai.io:5432/prod_db?token=topsecret',
        DIRECT_URL: localUrl,
      });
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(DbTargetGuardError);
      expect(String((err as Error).message)).not.toMatch(/secret|topsecret|prod\.safarai\.io/);
    }
  });
});

describe('guard ordering before application / Prisma module initialization', () => {
  it('refuses before invoking dynamic module loader when target guard rejects env', async () => {
    const loader = vi.fn(async () => ({ initialized: true }));

    await expect(
      loadAfterIntegrationGuard(
        {
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: 'postgresql://localhost:5432/t',
          // missing DIRECT_URL
        },
        loader,
      ),
    ).rejects.toThrow(DbTargetGuardError);
    expect(loader).not.toHaveBeenCalled();

    await expect(
      loadAfterIntegrationGuard(
        {
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: devPooled,
          DIRECT_URL: devDirect,
          SAFARAI_PHASE1_ENDPOINT: DEV_EP,
        },
        loader,
      ),
    ).rejects.toThrow(DbTargetGuardError);
    expect(loader).not.toHaveBeenCalled();
  });

  it('proves app, config, and prisma modules are never executed on guard failure', async () => {
    vi.resetModules();
    let configInitialized = false;
    let prismaInitialized = false;
    let appInitialized = false;

    vi.doMock('../config/index.js', () => {
      configInitialized = true;
      return { config: {} };
    });
    vi.doMock('./prisma.js', () => {
      prismaInitialized = true;
      return { prisma: {} };
    });
    vi.doMock('../app.js', () => {
      appInitialized = true;
      return { createApp: () => ({}) };
    });

    await expect(
      loadAfterIntegrationGuard(
        {
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: 'postgresql://prod.internal:5432/safarai',
          DIRECT_URL: 'postgresql://127.0.0.1:5433/safarai_validate_disposable',
        },
        async () => {
          await Promise.all([
            import('../config/index.js'),
            import('./prisma.js'),
            import('../app.js'),
          ]);
        },
      ),
    ).rejects.toThrow(DbTargetGuardError);

    expect(configInitialized).toBe(false);
    expect(prismaInitialized).toBe(false);
    expect(appInitialized).toBe(false);

    vi.doUnmock('../config/index.js');
    vi.doUnmock('./prisma.js');
    vi.doUnmock('../app.js');
  });

  it('keeps api-integration.test.ts and station.repository.integration.test.ts free of pre-guard static app/config/prisma imports', () => {
    const apiTestSrc = readFileSync(resolve(__dirname, '..', 'api-integration.test.ts'), 'utf8');
    const repoTestSrc = readFileSync(resolve(__dirname, '..', 'repositories', 'station.repository.integration.test.ts'), 'utf8');

    for (const src of [apiTestSrc, repoTestSrc]) {
      const staticValueImports = src
        .split('\n')
        .filter((line) => /^\s*import\s+(?!type\b)/.test(line))
        .join('\n');
      expect(staticValueImports).not.toMatch(/['"](\.\/|\.\.\/).*(app|config|prisma|station\.repository)['"]/);
    }
    expect(apiTestSrc).toContain('loadAfterIntegrationGuard');
    expect(repoTestSrc).toContain('assertIntegrationTarget(process.env)');
  });

  it('still blocks unsafe env if configuration/dotenv pre-populated Phase 1 dev values before guard ran', async () => {
    const loader = vi.fn(async () => ({ initialized: true }));
    await expect(
      loadAfterIntegrationGuard(
        {
          SAFARAI_INTEGRATION_DB: '1',
          DATABASE_URL: devPooled,
          DIRECT_URL: devDirect,
          SAFARAI_PHASE1_ENDPOINT: DEV_EP,
          SAFARAI_INTEGRATION_ENDPOINT: undefined,
        },
        loader,
      ),
    ).rejects.toThrow(DbTargetGuardError);
    expect(loader).not.toHaveBeenCalled();
  });
});
