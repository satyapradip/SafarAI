import {
  AssistantQueryRequest,
  AssistantQueryResponse,
  AssistantActionType,
} from '@safarai/types';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { providerFailureLogFields } from '../providers/provider-log.js';
import { placesService } from './places.service.js';
import { safetyService } from './safety.service.js';
import { corridorSeedSourcesEnabled } from '../domain/corridor-sources.js';

/**
 * Multilingual in-cabin AI travel assistant powered by Gemini, with a deterministic heuristic fallback
 * for offline / unconfigured deployments.
 *
 * R0: the assistant uses only context the request supplied (trip names, a device position, a reported
 * battery level, a device speed) plus curated nearby records. It never assumes a trip, corridor, vehicle,
 * battery capacity, consumption, speed, SOC or position, and it never calculates range, reachability,
 * charging stops or energy: those are deterministic planner outputs (CLAUDE.md non-negotiable 2).
 */
export class CopilotService {
  /**
   * Processes a road query and returns a contextual answer.
   * Uses Gemini API when GEMINI_API_KEY is available, otherwise falls back
   * to a deterministic heuristic engine referencing corridor data.
   */
  public async processQuery(request: AssistantQueryRequest): Promise<AssistantQueryResponse> {
    const {
      query,
      language,
      currentLocation,
      currentSocPercent,
      vehicleMode,
      tripId,
      originName,
      destinationName,
      routePlanDetails,
      speedKmh,
    } = request;

    // Gather full corridor & journey context for enrichment
    const context = await this.gatherCorridorContext({
      location: currentLocation,
      vehicleMode,
      currentSocPercent,
      tripId,
      originName,
      destinationName,
      routePlanDetails,
      speedKmh,
    });

    // Try Gemini synthesis if API key is configured
    const apiKey = process.env.GEMINI_API_KEY || config.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const geminiResult = await this.synthesizeWithGemini(query, language, context, apiKey);
        if (geminiResult) return geminiResult;
      } catch (err) {
        logger.warn(providerFailureLogFields('gemini', err), 'Gemini CoPilot query failed; falling back to heuristic engine');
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
    return this.gatherCorridorContext({ location, vehicleMode, currentSocPercent });
  }

  // ================================================================
  // PRIVATE: Corridor Context Gathering
  // ================================================================

  private async gatherCorridorContext(params: {
    location?: { latitude: number; longitude: number };
    vehicleMode: string;
    currentSocPercent?: number;
    tripId?: string;
    originName?: string;
    destinationName?: string;
    routePlanDetails?: string;
    speedKmh?: number;
  }): Promise<CorridorContext> {
    const {
      location,
      vehicleMode,
      currentSocPercent,
      tripId,
      originName,
      destinationName,
      routePlanDetails,
      speedKmh,
    } = params;

    // Nearby curated records need a real position. Without one, nothing is looked up or assumed.
    let nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }> = [];
    let scamAlerts: string[] = [];
    let safeHavens: Array<{ name: string; phone?: string }> = [];

    // R1-G4 (D1): seed places and advisories are demo data, used only in explicit demo mode. Otherwise there
    // is no places or safety source, so nothing is looked up and the answers state that no records exist.
    if (location && corridorSeedSourcesEnabled()) {
      const { latitude, longitude } = location;

      // Nearby places (dhabas, restrooms, stays)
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
      try {
        const safety = safetyService.getCorridorSafetyReport({
          originLat: latitude - 0.1,
          originLng: longitude - 0.1,
          destLat: latitude + 0.1,
          destLng: longitude + 0.1,
          maxDetourKm: 20,
        });
        scamAlerts = safety.scamAlerts.map((a) => `${a.title}: ${a.howToAvoid}`);
        // R1-E: seeded phone numbers have no source, so they are never surfaced; names only.
        safeHavens = safety.safeHavens.map((h) => ({ name: h.name }));
      } catch {
        // Silently continue
      }
    }

