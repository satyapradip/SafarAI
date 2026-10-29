import { describe, it, expect } from 'vitest';
import type { StationAvailabilityDto } from '@safarai/types';
import { describeStationAvailability, isReportedAvailable, NO_VERIFIED_CHARGING_DATA } from './station-availability';

const provenance = { sourceType: 'OPERATOR_API', sourceName: 'Example CPO', fetchedAt: '2026-10-27T10:00:00.000Z' } as const;

function availability(overrides: Partial<StationAvailabilityDto>): StationAvailabilityDto {
  return {
    state: 'UNKNOWN',
    availableCount: null,
    totalCount: null,
    freshness: 'UNKNOWN',
    provenance: null,
    ...overrides,
  } as StationAvailabilityDto;
}

describe('station availability (R0: no invented availability)', () => {
  it('labels UNKNOWN or missing availability as not reported, never as available', () => {
    for (const a of [null, undefined, availability({})]) {
      const d = describeStationAvailability(a);
      expect(d.label).toBe('Availability not reported');
      expect(d.tone).toBe('unknown');
      expect(isReportedAvailable(a)).toBe(false);
    }
  });

  it('does not present a stale or expired AVAILABLE observation as current', () => {
    for (const freshness of ['STALE', 'EXPIRED', 'UNKNOWN', 'CONFLICTING', 'UNAVAILABLE'] as const) {
      const a = availability({ state: 'AVAILABLE', availableCount: 4, totalCount: 6, freshness, provenance });
      const d = describeStationAvailability(a);
      expect(d.tone).toBe('unknown');
      expect(d.label).not.toMatch(/\d/);
      expect(isReportedAvailable(a)).toBe(false);
    }
  });

  it('shows counts only from a fresh source report, attributed to the source', () => {
    const fresh = availability({ state: 'AVAILABLE', availableCount: 2, totalCount: 4, freshness: 'FRESH', provenance });
    const d = describeStationAvailability(fresh);
    expect(d.label).toBe('2 of 4 reported available');
    expect(d.tone).toBe('available');
    expect(d.source).toBe('Example CPO');
    expect(isReportedAvailable(fresh)).toBe(true);

    const full = availability({ state: 'AVAILABLE', availableCount: 0, totalCount: 4, freshness: 'FRESH', provenance });
    expect(isReportedAvailable(full)).toBe(false);
  });

  it('never uses "live", "confirmed" or "guaranteed" wording', () => {
    const states = ['AVAILABLE', 'OCCUPIED', 'FAULTED', 'OFFLINE', 'UNKNOWN'] as const;
    for (const state of states) {
      const d = describeStationAvailability(availability({ state, freshness: 'FRESH', provenance }));
      expect(d.label).not.toMatch(/live|confirmed|guarantee|free/i);
    }
    expect(NO_VERIFIED_CHARGING_DATA).toBe('No verified charging data available.');
  });
});
