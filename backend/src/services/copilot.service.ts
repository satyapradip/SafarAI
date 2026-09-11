import {
  AssistantQueryRequest,
  AssistantQueryResponse,
  AssistantActionType,
} from '@safarai/types';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { placesService } from './places.service.js';
import { safetyService } from './safety.service.js';

/**
 * Multilingual in-cabin AI travel assistant powered by Gemini 2.5 Flash Lite
 * with deterministic heuristic fallback for offline / unconfigured deployments.
 *
 * Supports English and Hindi road queries contextualised with
 * live vehicle telemetry, nearby places, and corridor safety data.
 */
export class CopilotService {
  /**
   * Processes a road query and returns a contextual answer.
   * Uses Gemini API when GEMINI_API_KEY is available, otherwise falls back
   * to a deterministic heuristic engine referencing corridor data.
   */
  public async processQuery(request: AssistantQueryRequest): Promise<AssistantQueryResponse> {
    const { query, language, currentLocation, currentSocPercent, vehicleMode } = request;

    // Gather corridor context for enrichment
    const context = await this.gatherCorridorContext(currentLocation, vehicleMode, currentSocPercent);

    // Try Gemini synthesis if API key is configured
    if (config.GEMINI_API_KEY) {
      try {
        const geminiResult = await this.synthesizeWithGemini(query, language, context);
        if (geminiResult) return geminiResult;
      } catch (err) {
        logger.warn({ err }, 'Gemini CoPilot query failed; falling back to heuristic engine');
      }
    }

    // Deterministic heuristic fallback
    return this.synthesizeHeuristic(query, language, context);
  }

  /**
   * Returns a summary of current corridor conditions for HUD context panel.
   */
  public async getCorridorContext(
    location: { latitude: number; longitude: number },
    vehicleMode: 'EV' | 'PETROL',
    currentSocPercent?: number
  ): Promise<CorridorContext> {
    return this.gatherCorridorContext(location, vehicleMode, currentSocPercent);
  }

  // ================================================================
  // PRIVATE: Corridor Context Gathering
  // ================================================================

  private async gatherCorridorContext(
    location: { latitude: number; longitude: number },
    vehicleMode: string,
    currentSocPercent?: number
  ): Promise<CorridorContext> {
    const { latitude, longitude } = location;

    // Nearby places (dhabas, restrooms, stays)
    let nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }> = [];
    try {
      const places = placesService.findCorridorPlaces({
        originLat: latitude - 0.15,
        originLng: longitude - 0.15,
        destLat: latitude + 0.15,
        destLng: longitude + 0.15,
        dietary: 'ALL',
        minRating: 3.5,
        maxDetourKm: 15,
      });
      nearbyPlaces = places
        .map((p) => ({
          name: p.name,
          type: p.category,
          distanceKm: p.detourDistanceKm,
          rating: p.rating,
        }))
        .slice(0, 6);
    } catch {
      // Silently continue with empty places
    }

    // Safety context
    let scamAlerts: string[] = [];
    let safeHavens: Array<{ name: string; phone?: string }> = [];
    try {
      const safety = safetyService.getCorridorSafetyReport({
        originLat: latitude - 0.1,
        originLng: longitude - 0.1,
        destLat: latitude + 0.1,
        destLng: longitude + 0.1,
        maxDetourKm: 20,
      });
      scamAlerts = safety.scamAlerts.map((a) => `${a.title}: ${a.howToAvoid}`);
      safeHavens = safety.safeHavens.map((h) => ({ name: h.name, phone: h.phone }));
    } catch {
      // Silently continue
    }

