import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SosIncidentResponse } from '@safarai/types';
import {
  NATIONAL_HELPLINES_FALLBACK,
  SOS_CONTACTS_NOT_CONFIGURED,
  SOS_DISPATCH_NOT_CONNECTED,
  SOS_LOCATION_REQUIRED,
  SOS_FIX_INACCURATE_ABOVE_M,
  SOS_FIX_STALE_AFTER_MS,
  SOS_FIX_UPDATE_HINT,
  SOS_LOCATION_SENT_NOTE,
  SOS_RECORD_FAILED,
  describeFixWhenSent,
  describeLocationFix,
  describeRecordedLocation,
  deviceFixFromPosition,
  formatFixAge,
  describeRecordedIncident,
} from './emergency';

describe('emergency copy (R0: no fake SOS dispatch)', () => {
  it('states that dispatch is not connected and that SafarAI sends nobody', () => {
    expect(SOS_DISPATCH_NOT_CONNECTED).toMatch(/not currently connected/);
    expect(SOS_DISPATCH_NOT_CONNECTED).toMatch(/does not contact emergency services or send help/);
    expect(SOS_RECORD_FAILED).toMatch(/Nobody has been notified/);
    expect(SOS_LOCATION_REQUIRED).toMatch(/location is not available/);
    expect(SOS_CONTACTS_NOT_CONFIGURED).toMatch(/^Not configured/);
  });

  it('never claims a dispatch, responder, rescue vehicle, ETA or guarantee', () => {
    const all = [SOS_DISPATCH_NOT_CONNECTED, SOS_RECORD_FAILED, SOS_LOCATION_REQUIRED, SOS_CONTACTS_NOT_CONFIGURED].join(' ');
    expect(all).not.toMatch(/\bdispatched\b|technician|rescue van|\bETA\b|\bSLA\b|guarantee|on (the|its) way/i);
  });

  it('describes a recorded incident from its own NOT_CONNECTED dispatch state', () => {
    const incident: SosIncidentResponse = {
      incidentId: 'abc',
      status: 'CREATED',
      createdAt: '2026-10-27T10:00:00.000Z',
      dispatch: { state: 'NOT_CONNECTED', message: 'Emergency dispatch is not currently connected.' },
      location: { latitude: 22.5, longitude: 88.3 },
      helplines: [],
    };
    const d = describeRecordedIncident(incident);
    expect(d.title).toBe('Incident record saved (abc)');
    expect(d.body).toBe('Emergency dispatch is not currently connected.');
  });

  it('keeps the national numbers identical to the backend list and invents no hotline', () => {
    // DEC-071: nationwide numbers only. 108 (state-operated), 1091 and 181 (not in every state) are not listed.
    expect(NATIONAL_HELPLINES_FALLBACK.map((h) => h.number)).toEqual(['112', '1033']);
    for (const absent of ['108', '102', '104', '1091', '181']) {
      expect(NATIONAL_HELPLINES_FALLBACK.map((h) => h.number)).not.toContain(absent);
    }
    // Field for field the same as backend/src/services/sos.service.ts NATIONAL_HELPLINES.
    const backend = readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), '../../../backend/src/services/sos.service.ts'), 'utf8');
    const block = backend.slice(backend.indexOf('const NATIONAL_HELPLINES'), backend.indexOf('];', backend.indexOf('const NATIONAL_HELPLINES')));
    const backendEntries = [...block.matchAll(/name: '([^']*)',\s*number: '([^']*)',\s*description: '([^']*)',\s*iconType: '([^']*)'/g)].map(
      ([, name, number, description, iconType]) => ({ name, number, description, iconType })
    );
    expect(backendEntries).toEqual(NATIONAL_HELPLINES_FALLBACK);
    expect(NATIONAL_HELPLINES_FALLBACK.find((h) => h.number === '1033')?.description).toMatch(/NHAI tolled National Highways/);
    for (const h of NATIONAL_HELPLINES_FALLBACK) {
      expect(h.number).not.toMatch(/^1800/);
      expect(`${h.name} ${h.description}`).not.toMatch(/24\/7|verified|fast|dispatch|guarantee|towing|crane/i);
    }
  });
});

