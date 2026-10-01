import { describe, it, expect } from 'vitest';
import { copilotService } from '../../services/copilot.service.js';

describe('CoPilotService & AI Assistant Engine (Phase 5B)', () => {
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

  it('should calculate EV range feasibility and trigger reroute if battery is low', async () => {
    // High SOC (65%) -> Can reach, no emergency reroute
    const resSafe = await copilotService.processQuery({
      query: 'Can I reach Pune without charging?',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 65,
    });

    expect(resSafe.answer).toContain('65%');
    expect(resSafe.actionType).toBe('NONE');

    // Low SOC (12%) -> REROUTE_CHARGER action triggered
    const resLow = await copilotService.processQuery({
      query: 'Can I reach destination with my battery?',
      language: 'en',
      currentLocation: mumbaiPuneLocation,
      vehicleMode: 'EV',
      currentSocPercent: 12,
    });

    expect(resLow.actionType).toBe('REROUTE_CHARGER');
    expect(resLow.answer).toMatch(/12%|charge|low|battery/i);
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
