import { describe, it, expect } from 'vitest';
import {
  areSameProviderIdentity,
  normalizeProviderIdentity,
  runIdentityPreflightChecks,
} from './station-identity.js';
import {
  computeQuarantineDedupKey,
  createScanCollisionEvaluator,
  detectBatchCoordinateCollisions,
  evaluateIncomingStationPlacement,
  evaluateScanCoordinateCollisions,
  isStationProtectedFromSource,
  mergeQuarantineSnapshot,
  normalizeIsoCountryCode,
  type ExistingStationRef,
} from './quarantine.js';
import {
  QuarantineReasonEnum,
  type IncomingQuarantineItem,
  type NormalizedStationRecord,
} from '../../providers/charging/charging-provider.js';
import { geodesicDistanceMeters } from '../../providers/routing/geo.js';

function stationDraft(overrides: Partial<NormalizedStationRecord> = {}): NormalizedStationRecord {
  const now = new Date('2026-11-26T16:40:00Z');
  return {
    provider: 'open_charge_map',
    providerStationId: '487809',
    providerRecordUuid: null,
    sourceType: 'OPEN_CHARGE_MAP',
    sourceName: 'Open Charge Map Contributors (CC BY 4.0)',
    licenseId: 'CC-BY-4.0',
    attribution: {
      sourceProviderId: '1',
      sourceProviderTitle: 'Open Charge Map Contributors',
      licenseId: 'CC-BY-4.0',
      licenseText: 'CC BY 4.0',
      isOpenDataLicensed: true,
      isApprovedImport: true,
      attributionText: 'Open Charge Map Contributors (CC BY 4.0)',
      rawPayloadHash: 'abc123',
    },
    name: 'Highway Hub',
    networkName: 'Zeon',
    address: 'NH44',
    town: 'Bengaluru',
    stateOrProvince: 'Karnataka',
    countryCode: 'IN',
    latitude: 12.9716,
    longitude: 77.5946,
    maxPowerKw: 60,
    tariffPerKwh: null,
    reportedTotalSlots: 2,
    availabilityState: 'UNKNOWN',
    availableSlots: null,
    bookingCapability: 'UNKNOWN',
    upstreamStatusTitle: null,
    connectors: [{ connectorType: 'CCS2', powerKw: 60, tariffPerKwh: null, quantity: 2 }],
    rejectedConnectors: [],
    sourceUpdatedAt: now,
    fetchedAt: now,
    lastVerifiedAt: null,
    ...overrides,
  };
}

function quarantineDraft(overrides: Partial<IncomingQuarantineItem> = {}): IncomingQuarantineItem {
  return {
    provider: 'open_charge_map',
    sourceType: 'OPEN_CHARGE_MAP',
    sourceProviderId: '1',
    providerStationId: '999',
    rawName: 'Conflict Station',
    rawLatitude: 12.9719,
    rawLongitude: 77.5947,
    reason: QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
    reasonDetail: 'Within 40m of st-existing-1',
    conflictingStationId: 'st-existing-1',
    detectedAt: new Date('2026-11-26T17:00:00Z'),
    rawPayloadHash: 'hash-1',
    rawSnapshot: { providerStationId: '999', latitude: 12.9719, longitude: 77.5947 },
    ...overrides,
  };
}