// Phase 1: SOS location transparency. A fix keeps its accuracy and time; the UI shows its age and states
// missing, stale and approximate fixes plainly. Clocks and positions are fixed values (no device, no
// network, no SOS request).
describe('SOS location fix (deterministic clock)', () => {
  const T0 = Date.UTC(2026, 9, 30, 6, 0, 0);
  const position = (overrides: { latitude?: number; longitude?: number; accuracy?: number | null; timestamp?: number | null } = {}) => ({
    coords: {
      latitude: overrides.latitude ?? 12.9716,
      longitude: overrides.longitude ?? 77.5946,
      accuracy: overrides.accuracy === undefined ? 18.4 : overrides.accuracy,
    },
    timestamp: overrides.timestamp === undefined ? T0 : overrides.timestamp,
  });

  it('keeps accuracy (rounded) and the fix time from a browser position', () => {
    expect(deviceFixFromPosition(position())).toEqual({ latitude: 12.9716, longitude: 77.5946, accuracyMeters: 18, timestamp: T0 });
  });

  it('records unknown accuracy and time as null, never a default', () => {
    expect(deviceFixFromPosition(position({ accuracy: null, timestamp: null }))).toMatchObject({ accuracyMeters: null, timestamp: null });
    expect(deviceFixFromPosition(position({ accuracy: NaN }))?.accuracyMeters).toBeNull();
    expect(deviceFixFromPosition(position({ accuracy: -5 }))?.accuracyMeters).toBeNull();
  });

  it('rejects a position with invalid coordinates', () => {
    expect(deviceFixFromPosition(position({ latitude: 0, longitude: 0 }))).toBeNull();
    expect(deviceFixFromPosition(position({ latitude: 91 }))).toBeNull();
  });

  it('describes a fresh, accurate fix with its accuracy and age and no warning', () => {
    const fix = deviceFixFromPosition(position())!;
    const d = describeLocationFix(fix, T0 + 12_000);
    expect(d).toMatchObject({ state: 'CURRENT', ageSeconds: 12, accuracyMeters: 18, isApproximate: false, warning: null });
    expect(d.detail).toBe('±18 m • 12 s ago');
  });

  it('marks a fix older than two minutes as stale and says so', () => {
    const fix = deviceFixFromPosition(position())!;
    expect(describeLocationFix(fix, T0 + SOS_FIX_STALE_AFTER_MS).state).toBe('CURRENT');
    const d = describeLocationFix(fix, T0 + SOS_FIX_STALE_AFTER_MS + 1000);
    expect(d.state).toBe('STALE');
    expect(d.detail).toBe('±18 m • 2 min ago');
    expect(d.warning).toMatch(/2 min old and may not be where you are now/);
  });

  it('marks a wide accuracy radius as approximate', () => {
    const fix = deviceFixFromPosition(position({ accuracy: SOS_FIX_INACCURATE_ABOVE_M + 1 }))!;
    const d = describeLocationFix(fix, T0 + 5000);
    expect(d.isApproximate).toBe(true);
    expect(d.warning).toMatch(/approximate \(within about 201 m\)/);
    expect(describeLocationFix(deviceFixFromPosition(position({ accuracy: SOS_FIX_INACCURATE_ABOVE_M }))!, T0).isApproximate).toBe(false);
  });

  it('states unknown accuracy and age instead of assuming them', () => {
    const fix = deviceFixFromPosition(position({ accuracy: null, timestamp: null }))!;
    const d = describeLocationFix(fix, T0);
    expect(d.state).toBe('AGE_UNKNOWN');
    expect(d.detail).toBe('accuracy unknown • age unknown');
    expect(d.warning).toMatch(/did not report when this location was measured/);
  });

  it('describes a missing fix with the existing location-required message', () => {
    const d = describeLocationFix(null, T0);
    expect(d.state).toBe('MISSING');
    expect(d.warning).toBe(SOS_LOCATION_REQUIRED);
  });

  it('never shows a negative age for a fix stamped slightly in the future', () => {
    expect(describeLocationFix(deviceFixFromPosition(position({ timestamp: T0 + 3000 }))!, T0).ageSeconds).toBe(0);
  });

  it('formats ages', () => {
    expect(formatFixAge(0)).toBe('0 s');
    expect(formatFixAge(59)).toBe('59 s');
    expect(formatFixAge(60)).toBe('1 min');
    expect(formatFixAge(3600)).toBe('1 h');
    expect(formatFixAge(3900)).toBe('1 h 5 min');
  });

  it('says only the coordinates are sent for the location, and shows the location the backend recorded', () => {
    expect(SOS_LOCATION_SENT_NOTE).toBe('For your location, only these coordinates are sent; accuracy and age are not.');
    const incident: SosIncidentResponse = {
      incidentId: 'abc',
      status: 'CREATED',
      createdAt: new Date(T0).toISOString(),
      dispatch: { state: 'NOT_CONNECTED', message: 'Emergency dispatch is not currently connected.' },
      location: { latitude: 12.97161, longitude: 77.59462 },
      helplines: [],
    };
    expect(describeRecordedLocation(incident)).toBe('Location saved with the record: 12.97161°, 77.59462°');
  });

  it('location copy never claims anyone was notified or is coming', () => {
    const fix = deviceFixFromPosition(position({ accuracy: 900 }))!;
    const sent = describeFixWhenSent(fix, T0 + 10 * 60_000)!;
    const all = [
      SOS_LOCATION_SENT_NOTE,
      SOS_FIX_UPDATE_HINT,
      describeLocationFix(fix, T0 + 10 * 60_000).warning,
      describeLocationFix(null, T0).detail,
      sent.detail,
      sent.warning,
    ].join(' ');
    expect(all).not.toMatch(/notified (the|emergency)|dispatched|on (the|its) way|help is coming|\bETA\b/i);
  });

  it('the shared stale warning has no update instruction; the hint exists only for the SOS page control', () => {
    const fix = deviceFixFromPosition(position())!;
    const warning = describeLocationFix(fix, T0 + 5 * 60_000).warning as string;
    expect(warning).toBe('This location is 5 min old and may not be where you are now.');
    expect(warning).not.toMatch(/update/i);
    expect(SOS_FIX_UPDATE_HINT).toMatch(/^Update it if you can/);
    expect(SOS_FIX_UPDATE_HINT).toMatch(/"Update location"/);
  });
});

