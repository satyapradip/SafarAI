import { describe, it, expect } from 'vitest';
import type { SosIncidentResponse } from '@safarai/types';
import {
  NATIONAL_HELPLINES_FALLBACK,
  SOS_CONTACTS_NOT_CONFIGURED,
  SOS_DISPATCH_NOT_CONNECTED,
  SOS_LOCATION_REQUIRED,
  SOS_RECORD_FAILED,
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
    expect(d.title).toBe('SOS alert recorded (abc)');
    expect(d.body).toBe('Emergency dispatch is not currently connected.');
  });

  it('keeps the national numbers identical to the backend list and invents no hotline', () => {
    expect(NATIONAL_HELPLINES_FALLBACK.map((h) => h.number)).toEqual(['112', '1033', '108', '1091']);
    for (const h of NATIONAL_HELPLINES_FALLBACK) {
      expect(h.number).not.toMatch(/^1800/);
      expect(`${h.name} ${h.description}`).not.toMatch(/24\/7|verified|fast|dispatch|guarantee|towing|crane/i);
    }
  });
});