describe('station identity normalization & preflight', () => {
  it('distinguishes same-provider, different-ID, cross-provider, and nullable manual identities', () => {
    expect(
      areSameProviderIdentity(
        { provider: 'open_charge_map', providerStationId: '100' },
        { provider: ' OPEN_CHARGE_MAP ', providerStationId: ' 100 ' },
      ),
    ).toBe(true);

    expect(
      areSameProviderIdentity(
        { provider: 'open_charge_map', providerStationId: '100' },
        { provider: 'open_charge_map', providerStationId: '101' },
      ),
    ).toBe(false);

    expect(
      areSameProviderIdentity(
        { provider: 'open_charge_map', providerStationId: '100' },
        { provider: 'ocpi_pulse', providerStationId: '100' },
      ),
    ).toBe(false);

    expect(
      areSameProviderIdentity(
        { provider: null, providerStationId: null },
        { provider: null, providerStationId: null },
      ),
    ).toBe(false);
  });

  it('rejects half-null or blank provider identities while preserving (null, null) manual stations', () => {
    expect(normalizeProviderIdentity(null, null)).toEqual({
      ok: true,
      isManual: true,
      provider: null,
      providerStationId: null,
    });
    expect(normalizeProviderIdentity('open_charge_map', null).ok).toBe(false);
    expect(normalizeProviderIdentity(null, '123').ok).toBe(false);
    expect(normalizeProviderIdentity('open_charge_map', '   ').ok).toBe(false);
  });

  it('identifies duplicate non-null pairs while allowing unlimited manual stations', () => {
    const report = runIdentityPreflightChecks([
      { provider: null, providerStationId: null },
      { provider: null, providerStationId: null },
      { provider: 'open_charge_map', providerStationId: '100' },
      { provider: 'ocpi_pulse', providerStationId: '100' },
      { provider: 'OPEN_CHARGE_MAP', providerStationId: ' 100 ' },
    ]);

    expect(report.clean).toBe(false);
    expect(report.manualCount).toBe(2);
    expect(report.providerCount).toBe(3);
    expect(report.duplicates).toEqual([{ normalizedKey: 'open_charge_map::100', indices: [2, 4] }]);
  });

  it('normalizes ISO country codes without treating missing as proof of India', () => {
    expect(normalizeIsoCountryCode(' in ')).toEqual({ status: 'VALID', code: 'IN' });
    expect(normalizeIsoCountryCode('np')).toEqual({ status: 'VALID', code: 'NP' });
    expect(normalizeIsoCountryCode(null)).toEqual({ status: 'MISSING' });
    expect(normalizeIsoCountryCode('   ')).toEqual({ status: 'MISSING' });
    expect(normalizeIsoCountryCode('IND')).toEqual({ status: 'MALFORMED', rawValue: 'IND' });
    expect(normalizeIsoCountryCode(123)).toEqual({ status: 'MALFORMED', rawValue: '123' });
  });
});

