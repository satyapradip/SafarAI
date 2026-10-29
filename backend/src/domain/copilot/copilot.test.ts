import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { config } from '../../config/index.js';
import {
  copilotService,
  buildCopilotSystemPrompt,
  sanitizeModelActionType,
  CorridorContext,
} from '../../services/copilot.service.js';

describe('CoPilotService & AI Assistant Engine (Phase 5B)', () => {
  // R1-G4 (D1): these answers come from demo seed records, used only in explicit demo mode.
  const configuredDemoMode = config.DEMO_MODE;
  beforeEach(() => {
    config.DEMO_MODE = true;
  });
  afterEach(() => {
    config.DEMO_MODE = configuredDemoMode;
  });

  const mumbaiPuneLocation = { latitude: 18.7845, longitude: 73.3752 }; // Khandala Ghat

  it('should return contextual restroom recommendations in English and Hindi', async () => {
    // English query
    const resEn = await copilotService.processQuery({
      query: 'Where is the nearest clean restroom?',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 65,
    });

    expect(resEn.answer).toBeDefined();
    expect(resEn.audioText).toBeDefined();
    expect(resEn.answer.toLowerCase()).toMatch(/restroom|toilet|plaza|dhaba/);

    // Hindi query
    const resHi = await copilotService.processQuery({
      query: 'पास में स्वच्छ शौचालय कहाँ है?',
      language: 'hi',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 65,
    });

    expect(resHi.answer).toBeDefined();
    expect(resHi.answer).toMatch(/शौचालय|टोल प्लाज़ा/);
  });

  // R0: this test previously asserted a range computed from a hardcoded 40.5 kWh pack / 0.145 kWh/km and
  // a REROUTE_CHARGER decided by the assistant at 12% SOC. Range and reachability are deterministic
  // planner outputs (CLAUDE.md non-negotiable 2), so the assistant must decline to calculate them.
  it('should not calculate EV range or reachability, and never trigger a charger reroute', async () => {
    const resSafe = await copilotService.processQuery({
      query: 'Can I reach Pune without charging?',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 65,
    });

    expect(resSafe.answer).toContain('65%');
    expect(resSafe.answer).toMatch(/does not calculate range/i);
    expect(resSafe.answer).not.toMatch(/\d+\s*km/);
    expect(resSafe.actionType).toBe('NONE');

    const resLow = await copilotService.processQuery({
      query: 'Can I reach destination with my battery?',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 12,
    });

    expect(resLow.actionType).toBe('NONE');
    expect(resLow.answer).toContain('12%');
    expect(resLow.answer).not.toMatch(/comfortably reach|low range|\d+\s*km/i);
  });

  it('should return verified food stops on corridor for food/dhaba queries', async () => {
    const resFood = await copilotService.processQuery({
      query: 'Show pure veg dhabas within 20 km',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 50,
    });

    expect(resFood.actionType).toBe('SHOW_PLACES');
    expect(resFood.answer).toMatch(/Nearby food stops|dhaba/i);
  });

  it('should return active highway scam advisories for safety queries', async () => {
    const resScam = await copilotService.processQuery({
      query: 'What are the scam warnings in this ghat?',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 50,
    });

    expect(resScam.answer).toBeDefined();
    expect(resScam.actionType === 'SAFETY_ALERT' || resScam.actionType === 'NONE').toBe(true);
  });

  it('should provide corridor context summary for HUD display', async () => {
    const context = await copilotService.getCorridorContext(mumbaiPuneLocation, 'EV', 55);

    expect(context.latitude).toBe(mumbaiPuneLocation.latitude);
    expect(context.longitude).toBe(mumbaiPuneLocation.longitude);
    expect(context.vehicleMode).toBe('EV');
    expect(context.currentSocPercent).toBe(55);
    expect(Array.isArray(context.nearbyPlaces)).toBe(true);
    expect(Array.isArray(context.scamAlerts)).toBe(true);
    expect(Array.isArray(context.safeHavens)).toBe(true);
  });

  it('should handle custom user corridors (e.g. Kolkata to Goa) without hardcoding', async () => {
    const kolkataLocation = { latitude: 22.5892, longitude: 88.3433 };
    const res = await copilotService.processQuery({
      query: 'Can I reach my destination without charging?',
      language: 'en',
      currentLocation: kolkataLocation,
      originName: 'Kolkata Howrah',
      destinationName: 'Goa Panaji',
      routePlanDetails: 'Kolkata Howrah ➔ Goa Panaji Highway Corridor',
      vehicleMode: 'EV',
      currentSocPercent: 80,
    });

    expect(res.answer).toBeDefined();
    expect(res.answer).not.toContain('Pune');
  });
});

