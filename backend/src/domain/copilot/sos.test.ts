import { describe, it, expect } from 'vitest';
import { sosService } from '../../services/sos.service.js';

describe('SosService & Emergency Dispatch Engine (Phase 5B)', () => {
  it('should create an SOS incident, resolve nearest landmark and safe haven, and broadcast', async () => {
    const request = {
      latitude: 18.7845,
      longitude: 73.3752, // Khandala Ghat
      currentSocPercent: 14,
      vehicleMode: 'EV' as const,
      notes: 'Car stopped on expressway shoulder near Khandala Ghat',
    };

    const incident = await sosService.createSosIncident(request);

    expect(incident.incidentId).toBeDefined();
    expect(incident.status).toBe('BROADCAST');
    expect(incident.broadcastTimestamp).toBeDefined();
    expect(incident.location.latitude).toBe(request.latitude);
    expect(incident.location.longitude).toBe(request.longitude);
    expect(incident.location.nearestLandmark).toContain('Khandala');

    // Safe Haven verification
    expect(incident.nearestSafeHaven).toBeDefined();
    if (incident.nearestSafeHaven) {
      expect(incident.nearestSafeHaven.name).toBeDefined();
      expect(incident.nearestSafeHaven.distanceKm).toBeGreaterThan(0);
      expect(incident.nearestSafeHaven.phone).toBeDefined();
    }

    // National Helplines verification
    expect(incident.helplines.length).toBe(4);
    const numbers = incident.helplines.map((h) => h.number);
    expect(numbers).toContain('112'); // Police & Emergency
    expect(numbers).toContain('1033'); // NHAI Highway Patrol
    expect(numbers).toContain('108'); // Ambulance
    expect(numbers).toContain('1091'); // Women Safety
  });

  it('should retrieve 24/7 verified emergency helplines directory', () => {
    const helplines = sosService.getHelplines();
    expect(helplines.length).toBeGreaterThanOrEqual(4);

    const nhai = helplines.find((h) => h.number === '1033');
    expect(nhai).toBeDefined();
    expect(nhai?.iconType).toBe('HIGHWAY');
  });

  it('should retrieve existing SOS incident by id', async () => {
    const created = await sosService.createSosIncident({
      latitude: 19.0657,
      longitude: 72.8688,
      vehicleMode: 'PETROL',
    });

    const retrieved = sosService.getIncident(created.incidentId);
    expect(retrieved).toBeDefined();
    expect(retrieved?.incidentId).toBe(created.incidentId);
  });
});
