import { describe, it, expect } from 'vitest';
import {
  assertIntegrationTarget,
  assertPhase1Target,
  assertResetConfirmed,
  DbTargetGuardError,
  parseNeonUrl,
} from './target-guard.js';

const EP = 'ep-quiet-sky-123456';
const direct = `postgresql://${EP}.ap-south-1.aws.neon.tech/db?sslmode=require`;
const pooled = `postgresql://${EP}-pooler.ap-south-1.aws.neon.tech/db?sslmode=require`;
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
  it('requires the opt-in', () => {
    expect(() => assertIntegrationTarget({ DATABASE_URL: direct })).toThrow(DbTargetGuardError);
  });
  it('requires an explicit matching endpoint for remote DBs', () => {
    const base = { SAFARAI_INTEGRATION_DB: '1', DATABASE_URL: direct };
    expect(() => assertIntegrationTarget(base)).toThrow(DbTargetGuardError);
    expect(() => assertIntegrationTarget({ ...base, SAFARAI_PHASE1_ENDPOINT: 'ep-other-main-999999' })).toThrow(
      DbTargetGuardError,
    );
    expect(assertIntegrationTarget({ ...base, SAFARAI_PHASE1_ENDPOINT: EP }).endpointId).toBe(EP);
  });
  it('allows a local disposable database', () => {
    expect(
      assertIntegrationTarget({ SAFARAI_INTEGRATION_DB: '1', DATABASE_URL: 'postgresql://localhost:5432/t' })
        .endpointId,
    ).toBe('local');
  });
});