// R0 containment: the assistant never assumes a trip, route, vehicle, battery capacity, consumption,
// speed, SOC or position, and never calculates range, reachability, charging stops or energy.
describe('CoPilotService: no assumed trip, vehicle or telemetry context (R0)', () => {
  const ASSUMED_ROUTE_MARKERS = [
    'Mumbai',
    'Pune',
    'Hinjewadi',
    'BKC',
    'Expressway',
    'NH 48',
    'Vashi',
    'Lonavala',
    'Khalapur',
    'Bhor Ghat',
    'Khandala',
    'Talegaon',
    'Tata Power',
  ];
  const ASSUMED_VEHICLE_MARKERS = ['40.5', '0.145', '0.92', '88 km/h', 'km driving range'];

  const noContext: CorridorContext = {
    vehicleMode: 'EV',
    nearbyPlaces: [],
    scamAlerts: [],
    safeHavens: [],
  };

  it('builds a prompt with no assumed route, landmark, charger, vehicle facts, speed or SOC', () => {
    const prompt = buildCopilotSystemPrompt(noContext, 'en');

    for (const marker of [...ASSUMED_ROUTE_MARKERS, ...ASSUMED_VEHICLE_MARKERS]) {
      expect(prompt).not.toContain(marker);
    }
    expect(prompt).toContain('- Trip: unavailable (no active trip context)');
    expect(prompt).toContain('- Device position: unavailable');
    expect(prompt).toContain('- Battery level: unavailable');
    expect(prompt).toContain('- Speed: unavailable');
    expect(prompt).toContain('- Vehicle battery capacity, consumption and capability: unavailable');
    expect(prompt).toMatch(/Never calculate or state a remaining range/);
    expect(prompt).not.toContain('REROUTE_CHARGER');
  });

  it('puts only the supplied context into the prompt and computes nothing from it', () => {
    const prompt = buildCopilotSystemPrompt(
      {
        ...noContext,
        latitude: 22.5892,
        longitude: 88.3433,
        originName: 'Kolkata',
        destinationName: 'Digha',
        currentSocPercent: 61,
        speedKmh: 54,
      },
      'en'
    );

    expect(prompt).toContain('- Trip: Kolkata ➔ Digha');
    expect(prompt).toContain('- Device position: 22.5892°N, 88.3433°E');
    expect(prompt).toContain('- Battery level reported by the traveler: 61%');
    expect(prompt).toContain('- Speed reported by the device: 54 km/h');
    for (const marker of ASSUMED_VEHICLE_MARKERS) {
      expect(prompt).not.toContain(marker);
    }
  });

  it('gathers no default origin, destination, corridor, speed or SOC', async () => {
    const context = await copilotService.getCorridorContext({ latitude: 22.5892, longitude: 88.3433 }, 'EV');

    expect(context.originName).toBeUndefined();
    expect(context.destinationName).toBeUndefined();
    expect(context.speedKmh).toBeUndefined();
    expect(context.currentSocPercent).toBeUndefined();
    expect(context).not.toHaveProperty('corridorName');
  });

  it('answers without a position, trip or SOC and states that they are unavailable', async () => {
    const greeting = await copilotService.processQuery({ query: 'hello', language: 'en', vehicleMode: 'EV' });
    expect(greeting.answer).toMatch(/No active trip context is available/);

    const generic = await copilotService.processQuery({ query: 'what next?', language: 'en', vehicleMode: 'EV' });
    expect(generic.answer).toMatch(/No active trip context is available/);
    expect(generic.answer).toMatch(/Your position is unavailable/);

    const range = await copilotService.processQuery({ query: 'How much range is left?', language: 'en', vehicleMode: 'EV' });
    expect(range.answer).toMatch(/battery level is unavailable/i);
    expect(range.actionType).toBe('NONE');

    for (const res of [greeting, generic, range]) {
      for (const marker of [...ASSUMED_ROUTE_MARKERS, ...ASSUMED_VEHICLE_MARKERS]) {
        expect(res.answer).not.toContain(marker);
        expect(res.audioText).not.toContain(marker);
      }
    }
  });

  it('gives no route-specific traffic advice because live traffic is not connected', async () => {
    for (const language of ['en', 'hi'] as const) {
      const res = await copilotService.processQuery({
        query: 'How do I avoid traffic ahead? ट्रैफिक',
        language,
        vehicleMode: 'EV',
        currentLocation: { latitude: 18.7845, longitude: 73.3752 },
      });
      for (const marker of [...ASSUMED_ROUTE_MARKERS, 'मुंबई', 'पुणे', 'खालापुर', 'भोर घाट']) {
        expect(res.answer).not.toContain(marker);
      }
    }
    const en = await copilotService.processQuery({ query: 'avoid traffic', language: 'en', vehicleMode: 'EV' });
    expect(en.answer).toMatch(/Live traffic data is not connected/);
  });

  it('never lets the model choose a charger reroute', () => {
    expect(sanitizeModelActionType('REROUTE_CHARGER')).toBe('NONE');
    expect(sanitizeModelActionType('SOMETHING_ELSE')).toBe('NONE');
    expect(sanitizeModelActionType(undefined)).toBe('NONE');
    expect(sanitizeModelActionType('SHOW_PLACES')).toBe('SHOW_PLACES');
    expect(sanitizeModelActionType('SAFETY_ALERT')).toBe('SAFETY_ALERT');
  });
});
