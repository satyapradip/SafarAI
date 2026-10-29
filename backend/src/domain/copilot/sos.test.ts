import { describe, it, expect } from 'vitest';
import { sosService } from '../../services/sos.service.js';

// The verified caller recording the incident (R1-C: incidents belong to an account).
const OWNER_ID = '00000000-0000-4000-8000-0000000000aa';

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

    // National Helplines verification
    expect(incident.helplines.length).toBe(4);
    const numbers = incident.helplines.map((h) => h.number);
    expect(numbers).toContain('112'); // Police & Emergency
    expect(numbers).toContain('1033'); // NHAI Highway Patrol
    expect(numbers).toContain('108'); // Ambulance
    expect(numbers).toContain('1091'); // Women Safety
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
    expect(helplines.length).toBeGreaterThanOrEqual(4);

    const nhai = helplines.find((h) => h.number === '1033');
    expect(nhai).toBeDefined();
    expect(nhai?.iconType).toBe('HIGHWAY');

    for (const h of helplines) {
      expect(h.number).not.toMatch(/^1800/);
      expect(`${h.name} ${h.description}`).not.toMatch(/24\/7|verified|fast|dispatch|guarantee|towing|crane|trauma/i);
    }
  });

  it('should retrieve existing SOS incident by id', async () => {
    const created = await sosService.createSosIncident(OWNER_ID, {
      latitude: 19.0657,
      longitude: 72.8688,
      vehicleMode: 'PETROL',
    });

    const retrieved = sosService.getIncident(created.incidentId, OWNER_ID);
    expect(retrieved).toBeDefined();
    expect(retrieved?.incidentId).toBe(created.incidentId);
  });
});
