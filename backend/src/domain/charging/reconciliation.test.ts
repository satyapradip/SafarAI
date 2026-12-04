import { describe, it, expect } from 'vitest';
import {
  DEFAULT_RECONCILIATION_POLICY,
  evaluateReconciliationProtection,
  evaluateStationReconciliation,
  isScanEligibleForMissingReconciliation,
  ProviderScanKindEnum,
  ProviderScanOutcomeEnum,
  type ScanCompletenessEvidence,
  type StationReconciliationSnapshot,
} from './reconciliation.js';

function stationSnapshot(overrides: Partial<StationReconciliationSnapshot> = {}): StationReconciliationSnapshot {
  return {
    provider: 'open_charge_map',
    providerStationId: '487809',
    adminUserId: null,
    sourceType: 'OPEN_CHARGE_MAP',
    lastVerifiedAt: null,
    status: 'ACTIVE',
    reconciliationState: 'ACTIVE',
    missedScanCount: 0,
    lastSeenInScanAt: new Date('2026-11-01T00:00:00Z'),
    missingSince: null,
    softDeactivatedAt: null,
    ...overrides,
  };
}

function validFullScan(dateIso: string): ScanCompletenessEvidence {
  return {
    scanKind: ProviderScanKindEnum.FULL_SNAPSHOT,
    outcome: ProviderScanOutcomeEnum.COMPLETED,
    isComplete: true,
    startedFromBeginning: true,
    cursorIn: '0',
    reachedEnd: true,
    allPagesSucceeded: true,
    pagesFetched: 12,
    pagesFailed: 0,
    processingFailed: false,
    scanCompletedAt: new Date(dateIso),
  };
}