    // Only supplied values; a missing value stays undefined (unavailable), never a default.
    return {
      latitude: location?.latitude,
      longitude: location?.longitude,
      vehicleMode,
      currentSocPercent,
      tripId,
      originName,
      destinationName,
      routePlanDetails,
      speedKmh,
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
    context: CorridorContext,
    apiKey: string
  ): Promise<AssistantQueryResponse | null> {
    const systemPrompt = buildCopilotSystemPrompt(context, language);

    // Try configured model, with automatic fallback if deprecated
    const candidateModels = Array.from(new Set([
      process.env.GEMINI_MODEL || config.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-1.5-flash',
    ]));

    for (const model of candidateModels) {
      try {
        const response = await fetch(
          // The key travels in the `x-goog-api-key` header (the Gemini API's documented authentication),
          // never in the URL, which error messages and intermediaries can record.
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents: [
                { role: 'user', parts: [{ text: `${systemPrompt}\n\nTraveler question: ${query}` }] },
              ],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 350,
              },
            }),
            signal: AbortSignal.timeout(9000),
          }
        );

        if (!response.ok) {
          logger.warn({ status: response.status, model }, 'Gemini CoPilot API returned non-200, trying next model candidate');
          continue;
        }

        // The part of a Gemini generateContent response read here; every level may be missing.
        const data = (await response.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        } | null;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) continue;

        // Defensive parsing of JSON or natural text
        let answerText = '';
        let audioText = '';
        let actionType: AssistantActionType = 'NONE';

        // A model-supplied suggestedAction (coordinates, targets) is never read: the model does not own them.
        try {
          const parsed = JSON.parse(text);
          answerText = parsed.answer || '';
          audioText = parsed.audioText || parsed.answer || '';
          actionType = sanitizeModelActionType(parsed.actionType);
        } catch {
          // If Gemini wrapped JSON in markdown code blocks
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[0]);
              answerText = parsed.answer || '';
              audioText = parsed.audioText || parsed.answer || '';
              actionType = sanitizeModelActionType(parsed.actionType);
            } catch {
              answerText = text.replace(/```json/g, '').replace(/```/g, '').trim();
            }
          } else {
            answerText = text.trim();
          }
        }

        if (answerText) {
          return {
            answer: answerText,
            audioText: audioText || answerText,
            actionType,
          };
        }
      } catch (modelErr) {
        // Safe fields only: a raw fetch error can echo the request URL.
        logger.warn({ ...providerFailureLogFields('gemini', modelErr), model }, 'Model attempt failed, attempting fallback');
      }
    }

    return null;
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
    const hasTrip = Boolean(context.originName && context.destinationName);

    // --- Restroom / Washroom Queries ---
    if (q.includes('restroom') || q.includes('toilet') || q.includes('washroom') || q.includes('शौचालय')) {
      const restStops = context.nearbyPlaces.filter((p) =>
        p.type === 'DHABA' || p.type === 'REST_STOP' || p.type === 'RESTAURANT'
      );
      if (restStops.length > 0) {
        const stop = restStops[0];
        return {
          // R1-E: a curated SafarAI record, not a live or verified fact: no claim of cleanliness or opening.
          answer: isHindi
            ? `SafarAI के संकलित डेमो रिकॉर्ड में "${stop.name}" (लगभग ${stop.distanceKm} किमी) एक पड़ाव है जहाँ शौचालय हो सकता है। यह डेमो डेटा है, लाइव या सत्यापित जानकारी नहीं।`
            : `SafarAI's curated demo records list "${stop.name}" (about ${stop.distanceKm} km away) as a stop that may have restrooms. This is demo data, not live or verified information.`,
          audioText: isHindi
            ? `डेमो रिकॉर्ड: ${stop.name}, ${stop.distanceKm} किलोमीटर। सत्यापित नहीं।`
            : `Curated record: ${stop.name}, ${stop.distanceKm} kilometers. Not verified.`,
          actionType: 'SHOW_PLACES',
        };
      }
      return {
        // R1-E: no invented "next toll plaza"; the absence of records is stated as such.
        answer: isHindi
          ? 'SafarAI के पास इस क्षेत्र के लिए शौचालय का कोई रिकॉर्ड नहीं है।'
          : 'SafarAI has no restroom records for this area.',
        audioText: isHindi ? 'कोई रिकॉर्ड नहीं।' : 'No restroom records for this area.',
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
            ? `SafarAI के संकलित डेमो रिकॉर्ड में पास के खाने के पड़ाव (डेमो डेटा, लाइव या सत्यापित नहीं): ${listStr}।`
            : `Food stops in SafarAI's curated demo records (demo data, not live or verified): ${listStr}.`,
          audioText: isHindi
            ? `पास में ${topDhabas[0].name}, ${topDhabas[0].distanceKm} किलोमीटर दूर।`
            : `Nearest food stop: ${topDhabas[0].name}, ${topDhabas[0].distanceKm} km away.`,
          actionType: 'SHOW_PLACES',
        };
      }
      return {
        answer: isHindi
          ? 'SafarAI के पास इस क्षेत्र के लिए खाने के पड़ाव का कोई रिकॉर्ड नहीं है।'
          : 'SafarAI has no food stop records for this area.',
        audioText: isHindi ? 'कोई रिकॉर्ड नहीं।' : 'No food stop records for this area.',
        actionType: 'NONE',
      };
    }

    // --- EV Range / Charging Queries ---
    // Range, reachability, charging stops and energy are deterministic planner outputs. The assistant has
    // no vehicle facts (battery capacity, consumption) and no charger data, so it never estimates them.
    if (q.includes('charge') || q.includes('range') || q.includes('reach') || q.includes('battery') ||
        q.includes('चार्ज') || q.includes('पहुँच') || q.includes('बैटरी')) {
      const socPart = context.currentSocPercent !== undefined
        ? isHindi
          ? `आपकी बताई गई बैटरी ${context.currentSocPercent}% है। `
          : `Your reported battery level is ${context.currentSocPercent}%. `
        : isHindi
          ? 'बैटरी स्तर उपलब्ध नहीं है। '
          : 'Your battery level is unavailable. ';
      return {
        answer: isHindi
          ? `${socPart}सहायक रेंज, पहुँच, चार्जिंग स्टॉप या ऊर्जा खपत की गणना नहीं करता। अपनी ट्रिप योजना का ऊर्जा और चार्जिंग भाग देखें।`
          : `${socPart}The assistant does not calculate range, reachability, charging stops or energy use. Check the energy and charging sections of your trip plan.`,
        audioText: isHindi
          ? 'सहायक रेंज की गणना नहीं करता। अपनी ट्रिप योजना देखें।'
          : 'The assistant does not calculate range. Check your trip plan.',
        actionType: 'NONE',
      };
    }

    // --- Scam / Safety Queries ---
    if (q.includes('scam') || q.includes('safety') || q.includes('fraud') || q.includes('warning') ||
        q.includes('सावधानी') || q.includes('धोखा') || q.includes('सुरक्षा')) {
      if (context.scamAlerts.length > 0) {
        const alertsStr = context.scamAlerts.slice(0, 2).join(' | ');
        return {
          // R1-E: curated records, not a live feed: never "active".
          answer: isHindi
            ? `⚠️ इस क्षेत्र के लिए SafarAI के संकलित डेमो सावधानी रिकॉर्ड (डेमो डेटा, लाइव नहीं): ${alertsStr}`
            : `⚠️ SafarAI's curated demo advisory records for this area (demo data, not live): ${alertsStr}`,
          audioText: isHindi
            ? `सावधानी: ${context.scamAlerts[0]}`
            : `Warning: ${context.scamAlerts[0]}`,
          actionType: 'SAFETY_ALERT',
        };
      }
      return {
        // R1-E: no records is UNKNOWN, never a safety assurance.
        answer: isHindi
          ? 'SafarAI के पास इस क्षेत्र के लिए कोई सावधानी रिकॉर्ड नहीं है। इसका अर्थ यह नहीं है कि क्षेत्र सुरक्षित है।'
          : 'SafarAI has no advisory records for this area. This does not mean the area is safe.',
        audioText: isHindi ? 'कोई रिकॉर्ड नहीं। यह सुरक्षा की पुष्टि नहीं है।' : 'No advisory records. This is not a safety assurance.',
        actionType: 'NONE',
      };
    }

    // --- Traffic / Road Conditions Queries ---
    if (q.includes('traffic') || q.includes('jam') || q.includes('rush') || q.includes('avoid') ||
        q.includes('ट्रैफिक') || q.includes('जाम') || q.includes('भीड़')) {
      // No live traffic source is integrated, so the assistant gives no route-specific traffic advice.
      return {
        answer: isHindi
          ? 'SafarAI से लाइव ट्रैफिक डेटा जुड़ा नहीं है, इसलिए मैं वर्तमान ट्रैफिक के बारे में नहीं बता सकता।'
          : 'Live traffic data is not connected to SafarAI, so I cannot advise on current traffic.',
        audioText: isHindi
          ? 'लाइव ट्रैफिक डेटा उपलब्ध नहीं है।'
          : 'Live traffic data is not available.',
        actionType: 'NONE',
      };
    }

    // --- Greetings / Casual Check-ins ---
    if (q === 'hi' || q === 'hello' || q === 'hey' || q.includes('नमस्ते') || q.includes('hello')) {
      return {
        answer: isHindi
          ? hasTrip
            ? `नमस्ते! मैं SafarAI CoPilot हूँ। आपकी ट्रिप: ${context.originName} से ${context.destinationName}। आप क्या जानना चाहते हैं?`
            : 'नमस्ते! मैं SafarAI CoPilot हूँ। अभी कोई सक्रिय ट्रिप जानकारी उपलब्ध नहीं है। आप क्या जानना चाहते हैं?'
          : hasTrip
            ? `Hello! I'm your SafarAI CoPilot for ${context.originName} ➔ ${context.destinationName}. Ask me about nearby stops or safety advisories.`
            : "Hello! I'm SafarAI CoPilot. No active trip context is available. Ask me about nearby stops or safety advisories.",
        audioText: isHindi
          ? 'नमस्ते! मैं सफ़र एआई कोपायलट हूँ, पूछिए क्या मदद चाहिए।'
          : 'Hello, I am SafarAI CoPilot. How can I help?',
        actionType: 'NONE',
      };
    }

    // --- Generic fallback ---
    const tripPart = hasTrip
      ? isHindi
        ? ` ट्रिप: ${context.originName} से ${context.destinationName}।`
        : ` Trip: ${context.originName} ➔ ${context.destinationName}.`
      : isHindi
        ? ' कोई सक्रिय ट्रिप जानकारी उपलब्ध नहीं है।'
        : ' No active trip context is available.';
    const positionPart = context.latitude !== undefined && context.longitude !== undefined
      ? isHindi
        ? ` आपकी स्थिति ${context.latitude.toFixed(3)}°N, ${context.longitude.toFixed(3)}°E है।`
        : ` Your reported position is ${context.latitude.toFixed(3)}°N, ${context.longitude.toFixed(3)}°E.`
      : isHindi
        ? ' आपकी स्थिति उपलब्ध नहीं है।'
        : ' Your position is unavailable.';
    return {
      answer: isHindi
        ? `सफ़र एआई कोपायलट तैयार है।${tripPart}${positionPart} आप पास के ढाबे, शौचालय या सुरक्षा सलाह के बारे में पूछ सकते हैं।`
        : `SafarAI CoPilot is ready.${tripPart}${positionPart} You can ask about nearby food stops, restrooms or safety advisories.`,
      audioText: isHindi
        ? 'सफ़र एआई कोपायलट तैयार है।'
        : 'SafarAI CoPilot is standing by.',
      actionType: 'NONE',
    };
  }
}