describe('scan-wide coordinate collision policy & spatial review boundaries (Objective B)', () => {
  it('does NOT quarantine 3 legitimate co-located chargers at the same mall/hub (same town/state)', () => {
    const mallBatch = [
      stationDraft({
        providerStationId: 'mall-1',
        name: 'Phoenix Mall Basement B1 AC',
        town: 'Bengaluru',
        stateOrProvince: 'Karnataka',
        connectors: [{ connectorType: 'TYPE2', powerKw: 22, tariffPerKwh: null, quantity: 4 }],
      }),
      stationDraft({
        providerStationId: 'mall-2',
        name: 'Phoenix Mall Basement B2 Fast DC',
        town: 'Bengaluru',
        stateOrProvince: 'Karnataka',
        connectors: [{ connectorType: 'CCS2', powerKw: 60, tariffPerKwh: null, quantity: 2 }],
      }),
      stationDraft({
        providerStationId: 'mall-3',
        name: 'Phoenix Mall Valet Fleet Hub',
        town: 'Bengaluru',
        stateOrProvince: 'Karnataka',
        connectors: [{ connectorType: 'GB_T', powerKw: 30, tariffPerKwh: null, quantity: 1 }],
      }),
    ];

    const res = evaluateScanCoordinateCollisions(mallBatch);
    expect(res.clean.map((r) => r.providerStationId)).toEqual(['mall-1', 'mall-2', 'mall-3']);
    expect(res.quarantined).toEqual([]);
  });

  it('keeps 3 identical-coordinate chargers with distinct connector/station identities clean in same locality', () => {
    const hub = [
      stationDraft({
        providerStationId: 'hub-ccs2',
        town: 'New Delhi',
        stateOrProvince: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        connectors: [{ connectorType: 'CCS2', powerKw: 120, tariffPerKwh: null, quantity: 2 }],
      }),
      stationDraft({
        providerStationId: 'hub-type2',
        town: 'New Delhi',
        stateOrProvince: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        connectors: [{ connectorType: 'TYPE2', powerKw: 22, tariffPerKwh: null, quantity: 2 }],
      }),
      stationDraft({
        providerStationId: 'hub-chademo',
        town: 'New Delhi',
        stateOrProvince: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        connectors: [{ connectorType: 'CHADEMO', powerKw: 50, tariffPerKwh: null, quantity: 1 }],
      }),
    ];

    const res = detectBatchCoordinateCollisions(hub);
    expect(res.clean).toHaveLength(3);
    expect(res.quarantined).toHaveLength(0);
  });

  it('detects a cross-city coordinate clone even with only TWO records', () => {
    const twoCityClone = [
      stationDraft({
        providerStationId: '502267',
        town: 'Bengaluru',
        stateOrProvince: 'Karnataka',
        latitude: 23.031837,
        longitude: 72.511272,
      }),
      stationDraft({
        providerStationId: '502268',
        town: 'Ahmedabad',
        stateOrProvince: 'Gujarat',
        latitude: 23.031837,
        longitude: 72.511272,
      }),
    ];

    const res = evaluateScanCoordinateCollisions(twoCityClone);
    expect(res.clean).toEqual([]);
    expect(res.quarantined).toHaveLength(2);
    expect(res.quarantined[0].reason).toBe(QuarantineReasonEnum.SUSPECTED_COORDINATE_COLLISION);
    expect(res.quarantined[1].reason).toBe(QuarantineReasonEnum.SUSPECTED_COORDINATE_COLLISION);
  });

  it('detects coordinate clones split across separate HTTP pages via ScanCollisionEvaluator', () => {
    const page1 = [
      stationDraft({
        providerStationId: '502267',
        name: 'MobiLane Blr',
        town: 'Bengaluru',
        stateOrProvince: 'Karnataka',
        latitude: 23.031837,
        longitude: 72.511272,
      }),
      stationDraft({
        providerStationId: '494161',
        name: 'Hyd Standalone',
        town: 'Hyderabad',
        stateOrProvince: 'Telangana',
        latitude: 17.467012,
        longitude: 78.309106,
      }),
    ];
    const page2 = [
      stationDraft({
        providerStationId: '502268',
        name: 'MobiLane Amd',
        town: 'Ahmedabad',
        stateOrProvince: 'Gujarat',
        latitude: 23.031837,
        longitude: 72.511272,
      }),
    ];

    // Single-page checks alone cannot see cross-page clones; scan-wide evaluator catches both cleanly.
    const evaluator = createScanCollisionEvaluator().addPage(page1, 0).addPage(page2, 1);
    const res = evaluator.evaluate(new Date('2026-11-26T17:10:00Z'));
    expect(res.clean.map((r) => r.providerStationId)).toEqual(['494161']);
    expect(res.quarantined.map((q) => q.providerStationId)).toEqual(['502267', '502268']);
    expect(res.quarantined[0].rawSnapshot?.pageIndex).toBe(0);
    expect(res.quarantined[1].rawSnapshot?.pageIndex).toBe(1);
  });

  it('separates providers cleanly during scan collision detection while using <= 75m review signal on placement', () => {
    // Different providers at the exact same location with differing locality labels must NOT falsely
    // fire SUSPECTED_COORDINATE_COLLISION; cross-provider sites stay clean and undergo <= 75m review on placement.
    const multiProvider = [
      stationDraft({
        provider: 'open_charge_map',
        sourceType: 'OPEN_CHARGE_MAP',
        providerStationId: 'OCM-1',
        town: 'Bengaluru',
        stateOrProvince: 'Karnataka',
        latitude: 12.9716,
        longitude: 77.5946,
      }),
      stationDraft({
        provider: 'ocpi_pulse',
        sourceType: 'OCPI',
        providerStationId: 'PULSE-1',
        town: 'Whitefield',
        stateOrProvince: 'Karnataka',
        latitude: 12.9716,
        longitude: 77.5946,
      }),
    ];

    const scanRes = evaluateScanCoordinateCollisions(multiProvider);
    expect(scanRes.clean).toHaveLength(2);
    expect(scanRes.quarantined).toEqual([]);
  });

  it('enforces exact 5m boundary in clone detection (<= 5m vs just beyond 5m)', () => {
    const baseLat = 12.9716;
    const baseLng = 77.5946;
    const metersPerDegLat = (Math.PI / 180) * 6_371_008.8;
    // Nudge 1e-12 deg inside floating-point rounding so distance is ~5.000m and strictly <= 5.0
    const exactOrInsideDelta = 5.0 / metersPerDegLat - 1e-12;
    const beyondDelta = 5.15 / metersPerDegLat;

    const dAt5 = geodesicDistanceMeters([baseLng, baseLat], [baseLng, baseLat + exactOrInsideDelta]);
    expect(dAt5).toBeLessThanOrEqual(5.0);
    expect(dAt5).toBeCloseTo(5.0, 4);
    expect(geodesicDistanceMeters([baseLng, baseLat], [baseLng, baseLat + beyondDelta])).toBeGreaterThan(5.0);

    const within5 = evaluateScanCoordinateCollisions([
      stationDraft({ providerStationId: 'A', town: 'CityA', stateOrProvince: 'S1', latitude: baseLat, longitude: baseLng }),
      stationDraft({
        providerStationId: 'B',
        town: 'CityB',
        stateOrProvince: 'S2',
        latitude: baseLat + exactOrInsideDelta,
        longitude: baseLng,
      }),
    ]);
    expect(within5.quarantined).toHaveLength(2);

    const beyond5 = evaluateScanCoordinateCollisions([
      stationDraft({ providerStationId: 'A', town: 'CityA', stateOrProvince: 'S1', latitude: baseLat, longitude: baseLng }),
      stationDraft({
        providerStationId: 'B',
        town: 'CityB',
        stateOrProvince: 'S2',
        latitude: baseLat + beyondDelta,
        longitude: baseLng,
      }),
    ]);
    expect(beyond5.clean).toHaveLength(2);
    expect(beyond5.quarantined).toHaveLength(0);
  });

  it('enforces exact 75m spatial proximity threshold (review signal only) vs > 75m CREATE, plus approved overrides', () => {
    const baseLat = 12.9716;
    const baseLng = 77.5946;
    const existing: ExistingStationRef[] = [
      {
        id: 'st-existing-1',
        provider: 'ocpi_pulse',
        providerStationId: 'LOC-1',
        adminUserId: null,
        sourceType: 'OCPI',
        lastVerifiedAt: null,
        latitude: baseLat,
        longitude: baseLng,
        name: 'Pulse Plaza',
      },
    ];

    const metersPerDegLat = (Math.PI / 180) * 6_371_008.8;
    const at75Lat = baseLat + (75.0 / metersPerDegLat - 1e-12);
    const beyond75Lat = baseLat + 75.3 / metersPerDegLat;

    const dAt75 = geodesicDistanceMeters([baseLng, baseLat], [baseLng, at75Lat]);
    expect(dAt75).toBeLessThanOrEqual(75.0);
    expect(dAt75).toBeCloseTo(75.0, 4);
    expect(geodesicDistanceMeters([baseLng, baseLat], [baseLng, beyond75Lat])).toBeGreaterThan(75.0);

    const at75Decision = evaluateIncomingStationPlacement(
      stationDraft({ providerStationId: '999', latitude: at75Lat, longitude: baseLng }),
      existing,
    );
    expect(at75Decision.action).toBe('QUARANTINE');
    if (at75Decision.action === 'QUARANTINE') {
      expect(at75Decision.item.reason).toBe(QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW);
      expect(at75Decision.item.conflictingStationId).toBe('st-existing-1');
    }

    const beyond75Decision = evaluateIncomingStationPlacement(
      stationDraft({ providerStationId: '1000', latitude: beyond75Lat, longitude: baseLng }),
      existing,
    );
    expect(beyond75Decision.action).toBe('CREATE');

    // Once approved as RESOLVED_NEW_STATION, co-located site passes cleanly without merging into Pulse Plaza.
    const approvedDecision = evaluateIncomingStationPlacement(
      stationDraft({ providerStationId: '999', latitude: at75Lat, longitude: baseLng }),
      existing,
      { approvedDistinctKeys: new Set(['open_charge_map::999']) },
    );
    expect(approvedDecision.action).toBe('CREATE');
  });

  it('evaluates 6,000 scattered + pinned records with grid bucketing in linear sub-second runtime', () => {
    const records: NormalizedStationRecord[] = [];
    for (let i = 0; i < 5_000; i++) {
      records.push(
        stationDraft({
          providerStationId: `spread-${i}`,
          town: `Town-${i}`,
          stateOrProvince: 'Karnataka',
          latitude: 10.0 + (i % 200) * 0.1,
          longitude: 74.0 + Math.floor(i / 200) * 0.1,
        }),
      );
    }
    for (let i = 0; i < 1_000; i++) {
      // 1,000 co-located records pinned onto one hub coordinate (would stress naive O(n^2) loops)
      records.push(
        stationDraft({
          providerStationId: `hub-pin-${i}`,
          town: 'Bengaluru',
          stateOrProvince: 'Karnataka',
          latitude: 12.9716,
          longitude: 77.5946,
        }),
      );
    }

    const started = performance.now();
    const res = evaluateScanCoordinateCollisions(records);
    const elapsedMs = performance.now() - started;

    expect(res.clean).toHaveLength(6_000);
    expect(res.quarantined).toHaveLength(0);
    expect(elapsedMs).toBeLessThan(1_000);
  });

  it('protects admin-owned, independently verified, and higher-trust stations individually', () => {
    const base: ExistingStationRef = {
      id: 'st-1',
      provider: 'open_charge_map',
      providerStationId: '487809',
      adminUserId: null,
      sourceType: 'OPEN_CHARGE_MAP',
      lastVerifiedAt: null,
      latitude: 12.97,
      longitude: 77.59,
      name: 'Station',
    };

    expect(isStationProtectedFromSource({ ...base, adminUserId: 'admin-1' }, 'OPEN_CHARGE_MAP')).toBe(true);
    expect(isStationProtectedFromSource({ ...base, lastVerifiedAt: new Date() }, 'OPEN_CHARGE_MAP')).toBe(true);
    expect(isStationProtectedFromSource({ ...base, sourceType: 'OCPI' }, 'OPEN_CHARGE_MAP')).toBe(true);
    expect(isStationProtectedFromSource(base, 'OPEN_CHARGE_MAP')).toBe(false);

    const decision = evaluateIncomingStationPlacement(
      stationDraft({ providerStationId: '487809' }),
      [{ ...base, sourceType: 'OCPI' }],
    );
    expect(decision.action).toBe('QUARANTINE');
    if (decision.action === 'QUARANTINE') {
      expect(decision.item.reason).toBe(QuarantineReasonEnum.CONFLICTING_PROVIDER_IDENTITY);
    }
  });
});