// Phase 1 review fix: the quick SOS control keeps the fix's quality from the moment it sent, so a stale or
// approximate recorded position stays visible after recording. Fixed clock; no SOS request.
describe('describeFixWhenSent (deterministic clock)', () => {
  const T0 = Date.UTC(2026, 9, 30, 6, 0, 0);
  const fix = (accuracyMeters: number | null, timestamp: number | null) => ({ latitude: 12.9716, longitude: 77.5946, accuracyMeters, timestamp });

  it('describes a fresh, accurate fix in the past tense with no warning', () => {
    expect(describeFixWhenSent(fix(18, T0), T0 + 12_000)).toEqual({ detail: 'When sent: ±18 m, measured 12 s before sending', warning: null });
  });

  it('keeps a stale fix visible as stale', () => {
    const d = describeFixWhenSent(fix(18, T0), T0 + SOS_FIX_STALE_AFTER_MS + 60_000)!;
    expect(d.detail).toBe('When sent: ±18 m, measured 3 min before sending');
    expect(d.warning).toBe('It was 3 min old when sent and may not show where you were.');
  });

  it('keeps an approximate fix visible as approximate', () => {
    expect(describeFixWhenSent(fix(SOS_FIX_INACCURATE_ABOVE_M + 300, T0), T0)!.warning).toBe('It was approximate (within about 500 m).');
  });

  it('states unknown accuracy and measurement time instead of assuming them', () => {
    const d = describeFixWhenSent(fix(null, null), T0)!;
    expect(d.detail).toBe('When sent: accuracy unknown, measurement time unknown');
    expect(d.warning).toBe('The device did not report when this location was measured.');
  });

  it('is null when no valid fix was sent', () => {
    expect(describeFixWhenSent(null, T0)).toBeNull();
    expect(describeFixWhenSent({ latitude: 0, longitude: 0, accuracyMeters: 5, timestamp: T0 }, T0)).toBeNull();
  });

  it('describes the fix at the send time, not at a later clock', () => {
    const sentAt = T0 + 30_000;
    expect(describeFixWhenSent(fix(18, T0), sentAt)!.detail).toContain('measured 30 s before sending');
  });
});
