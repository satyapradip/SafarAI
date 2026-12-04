import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { mockSosPersistence } from '../../db/__fixtures__/fake-sos-prisma.js';
import { EmergencyHelplineSchema } from '@safarai/types';
import { NATIONAL_EMERGENCY_HELPLINES } from '../../db/seed-safety.js';
import { sosService } from '../../services/sos.service.js';

// The verified caller recording the incident (R1-C: incidents belong to an account).
const OWNER_ID = '00000000-0000-4000-8000-0000000000aa';
beforeEach(() => { mockSosPersistence(); });
afterEach(() => vi.restoreAllMocks());

describe('SosService (R0: recorded incident, no fabricated dispatch)', () => {
  // R0: this test previously asserted a "BROADCAST" status, a landmark guessed from a coordinate bounding
  // box ("Khandala") and a safe haven with a phone number from unsourced seed data. None of these is
  // supported by a provider, so the test now asserts the recorded-incident contract instead.
  it('should record an SOS incident with dispatch NOT_CONNECTED and only the supplied coordinates', async () => {
    const request = {
      latitude: 18.7845,
      longitude: 73.3752,
      currentSocPercent: 14,
      vehicleMode: 'EV' as const,
      notes: 'Car stopped on expressway shoulder',
    };

    const incident = await sosService.createSosIncident(OWNER_ID, request);

    expect(incident.incidentId).toBeDefined();
    expect(incident.status).toBe('CREATED');
    expect(incident.createdAt).toBeDefined();
    expect(incident.location).toEqual({ latitude: request.latitude, longitude: request.longitude });

    expect(incident.dispatch.state).toBe('NOT_CONNECTED');
    expect(incident.dispatch.message).toMatch(/not currently connected/i);
    expect(incident.dispatch.message).toMatch(/no emergency service, rescue team or roadside assistance has been notified/i);

    // National helplines (DEC-071): only numbers with sourced nationwide coverage.
    expect(incident.helplines.map((h) => h.number)).toEqual(['112', '1033']);
  });

  it('should never expose a dispatch, responder, rescue vehicle, ETA, landmark or safe haven', async () => {
    // Coordinates inside the old "Khandala" / "Mumbai-Pune Expressway" bounding boxes.
    const incident = await sosService.createSosIncident(OWNER_ID, {
      latitude: 18.78,
      longitude: 73.3,
      vehicleMode: 'EV',
    });

    const keys = Object.keys(incident).sort();
    expect(keys).toEqual(['createdAt', 'dispatch', 'helplines', 'incidentId', 'location', 'status']);
    expect(Object.keys(incident.location).sort()).toEqual(['latitude', 'longitude']);

    const serialized = JSON.stringify(incident).toLowerCase();
    for (const claim of [
      'broadcast',
      'dispatched',
      'technician',
      'rescue van',
      'en_route',
      'assigned',
      'eta',
      'sla',
      'guarantee',
      'safehaven',
      'safe haven',
      'landmark',
      'khandala',
      'expressway',
    ]) {
      expect(serialized).not.toContain(claim);
    }
  });

  it('should return the national helplines without availability or capability claims', () => {
    const helplines = sosService.getHelplines();
    const numbers = helplines.map((h) => h.number);
    expect(numbers).toEqual(['112', '1033']);
    expect(new Set(numbers).size).toBe(numbers.length);
    for (const unverified of ['108', '102', '104', '1091', '181']) {
      expect(numbers).not.toContain(unverified);
    }

    // 112 is India's National Emergency Number (POLICE iconType), with no GPS-sharing or dispatch claim.
    expect(helplines[0]).toEqual({
      name: 'National Emergency Number',
      number: '112',
      description: 'Police, fire and ambulance',
      iconType: 'POLICE',
    });

    // 1033 is labelled with its stated coverage: NHAI tolled National Highways, not every road.
    expect(helplines[1]).toEqual({
      name: 'NHAI Highway Helpline',
      number: '1033',
      description: 'Assistance on NHAI tolled National Highways',
      iconType: 'HIGHWAY',
    });

    // Must match the committed safety seed list field-for-field and conform to EmergencyHelplineSchema.
    expect(helplines).toEqual(NATIONAL_EMERGENCY_HELPLINES);
    for (const h of helplines) {
      expect(EmergencyHelplineSchema.safeParse(h).success).toBe(true);
      expect(h.number).not.toMatch(/^1800/);
      expect(`${h.name} ${h.description}`).not.toMatch(
        /24\/7|verified|fast|dispatch|guarantee|towing|crane|trauma|gps|auto.?share|safarai notifies/i
      );
    }
  });

  it('should retrieve existing SOS incident by id with NOT_CONNECTED dispatch and DEC-071 helplines', async () => {
    const created = await sosService.createSosIncident(OWNER_ID, {
      latitude: 19.0657,
      longitude: 72.8688,
      vehicleMode: 'PETROL',
    });

    const retrieved = await sosService.getIncident(created.incidentId, OWNER_ID);
    expect(retrieved).toBeDefined();
    expect(retrieved?.incidentId).toBe(created.incidentId);
    expect(retrieved?.dispatch.state).toBe('NOT_CONNECTED');
    expect(retrieved?.helplines).toEqual(NATIONAL_EMERGENCY_HELPLINES);
  });
});
