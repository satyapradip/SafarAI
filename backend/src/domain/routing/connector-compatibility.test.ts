import { describe, it, expect } from 'vitest';
import {
  PRODUCTION_CONNECTOR_TRUST,
  isStationVerificationCurrent,
  stationConnectorVerdict,
  type ConnectorTrustPolicy,
  type StationConnectorFacts,
} from './connector-compatibility.js';

const NOW = new Date('2026-10-13T10:00:00.000Z');
const VERIFIED = { lastVerifiedAt: '2026-10-01T00:00:00.000Z', expiresAt: '2026-11-01T00:00:00.000Z' };
// A test-only policy standing in for a future approved, verified ingestion adapter.
const TRUST_OCPI: ConnectorTrustPolicy = { trustedSources: ['OCPI'] };

const station = (
  connectors: StationConnectorFacts['connectors'],
  verification: Pick<StationConnectorFacts, 'lastVerifiedAt' | 'expiresAt'> = VERIFIED,
): StationConnectorFacts => ({ connectors, ...verification });

describe('station connector verdict (DEC-052)', () => {
  it('trusts nothing in production, whatever the source label', () => {
    for (const sourceType of ['BEE', 'OPEN_CHARGE_MAP', 'OCPI', 'OPERATOR_API', 'MANUAL_VERIFIED', 'USER_REPORTED'] as const) {
      const verdict = stationConnectorVerdict(['CCS2'], station([{ connectorType: 'CCS2', sourceType }]), PRODUCTION_CONNECTOR_TRUST, NOW);
      expect(verdict).toEqual({ kind: 'UNKNOWN', reason: 'UNVERIFIED_CONNECTOR_DATA' });
    }
    expect(PRODUCTION_CONNECTOR_TRUST.trustedSources).toEqual([]);
    expect(Object.isFrozen(PRODUCTION_CONNECTOR_TRUST)).toBe(true);
  });

  it('does not treat a MANUAL_VERIFIED label without verification facts as verified', () => {
    const labelOnly = station([{ connectorType: 'CCS2', sourceType: 'MANUAL_VERIFIED' }], { lastVerifiedAt: null, expiresAt: null });
    expect(stationConnectorVerdict(['CCS2'], labelOnly, { trustedSources: ['MANUAL_VERIFIED'] }, NOW)).toEqual({
      kind: 'UNKNOWN',
      reason: 'UNVERIFIED_CONNECTOR_DATA',
    });
  });

  it('is COMPATIBLE only for a verified, current, trusted connector the vehicle supports', () => {
    const verdict = stationConnectorVerdict(['TYPE2', 'CCS2'], station([{ connectorType: 'CCS2', sourceType: 'OCPI' }]), TRUST_OCPI, NOW);
    expect(verdict).toEqual({ kind: 'COMPATIBLE', connectorType: 'CCS2' });
  });

  it('is INCOMPATIBLE only when verified connectors exist and nothing reported is supported', () => {
    const verdict = stationConnectorVerdict(['CCS2'], station([{ connectorType: 'CHADEMO', sourceType: 'OCPI' }]), TRUST_OCPI, NOW);
    expect(verdict).toEqual({ kind: 'INCOMPATIBLE' });
  });

  it('stays UNKNOWN when only an unverified claim matches', () => {
    const verdict = stationConnectorVerdict(
      ['CCS2'],
      station([
        { connectorType: 'CHADEMO', sourceType: 'OCPI' },
        { connectorType: 'CCS2', sourceType: 'USER_REPORTED' },
      ]),
      TRUST_OCPI,
      NOW,
    );
    expect(verdict).toEqual({ kind: 'UNKNOWN', reason: 'UNVERIFIED_CONNECTOR_DATA' });
  });

  it('stays UNKNOWN without connector data, and never calls it incompatible', () => {
    expect(stationConnectorVerdict(['CCS2'], station([]), TRUST_OCPI, NOW)).toEqual({ kind: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' });
  });

  it('stays UNKNOWN when the verification has expired, is missing an expiry or lies in the future', () => {
    const ccs2 = [{ connectorType: 'CCS2' as const, sourceType: 'OCPI' as const }];
    for (const verification of [
      { lastVerifiedAt: '2026-09-01T00:00:00.000Z', expiresAt: '2026-10-01T00:00:00.000Z' },
      { lastVerifiedAt: '2026-10-01T00:00:00.000Z', expiresAt: null },
      { lastVerifiedAt: '2026-10-20T00:00:00.000Z', expiresAt: '2026-11-01T00:00:00.000Z' },
      { lastVerifiedAt: 'not-a-date', expiresAt: '2026-11-01T00:00:00.000Z' },
    ]) {
      expect(isStationVerificationCurrent(station(ccs2, verification), NOW)).toBe(false);
      expect(stationConnectorVerdict(['CCS2'], station(ccs2, verification), TRUST_OCPI, NOW).kind).toBe('UNKNOWN');
    }
  });
});