describe('scan-kind and completeness eligibility gating (Objective A)', () => {
  it('accepts ONLY a complete successful FULL_SNAPSHOT starting from beginning with zero page/processing failures', () => {
    expect(isScanEligibleForMissingReconciliation(validFullScan('2026-11-26T00:00:00Z'))).toBe(true);
  });

  it.each<[string, ScanCompletenessEvidence]>([
    [
      'successful INCREMENTAL_DELTA reaching empty terminal page',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        scanKind: ProviderScanKindEnum.INCREMENTAL_DELTA,
      },
    ],
    [
      'BOUNDED_SAMPLE even if marked COMPLETED and reachedEnd',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        scanKind: ProviderScanKindEnum.BOUNDED_SAMPLE,
      },
    ],
    [
      'failed FULL_SNAPSHOT (FAILED)',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        outcome: ProviderScanOutcomeEnum.FAILED,
        isComplete: false,
      },
    ],
    [
      'partial / timed-out / rate-limited FULL_SNAPSHOT',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        outcome: ProviderScanOutcomeEnum.RATE_LIMITED,
        isComplete: false,
        reachedEnd: false,
      },
    ],
    [
      'FULL_SNAPSHOT with earlier failed page even when final page reached []',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        pagesFailed: 1,
        allPagesSucceeded: false,
      },
    ],
    [
      'FULL_SNAPSHOT with processingFailed=true even when HTTP pages succeeded',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        processingFailed: true,
      },
    ],
    [
      'FULL_SNAPSHOT that resumed mid-cursor instead of starting at beginning',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        startedFromBeginning: false,
        cursorIn: '103604',
      },
    ],
    [
      'FULL_SNAPSHOT where cursorIn was non-zero despite startedFromBeginning flag',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        startedFromBeginning: true,
        cursorIn: '485927',
      },
    ],
    [
      'single empty page response alone without scan kind / full-run evidence',
      {
        reachedEnd: true,
        outcome: ProviderScanOutcomeEnum.COMPLETED,
        scanCompletedAt: new Date('2026-11-26T00:00:00Z'),
      },
    ],
    [
      'empty or missing scan evidence (fail closed)',
      {},
    ],
    [
      'inconsistent zero pagesFetched or invalid completion timestamp',
      {
        ...validFullScan('invalid-date'),
        pagesFetched: 0,
      },
    ],
    [
      'fractional pagesFetched or whitespace cursorIn',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        pagesFetched: 1.5,
        cursorIn: '   ',
      },
    ],
    [
      'completed FULL_SNAPSHOT with null scanCompletedAt',
      {
        ...validFullScan('2026-11-26T00:00:00Z'),
        scanCompletedAt: null,
      },
    ],
  ])('rejects %s for missing-station reconciliation', (_label, ineligibleScan) => {
    expect(isScanEligibleForMissingReconciliation(ineligibleScan)).toBe(false);

    const decision = evaluateStationReconciliation(stationSnapshot(), {
      observedInScan: false,
      scan: ineligibleScan,
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(decision.changed).toBe(false);
    expect(decision.nextStatus).toBe('ACTIVE');
    expect(decision.nextReconciliationState).toBe('ACTIVE');
    expect(decision.nextMissedScanCount).toBe(0);
    expect(decision.physicalDelete).toBe(false);
  });

  it('requires BOTH >= 3 consecutive FULL_SNAPSHOT scans AND >= 14 day grace before SOFT_DEACTIVATED (`OFFLINE`), and recovers cleanly', () => {
    const d1 = evaluateStationReconciliation(stationSnapshot(), {
      observedInScan: false,
      scan: validFullScan('2026-11-01T00:00:00Z'),
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
      policy: DEFAULT_RECONCILIATION_POLICY,
    });
    expect(d1).toMatchObject({
      changed: true,
      nextStatus: 'ACTIVE',
      nextReconciliationState: 'MISSING_GRACE',
      nextMissedScanCount: 1,
      physicalDelete: false,
    });

    // Interleaved INCREMENTAL_DELTA does NOT increment missedScanCount even during MISSING_GRACE.
    const graceState = stationSnapshot({
      reconciliationState: d1.nextReconciliationState,
      missedScanCount: 2,
      missingSince: d1.nextMissingSince,
    });
    const afterDelta = evaluateStationReconciliation(graceState, {
      observedInScan: false,
      scan: { ...validFullScan('2026-11-20T00:00:00Z'), scanKind: 'INCREMENTAL_DELTA' },
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(afterDelta.changed).toBe(false);
    expect(afterDelta.nextMissedScanCount).toBe(2);

    // 3rd scan too early (day 5) stays MISSING_GRACE + ACTIVE
    const d3Early = evaluateStationReconciliation(graceState, {
      observedInScan: false,
      scan: validFullScan('2026-11-06T00:00:00Z'),
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(d3Early.nextStatus).toBe('ACTIVE');
    expect(d3Early.nextReconciliationState).toBe('MISSING_GRACE');
    expect(d3Early.nextMissedScanCount).toBe(3);

    // Day 20 complete full snapshot -> SOFT_DEACTIVATED (`OFFLINE`)
    const s3 = stationSnapshot({
      reconciliationState: d3Early.nextReconciliationState,
      missedScanCount: d3Early.nextMissedScanCount,
      missingSince: d3Early.nextMissingSince,
    });
    const d4 = evaluateStationReconciliation(s3, {
      observedInScan: false,
      scan: validFullScan('2026-11-21T00:00:00Z'),
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(d4).toMatchObject({
      changed: true,
      nextStatus: 'OFFLINE',
      nextReconciliationState: 'SOFT_DEACTIVATED',
      nextMissedScanCount: 4,
      physicalDelete: false,
    });

    // Recovery upon reappearance
    const softDead = stationSnapshot({
      status: 'OFFLINE',
      reconciliationState: 'SOFT_DEACTIVATED',
      missedScanCount: 4,
      missingSince: d4.nextMissingSince,
      softDeactivatedAt: d4.nextSoftDeactivatedAt,
    });
    const recovered = evaluateStationReconciliation(softDead, {
      observedInScan: true,
      scan: validFullScan('2026-11-26T10:00:00Z'),
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(recovered).toMatchObject({
      changed: true,
      nextStatus: 'ACTIVE',
      nextReconciliationState: 'ACTIVE',
      nextMissedScanCount: 0,
      nextMissingSince: null,
      nextSoftDeactivatedAt: null,
      restoredFromSoftDeactivation: true,
      physicalDelete: false,
    });
  });
});

describe('protected & manually managed station safeguards (Objective C)', () => {
  const matureGraceScan = validFullScan('2026-11-26T00:00:00Z');
  const agedMissingSince = new Date('2026-11-01T00:00:00Z');

  it.each<[string, Partial<StationReconciliationSnapshot>, string]>([
    ['admin-owned station', { adminUserId: 'user-admin-1', missedScanCount: 5, missingSince: agedMissingSince }, 'ADMIN_OWNED'],
    [
      'manual identity station (null, null)',
      { provider: null, providerStationId: null, missedScanCount: 5, missingSince: agedMissingSince },
      'MANUAL_IDENTITY',
    ],
    [
      'manually verified sourceType station',
      { sourceType: 'MANUAL_VERIFIED', missedScanCount: 5, missingSince: agedMissingSince },
      'MANUAL_IDENTITY',
    ],
    [
      'trusted independently verified station',
      { lastVerifiedAt: new Date('2026-10-15T00:00:00Z'), missedScanCount: 5, missingSince: agedMissingSince },
      'TRUSTED_VERIFICATION',
    ],
    [
      'higher-trust OCPI source under OCM reconciliation',
      { sourceType: 'OCPI', missedScanCount: 5, missingSince: agedMissingSince },
      'HIGHER_TRUST_SOURCE',
    ],
    [
      'manually maintained OFFLINE station (`ACTIVE` reconciliationState)',
      { status: 'OFFLINE', reconciliationState: 'ACTIVE', missedScanCount: 5, missingSince: agedMissingSince },
      'MANUALLY_OFFLINE',
    ],
  ])('blocks deactivation and mutation for %s (%s)', (_label, patch, expectedReason) => {
    const snap = stationSnapshot(patch);
    const check = evaluateReconciliationProtection(snap, 'OPEN_CHARGE_MAP');
    expect(check).toEqual({ protected: true, reason: expectedReason });

    const absentDecision = evaluateStationReconciliation(snap, {
      observedInScan: false,
      scan: matureGraceScan,
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(absentDecision.changed).toBe(false);
    expect(absentDecision.blockedByProtection).toBe(true);
    expect(absentDecision.protectionReason).toBe(expectedReason);
    expect(absentDecision.nextStatus).toBe(snap.status);
    expect(absentDecision.nextMissedScanCount).toBe(snap.missedScanCount);
  });

  it('never re-activates a manually maintained OFFLINE station when observed again upstream', () => {
    const manualOffline = stationSnapshot({
      status: 'OFFLINE',
      reconciliationState: 'ACTIVE',
      missedScanCount: 0,
    });
    const decision = evaluateStationReconciliation(manualOffline, {
      observedInScan: true,
      scan: matureGraceScan,
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
    });
    expect(decision.changed).toBe(false);
    expect(decision.blockedByProtection).toBe(true);
    expect(decision.protectionReason).toBe('MANUALLY_OFFLINE');
    expect(decision.nextStatus).toBe('OFFLINE');
    expect(decision.restoredFromSoftDeactivation).toBe(false);
  });
});
