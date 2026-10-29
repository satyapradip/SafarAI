import { describe, it, expect } from 'vitest';
import { buildCopilotQueryPayload, hasTripContext } from './copilot-context';

describe('copilot request payload (R0: no hardcoded trip, vehicle or telemetry context)', () => {
  it('sends no trip, position, battery level or speed when none is known', () => {
    expect(buildCopilotQueryPayload('hello', 'en', {})).toEqual({ query: 'hello', language: 'en', vehicleMode: 'EV' });
  });

  it('omits null values instead of substituting defaults', () => {
    const payload = buildCopilotQueryPayload('hi', 'en', {
      currentLocation: null,
      currentSocPercent: null,
      originName: null,
      destinationName: null,
      routePlanDetails: '   ',
      speedKmh: null,
      tripId: null,
    });
    for (const key of ['currentLocation', 'currentSocPercent', 'originName', 'destinationName', 'routePlanDetails', 'speedKmh', 'tripId']) {
      expect(payload).not.toHaveProperty(key);
    }
  });

  it('treats a trip with only one known end as no trip context', () => {
    expect(hasTripContext({ originName: 'Kolkata', destinationName: '' })).toBe(false);
    const payload = buildCopilotQueryPayload('q', 'en', { originName: 'Kolkata' });
    expect(payload).not.toHaveProperty('originName');
    expect(payload).not.toHaveProperty('destinationName');
  });

  it('passes through only the context actually supplied', () => {
    const payload = buildCopilotQueryPayload('q', 'hi', {
      currentLocation: { latitude: 22.58, longitude: 88.34 },
      originName: 'Kolkata',
      destinationName: 'Digha',
      speedKmh: 0,
    });
    expect(payload).toEqual({
      query: 'q',
      language: 'hi',
      vehicleMode: 'EV',
      currentLocation: { latitude: 22.58, longitude: 88.34 },
      originName: 'Kolkata',
      destinationName: 'Digha',
      speedKmh: 0,
    });
  });
});