/** Actions the model may return. REROUTE_CHARGER is excluded: rerouting to a charger is a planner decision. */
const MODEL_ALLOWED_ACTIONS: readonly AssistantActionType[] = ['NONE', 'SHOW_PLACES', 'SAFETY_ALERT'];

/** Maps a model-chosen action to an allowed one; anything else (including REROUTE_CHARGER) becomes NONE. */
export function sanitizeModelActionType(value: unknown): AssistantActionType {
  return MODEL_ALLOWED_ACTIONS.includes(value as AssistantActionType) ? (value as AssistantActionType) : 'NONE';
}

/**
 * Builds the Gemini prompt from the request's own context. Anything not supplied is stated as
 * unavailable; no route, landmark, charger, vehicle, speed or SOC is filled in.
 */
export function buildCopilotSystemPrompt(context: CorridorContext, language: string): string {
  const languageInstruction = language === 'hi'
    ? 'Respond in fluent Hindi (Devanagari script). Keep answers concise and road-safe (2-3 sentences max).'
    : 'Respond in fluent English. Keep answers concise and road-safe (2-3 sentences max).';

  const lines: string[] = [
    context.originName && context.destinationName
      ? `- Trip: ${context.originName} ➔ ${context.destinationName}`
      : '- Trip: unavailable (no active trip context)',
    context.latitude !== undefined && context.longitude !== undefined
      ? `- Device position: ${context.latitude.toFixed(4)}°N, ${context.longitude.toFixed(4)}°E`
      : '- Device position: unavailable',
    `- Vehicle mode: ${context.vehicleMode}`,
    context.currentSocPercent !== undefined
      ? `- Battery level reported by the traveler: ${context.currentSocPercent}%`
      : '- Battery level: unavailable',
    context.speedKmh !== undefined
      ? `- Speed reported by the device: ${context.speedKmh} km/h`
      : '- Speed: unavailable',
    '- Vehicle battery capacity, consumption and capability: unavailable',
  ];
  if (context.routePlanDetails) lines.push(`- Trip notes supplied by the app: ${context.routePlanDetails}`);

  return `You are SafarAI CoPilot, an in-cabin travel assistant for road journeys in India.
${languageInstruction}

Known context (anything not listed is unknown to you):
${lines.join('\n')}

Curated nearby places (SafarAI demo seed records, not verified or live data): ${JSON.stringify(context.nearbyPlaces.slice(0, 4))}
Curated safety advisories (SafarAI demo seed records, not verified or live data): ${context.scamAlerts.slice(0, 2).join('; ') || 'none listed'}

Instructions:
1. Use only the context above. If a question needs facts that are not listed (live traffic, road conditions, weather, charger locations or availability), say that SafarAI does not have that data. Do not use general knowledge about specific roads, landmarks or chargers.
2. Never calculate or state a remaining range, whether the traveler can reach a place, a charging stop, energy use or what the vehicle can do. These come from SafarAI's deterministic trip planner. Point the traveler to the energy and charging sections of their trip plan.
3. Keep responses concise, clear, and direct (2-3 sentences max) so it is safe to read/listen while traveling.
4. Output valid JSON:
{
  "answer": "your concise answer",
  "audioText": "simplified audio-friendly version for speech playback",
  "actionType": "NONE|SHOW_PLACES|SAFETY_ALERT"
}`;
}

export interface CorridorContext {
  /** Device position; undefined (unavailable) when the request supplied none. */
  latitude?: number;
  longitude?: number;
  vehicleMode: string;
  currentSocPercent?: number;
  tripId?: string;
  originName?: string;
  destinationName?: string;
  routePlanDetails?: string;
  speedKmh?: number;
  nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }>;
  scamAlerts: string[];
  safeHavens: Array<{ name: string; phone?: string }>;
}

export const copilotService = new CopilotService();