describe('quarantine deterministic dedup key & snapshot merge (Objective D)', () => {
  it('stays deterministic across repeated detections while separating distinct reasons, providers, conflicts, and un-IDed payloads', () => {
    const a1 = computeQuarantineDedupKey(quarantineDraft({ rawPayloadHash: 'hash-scan-1' }));
    const a2 = computeQuarantineDedupKey(quarantineDraft({ rawPayloadHash: 'hash-scan-2' }));
    expect(a1).toBe(a2);

    const diffConflict = computeQuarantineDedupKey(quarantineDraft({ conflictingStationId: 'st-existing-2' }));
    const diffReason = computeQuarantineDedupKey(quarantineDraft({ reason: QuarantineReasonEnum.OUT_OF_COUNTRY_BOUNDS, conflictingStationId: null }));
    const diffProvider = computeQuarantineDedupKey(quarantineDraft({ provider: 'ocpi_pulse' }));
    const anon1 = computeQuarantineDedupKey(quarantineDraft({ providerStationId: null, rawPayloadHash: 'anon-hash-1', conflictingStationId: null }));
    const anon2 = computeQuarantineDedupKey(quarantineDraft({ providerStationId: null, rawPayloadHash: 'anon-hash-2', conflictingStationId: null }));

    expect(new Set([a1, diffConflict, diffReason, diffProvider, anon1, anon2]).size).toBe(6);

    const merged = mergeQuarantineSnapshot(
      { initialFlag: true, town: 'Bengaluru' },
      { providerStationId: '999', dateLastStatusUpdate: '2026-11-26T17:15:00Z' },
      { detectedAt: new Date('2026-11-26T17:15:00Z'), rawPayloadHash: 'hash-scan-2', reasonDetail: 'Still within 40m' },
    );
    expect(merged.initialFlag).toBe(true);
    expect(merged.latestRawPayloadHash).toBe('hash-scan-2');
    expect(merged.latestObservation).toEqual({ providerStationId: '999', dateLastStatusUpdate: '2026-11-26T17:15:00Z' });
  });
});