    return {
      latitude,
      longitude,
      vehicleMode,
      currentSocPercent,
      nearbyPlaces,
      scamAlerts,
      safeHavens,
    };
  }

  // ================================================================
  // PRIVATE: Gemini Synthesis
  // ================================================================

  private async synthesizeWithGemini(
    query: string,
    language: string,
    context: CorridorContext
  ): Promise<AssistantQueryResponse | null> {
    const languageInstruction = language === 'hi'
      ? 'Respond in Hindi (Devanagari script). Keep answers concise and road-safe (2-3 sentences max).'
      : 'Respond in English. Keep answers concise and road-safe (2-3 sentences max).';

    const systemPrompt = `You are SafarAI CoPilot, an intelligent in-car travel assistant for Indian highways.
${languageInstruction}

Current vehicle context:
- Location: ${context.latitude.toFixed(4)}°N, ${context.longitude.toFixed(4)}°E
- Mode: ${context.vehicleMode}
${context.currentSocPercent !== undefined ? `- Battery SOC: ${context.currentSocPercent}%` : ''}

Nearby places: ${JSON.stringify(context.nearbyPlaces.slice(0, 4))}
Safety alerts: ${context.scamAlerts.slice(0, 2).join('; ') || 'None active'}

Answer the traveler's question accurately with actionable road advice. If asked about EV range feasibility, calculate approximate distance using 0.145 kWh/km consumption.

Respond with valid JSON only:
{
  "answer": "your concise answer",
  "audioText": "simplified audio-friendly version",
  "actionType": "NONE|REROUTE_CHARGER|SHOW_PLACES|SAFETY_ALERT"
}`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${config.GEMINI_MODEL}:generateContent?key=${config.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              { role: 'user', parts: [{ text: `${systemPrompt}\n\nTraveler question: ${query}` }] },
            ],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 300,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (!response.ok) {
        logger.warn({ status: response.status }, 'Gemini CoPilot API returned non-200');
        return null;
      }

      const data = (await response.json()) as any;
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;

      const parsed = JSON.parse(text);
      return {
        answer: parsed.answer || 'Sorry, I could not process your query.',
        audioText: parsed.audioText || parsed.answer || '',
        actionType: (parsed.actionType as AssistantActionType) || 'NONE',
        suggestedAction: parsed.suggestedAction,
      };
    } catch (err) {
      logger.warn({ err }, 'Gemini CoPilot query parse failed');
      return null;
    }
  }

  // ================================================================
  // PRIVATE: Deterministic Heuristic Fallback Engine
  // ================================================================

  public synthesizeHeuristic(
    query: string,
    language: string,
    context: CorridorContext
  ): AssistantQueryResponse {
    const q = query.toLowerCase();
    const isHindi = language === 'hi';

    // --- Restroom / Washroom Queries ---
    if (q.includes('restroom') || q.includes('toilet') || q.includes('washroom') || q.includes('शौचालय')) {
      const restStops = context.nearbyPlaces.filter((p) =>
        p.type === 'DHABA' || p.type === 'REST_STOP' || p.type === 'RESTAURANT'
      );
      if (restStops.length > 0) {
        const stop = restStops[0];
        return {
          answer: isHindi
            ? `सबसे नज़दीक स्वच्छ शौचालय "${stop.name}" पर है, लगभग ${stop.distanceKm} किमी दूर।`
            : `The nearest clean restroom is at "${stop.name}", approximately ${stop.distanceKm} km away.`,
          audioText: isHindi
            ? `नज़दीक शौचालय ${stop.name} पर, ${stop.distanceKm} किलोमीटर दूर।`
            : `Nearest restroom at ${stop.name}, ${stop.distanceKm} kilometers away.`,
          actionType: 'SHOW_PLACES',
        };
      }
      return {
        answer: isHindi
          ? 'इस क्षेत्र में कोई सत्यापित शौचालय रिकॉर्ड नहीं है। अगले टोल प्लाज़ा पर रुकें।'
          : 'No verified restrooms found in this area. Stop at the next toll plaza.',
        audioText: isHindi
          ? 'अगले टोल प्लाज़ा पर रुकें।'
          : 'Stop at the next toll plaza.',
        actionType: 'NONE',
      };
    }

    // --- Food / Dhaba Queries ---
    if (q.includes('food') || q.includes('dhaba') || q.includes('veg') || q.includes('restaurant') ||
        q.includes('ढाबा') || q.includes('शाकाहारी') || q.includes('खाना')) {
      const dhabas = context.nearbyPlaces.filter((p) =>
        p.type === 'DHABA' || p.type === 'RESTAURANT' || p.type === 'REST_STOP'
      );
      if (dhabas.length > 0) {
        const topDhabas = dhabas.slice(0, 3);
        const listStr = topDhabas.map((d) => `${d.name} (${d.distanceKm} km)`).join(', ');
        return {
          answer: isHindi
            ? `आपके पास ये ढाबे/रेस्टोरेंट हैं: ${listStr}।`
            : `Nearby food stops: ${listStr}.`,
          audioText: isHindi
            ? `पास में ${topDhabas[0].name}, ${topDhabas[0].distanceKm} किलोमीटर दूर।`
            : `Nearest food stop: ${topDhabas[0].name}, ${topDhabas[0].distanceKm} km away.`,
          actionType: 'SHOW_PLACES',
        };
      }
      return {
        answer: isHindi
          ? 'इस क्षेत्र में कोई सत्यापित ढाबा नहीं मिला।'
          : 'No verified dhabas found in this corridor.',
        audioText: isHindi ? 'कोई ढाबा नहीं मिला।' : 'No dhabas found.',
        actionType: 'NONE',
      };
    }

    // --- EV Range / Charging Queries ---
    if (q.includes('charge') || q.includes('range') || q.includes('reach') || q.includes('battery') ||
        q.includes('चार्ज') || q.includes('पहुँच') || q.includes('बैटरी')) {
      if (context.currentSocPercent !== undefined && context.vehicleMode === 'EV') {
        const estimatedRangeKm = Math.round((context.currentSocPercent / 100) * 40.5 * 0.92 / 0.145);
        const canReach = estimatedRangeKm > 50;
        return {
          answer: isHindi
            ? `वर्तमान बैटरी ${context.currentSocPercent}% पर, अनुमानित शेष रेंज लगभग ${estimatedRangeKm} किमी है। ${canReach ? 'आप अगले चार्जर तक आराम से पहुँच सकते हैं।' : '⚠️ रेंज कम है! निकटतम चार्जर पर रुकें।'}`
            : `At ${context.currentSocPercent}% SOC, estimated remaining range is ~${estimatedRangeKm} km. ${canReach ? 'You can comfortably reach the next charger.' : '⚠️ Low range! Stop at the nearest charger.'}`,
          audioText: isHindi
            ? `बैटरी ${context.currentSocPercent} प्रतिशत, ${estimatedRangeKm} किलोमीटर रेंज।`
            : `Battery at ${context.currentSocPercent} percent, ${estimatedRangeKm} kilometers range.`,
          actionType: canReach ? 'NONE' : 'REROUTE_CHARGER',
        };
      }
      return {
        answer: isHindi
          ? 'बैटरी जानकारी उपलब्ध नहीं है। कृपया अपने वाहन का SOC जाँचें।'
          : 'Battery information unavailable. Please check your vehicle SOC.',
        audioText: isHindi ? 'बैटरी जानकारी नहीं है।' : 'Battery info unavailable.',
        actionType: 'NONE',
      };
    }

    // --- Scam / Safety Queries ---
    if (q.includes('scam') || q.includes('safety') || q.includes('fraud') || q.includes('warning') ||
        q.includes('सावधानी') || q.includes('धोखा') || q.includes('सुरक्षा')) {
      if (context.scamAlerts.length > 0) {
        const alertsStr = context.scamAlerts.slice(0, 2).join(' | ');
        return {
          answer: isHindi
            ? `⚠️ इस क्षेत्र में सावधानियाँ: ${alertsStr}`
            : `⚠️ Active advisories in this area: ${alertsStr}`,
          audioText: isHindi
            ? `सावधानी: ${context.scamAlerts[0]}`
            : `Warning: ${context.scamAlerts[0]}`,
          actionType: 'SAFETY_ALERT',
        };
      }
      return {
        answer: isHindi
          ? 'इस क्षेत्र में कोई सक्रिय सावधानी नहीं है।'
          : 'No active safety advisories in this area.',
        audioText: isHindi ? 'कोई सावधानी नहीं।' : 'No active warnings.',
        actionType: 'NONE',
      };
    }

    // --- Generic fallback ---
    return {
      answer: isHindi
        ? 'मैं SafarAI CoPilot हूँ। आप मुझसे पास के ढाबे, शौचालय, चार्जर, या सड़क सुरक्षा के बारे में पूछ सकते हैं।'
        : 'I\'m SafarAI CoPilot. You can ask me about nearby dhabas, restrooms, chargers, or road safety advisories.',
      audioText: isHindi
        ? 'मैं SafarAI CoPilot हूँ, मुझसे कुछ भी पूछें।'
        : 'I\'m SafarAI CoPilot, ask me anything.',
      actionType: 'NONE',
    };
  }
}

export interface CorridorContext {
  latitude: number;
  longitude: number;
  vehicleMode: string;
  currentSocPercent?: number;
  nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }>;
  scamAlerts: string[];
  safeHavens: Array<{ name: string; phone?: string }>;
}

export const copilotService = new CopilotService();
