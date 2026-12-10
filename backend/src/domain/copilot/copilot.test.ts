import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssistantQueryRequestSchema } from '@safarai/types';
import { config } from '../../config/index.js';
import { copilotService } from '../../services/copilot.service.js';
import * as access from '../../services/trip-access.service.js';
import { stationService } from '../../services/station.service.js';
import { prisma } from '../../db/prisma.js';

const ask = (query: string, body = {}, user?: string) =>
  copilotService.processQuery(AssistantQueryRequestSchema.parse({ query, ...body }), user);
const configured = {
  COPILOT_PROVIDER: config.COPILOT_PROVIDER,
  MISTRAL_API_KEY: config.MISTRAL_API_KEY,
  DEMO_MODE: config.DEMO_MODE,
};
const mumbaiPuneLocation = { latitude: 19, longitude: 73 };
afterEach(() => {
  Object.assign(config, configured);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('travel assistant evidence and privacy', () => {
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

  it('redirects unrelated questions without reading a trip or calling a provider', async () => {
    const lookup = vi.spyOn(access, 'findAccessibleIntent');
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(
      (await ask('Write a cake recipe', { tripId: 'intent_private' }, 'user')).answer
    ).toContain('road trips');
    expect(lookup).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('guest context cannot assert an EV, route, station price or private trip', async () => {
    const lookup = vi.spyOn(access, 'findAccessibleIntent');
    expect(AssistantQueryRequestSchema.parse({ query: 'hello' }).vehicleMode).toBeUndefined();
    const result = await ask('How long is my route?', {
      tripId: 'intent_private',
      originName: 'Fake',
      destinationName: 'Private',
    });
    expect(result.answer).toContain('Sign in');
    expect(result.answer).not.toMatch(/Fake|Private|\d+ km/);
    expect(lookup).not.toHaveBeenCalled();
  });
  it('asks a signed-in traveler to select a trip without guessing from history', async () => {
    expect((await ask('my route', {}, 'user')).answer).toContain('Open the trip');
  });
  it.each([null, { ownerUserId: null }, { ownerUserId: 'foreign' }])(
    'does not disclose an inaccessible or guest intent',
    async (stored) => {
      vi.spyOn(access, 'findAccessibleIntent').mockResolvedValue(stored as never);
      await expect(ask('my trip', { tripId: 'intent_test' }, 'owner')).rejects.toThrow(
        /not found/i
      );
    }
  );
  it('reads a saved vehicle under the same owner and labels missing routed data', async () => {
    const response = {
      createdAt: '2026-01-02T00:00:00Z',
      intent: {
        origin: { name: 'A' },
        destination: { name: 'B' },
        evParams: { savedVehicleId: 'ev' },
      },
    };
    vi.spyOn(access, 'findAccessibleIntent').mockResolvedValue({
      ownerUserId: 'owner',
      response,
    } as never);
    vi.spyOn(access, 'findCachedItinerary').mockResolvedValue(null);
    const vehicle = vi
      .spyOn(prisma.vehicle, 'findFirst')
      .mockResolvedValue({ make: 'Test', model: 'EV' } as never);
    const reply = await ask('my route', { tripId: 'intent_test' }, 'owner');
    expect(vehicle).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'ev', userId: 'owner' } })
    );
    expect(reply.tripLabel).toBe('A → B');
    expect(reply.answer).toMatch(/unknown.*Generate/s);
    expect(reply.answer).toContain('Test EV');
  });
  it('requires evidence beyond battery percentage and suppresses demo records in both languages', async () => {
    config.DEMO_MODE = true;
    expect((await ask('Can I reach this charger at 18%?')).answer).toMatch(
      /cannot confirm.*routed leg/i
    );
    expect(
      (await ask('पास में शौचालय?', { language: 'hi', currentLocation: mumbaiPuneLocation })).answer
    ).toContain('सत्यापित रिपोर्ट उपलब्ध नहीं');
  });
  it.each(['STALE', 'EXPIRED', 'UNKNOWN'])(
    'never treats %s bay data as available',
    async (freshness) => {
      vi.spyOn(stationService, 'getStationById').mockResolvedValue({
        provenance: { sourceName: 'Operator' },
        availability: {
          state: 'AVAILABLE',
          freshness,
          availableCount: 3,
          provenance: { observedAt: new Date().toISOString() },
        },
      } as never);
      const reply = await ask('Is a bay free now?', {
        stationId: '11111111-1111-4111-8111-111111111111',
      });
      expect(reply.answer).toMatch(/availability is unknown/);
      expect(reply.answer).not.toContain('3 bays');
    }
  );
  it('attributes a fresh observation and keeps the local hold distinct', async () => {
    const observedAt = new Date().toISOString();
    vi.spyOn(stationService, 'getStationById').mockResolvedValue({
      provenance: { sourceName: 'Operator' },
      availability: {
        state: 'AVAILABLE',
        freshness: 'FRESH',
        availableCount: 1,
        provenance: { observedAt, sourceName: 'Operator' },
      },
    } as never);
    const reply = await ask('Is a bay free now?', {
      stationId: '11111111-1111-4111-8111-111111111111',
    });
    expect(reply.answer).toContain(observedAt);
    expect(reply.answer).toContain('Operator');
    expect(reply.answer).toContain('does not confirm');
  });
  it('renders the listed connector tariff when the provider supplies a plausible different price', async () => {
    config.COPILOT_PROVIDER = 'mistral';
    config.MISTRAL_API_KEY = 'fixture-only';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ choices: [{ message: { content: '{"choice":0,"price":"₹199/kWh"}' } }] })
      )
    );
    vi.spyOn(stationService, 'getStationById').mockResolvedValue({
      provenance: { sourceName: 'Operator', fetchedAt: '2026-12-01T00:00:00Z' },
      connectors: [{ connectorType: 'CCS2', tariffPerKwh: 18 }],
    } as never);
    const result = await ask('charging cost', {
      stationId: '11111111-1111-4111-8111-111111111111',
    });
    expect(result.answer).toContain('CCS2 ₹18/kWh');
    expect(result.answer).not.toContain('199');
    expect(result.answer).toContain('cost is unknown');
  });

  it('honors an explicit local-only CoPilot even when both keys are available', async () => {
    const previous = config.GEMINI_API_KEY;
    config.COPILOT_PROVIDER = 'local';
    config.MISTRAL_API_KEY = 'fixture-primary';
    config.GEMINI_API_KEY = 'fixture-secondary';
    try {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      const reply = await ask('How much will charging cost?');
      expect(reply.answer).toContain('cost is unknown');
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      config.GEMINI_API_KEY = previous;
    }
  });

  it.each(['malformed', 'timeout', 'both unavailable', 'primary missing'])('uses Gemini as the bounded guidance fallback: %s', async (scenario) => {
    const originalGemini = config.GEMINI_API_KEY;
    config.COPILOT_PROVIDER = 'mistral';
    config.MISTRAL_API_KEY = scenario === 'primary missing' ? undefined : 'fixture-primary';
    config.GEMINI_API_KEY = 'fixture-secondary';
    try {
      const fetch = vi.fn(async (url: string, init: RequestInit) => {
        expect(String(init.body)).not.toMatch(/private@example|Private address/);
        expect(init.redirect).toBe('error');
        if (url.startsWith('https://api.mistral.ai/')) {
          if (scenario === 'timeout') throw new DOMException('Timeout', 'TimeoutError');
          return Response.json({ choices: [{ message: { content: '{}' } }] });
        }
        expect(new URL(url).hostname).toBe('generativelanguage.googleapis.com');
        expect(init.headers).not.toHaveProperty('Authorization');
        if (scenario === 'both unavailable') return new Response(null, { status: 503 });
        return Response.json({ candidates: [{ content: { parts: [{ text: '{"choice":1}' }] } }] });
      });
      vi.stubGlobal('fetch', fetch);
      const answer = await ask('Travel cost for private@example.test?', { originName: 'Private address' });
      expect(answer.answer).toContain(scenario === 'both unavailable' ? 'Use the tariff' : 'Enter your own rate');
      expect(fetch).toHaveBeenCalledTimes(scenario === 'primary missing' ? 1 : 2);
    } finally {
      config.GEMINI_API_KEY = originalGemini;
    }
  });

  it.each(['wrong fact', 'malformed', 'rate limited', 'timeout', 'valid'])(
    'restricts Mistral output and fallback: %s',
    async (outcome) => {
      config.COPILOT_PROVIDER = 'mistral';
      config.MISTRAL_API_KEY = 'fixture-only';
      const fetch = vi.fn(async () => {
        if (outcome === 'timeout') throw new DOMException('Timeout', 'TimeoutError');
        const content =
          outcome === 'valid'
            ? '{"choice":1}'
            : outcome === 'wrong fact'
              ? '{"choice":1,"price":"₹199","range":"140 km"}'
              : 'bad';
        return Response.json(
          { choices: [{ message: { content } }] },
          { status: outcome === 'rate limited' ? 429 : 200 }
        );
      });
      vi.stubGlobal('fetch', fetch);
      const reply = await ask('Travel cost for owner@example.test at 19.08123?', {
        originName: 'Private address',
        destinationName: 'Home',
      });
      expect(reply.answer).toContain('cost is unknown');
      expect(reply.answer).not.toMatch(/199|140 km/);
      const call = vi.mocked(globalThis.fetch).mock.calls[0][1];
      expect(String(call?.body)).not.toMatch(/owner@|19\.08123|Private address|Home|fixture-only/);
      expect(fetch).toHaveBeenCalledTimes(1);
      if (outcome === 'valid') expect(reply.answer).toContain('Enter your own rate');
    }
  );
});
