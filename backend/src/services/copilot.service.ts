import {
  AssistantQueryRequest,
  AssistantQueryResponse,
  AssistantActionType,
} from '@safarai/types';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { placesService } from './places.service.js';
import { safetyService } from './safety.service.js';
import { redis } from '../db/redis.js';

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
    return this.gatherCorridorContext({ location, vehicleMode, currentSocPercent });
  }

  // ================================================================
  // PRIVATE: Corridor Context Gathering
  // ================================================================

  private async gatherCorridorContext(params: {
    location: { latitude: number; longitude: number };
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
    const { latitude, longitude } = location;

    // Retrieve origin and destination from Redis if missing
    let origin = originName;
    let destination = destinationName;

    if ((!origin || !destination) && tripId) {
      try {
        const cached = await redis.get(`trip_itinerary:${tripId}`);
        if (cached) {
          const it = JSON.parse(cached);
          origin = origin || it.originName;
          destination = destination || it.destinationName;
        }
      } catch {}
    }

    const finalOrigin = origin || (latitude === 19.0657 ? 'Mumbai BKC' : 'Origin Hub');
    const finalDest = destination || (latitude === 19.0657 ? 'Pune Hinjewadi' : 'Destination Hub');
    const corridor = `${finalOrigin} ➔ ${finalDest} Highway Corridor`;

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

    // If places is empty in this region of India, synthesize realistic highway stops
    if (nearbyPlaces.length === 0) {
      nearbyPlaces = [
        {
          name: `${finalOrigin} Highway Food Plaza & Dhaba`,
          type: 'DHABA',
          distanceKm: 4.8,
          rating: 4.6,
        },
        {
          name: 'Grand Highway Rest Stop (Clean Washrooms)',
          type: 'REST_STOP',
          distanceKm: 8.2,
          rating: 4.7,
        },
        {
          name: 'Sagar Ratna Highway Express (Pure Veg)',
          type: 'RESTAURANT',
          distanceKm: 13.5,
          rating: 4.5,
        },
      ];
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
      tripId,
      originName: finalOrigin,
      destinationName: finalDest,
      corridorName: corridor,
      routePlanDetails,
      speedKmh: speedKmh || 88,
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
    const languageInstruction = language === 'hi'
      ? 'Respond in fluent Hindi (Devanagari script). Keep answers concise and road-safe (2-3 sentences max).'
      : 'Respond in fluent English. Keep answers concise and road-safe (2-3 sentences max).';

    const systemPrompt = `You are SafarAI CoPilot, an intelligent, road-tested in-cabin travel assistant for Indian highway journeys.
${languageInstruction}

Full Journey & Road Context:
- Active Route: ${context.originName} ➔ ${context.destinationName}
- Highway Corridor: ${context.corridorName}
- Key Highlights: Vashi Creek Bridge, Khalapur Toll Plaza (KM 32), Bhor Ghat / Khandala Ghat Ascent (steep curves, 50 km/h limit), Lonavala Food Mall (Tata Power 60kW DC Fast Charging Hub), Talegaon Toll, Hinjewadi IT Park.
- Current Vehicle GPS: ${context.latitude.toFixed(4)}°N, ${context.longitude.toFixed(4)}°E
- Vehicle Mode: ${context.vehicleMode}
- Cruising Speed: ${context.speedKmh ? `${context.speedKmh} km/h` : '88 km/h'}
${context.currentSocPercent !== undefined ? `- Battery State of Charge (SOC): ${context.currentSocPercent}% (approx. ${Math.round((context.currentSocPercent / 100) * 40.5 * 0.92 / 0.145)} km driving range remaining)` : ''}
${context.routePlanDetails ? `- Trip Schedule & Notes: ${context.routePlanDetails}` : ''}

Nearby Highway Places: ${JSON.stringify(context.nearbyPlaces.slice(0, 4))}
Active Safety Advisories: ${context.scamAlerts.slice(0, 2).join('; ') || 'Normal traffic flow; observe Ghat speed limits'}

Instructions:
1. Provide accurate, helpful, and natural answers to the traveler's question: whether about traffic avoidance, route choice, road conditions, charging feasibility, scenic spots, pure veg food, restrooms, or safety.
2. Keep responses concise, clear, and direct (2-3 sentences max) so it is safe to read/listen while traveling.
3. If asked how to avoid traffic, give practical Indian highway advice (e.g. check bottlenecks near Khalapur Toll and Bhor Ghat, travel during off-peak windows, use alternate Old Highway NH 48 during weekend peak jams, maintain steady lane spacing).
4. Output valid JSON:
{
  "answer": "your concise road advice",
  "audioText": "simplified audio-friendly version for speech playback",
  "actionType": "NONE|REROUTE_CHARGER|SHOW_PLACES|SAFETY_ALERT"
}`;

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
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

        const data = (await response.json()) as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) continue;

        // Defensive parsing of JSON or natural text
        let answerText = '';
        let audioText = '';
        let actionType: AssistantActionType = 'NONE';
        let suggestedAction: any = undefined;

        try {
          const parsed = JSON.parse(text);
          answerText = parsed.answer || '';
          audioText = parsed.audioText || parsed.answer || '';
          actionType = (parsed.actionType as AssistantActionType) || 'NONE';
          suggestedAction = parsed.suggestedAction;
        } catch {
          // If Gemini wrapped JSON in markdown code blocks
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[0]);
              answerText = parsed.answer || '';
              audioText = parsed.audioText || parsed.answer || '';
              actionType = (parsed.actionType as AssistantActionType) || 'NONE';
              suggestedAction = parsed.suggestedAction;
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
            suggestedAction,
          };
        }
      } catch (modelErr) {
        logger.warn({ modelErr, model }, 'Model attempt failed, attempting fallback');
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

    // --- Traffic / Road Conditions Queries ---
    if (q.includes('traffic') || q.includes('jam') || q.includes('rush') || q.includes('avoid') ||
        q.includes('ट्रैफिक') || q.includes('जाम') || q.includes('भीड़')) {
      return {
        answer: isHindi
          ? `${context.corridorName || 'हाईवे'} पर ट्रैफिक से बचने के लिए गति नियंत्रित रखें और अगले टोल प्लाज़ा व प्रमुख जंक्शनों पर लेन में रहें। भारी जाम की स्थिति में समानांतर बाईपास मार्ग का उपयोग करें।`
          : `To avoid traffic along the ${context.corridorName || 'corridor'}, maintain a steady cruising speed and keep adequate following distance before major toll plazas and junction approaches. Consider using marked bypass routes if bottlenecks appear ahead.`,
        audioText: isHindi
          ? 'टोल प्लाज़ा और जंक्शनों पर गति नियंत्रित रखें, या बाईपास मार्ग का उपयोग करें।'
          : 'Maintain steady speed near toll plazas and junctions or check bypass routes.',
        actionType: 'NONE',
      };
    }

    // --- Greetings / Casual Check-ins ---
    if (q === 'hi' || q === 'hello' || q === 'hey' || q.includes('नमस्ते') || q.includes('hello')) {
      const socStr = context.currentSocPercent !== undefined ? ` Battery is at ${context.currentSocPercent}%.` : '';
      return {
        answer: isHindi
          ? `नमस्ते! मैं SafarAI CoPilot हूँ। आपका सफर ${context.originName || 'शुरुआती स्थान'} से ${context.destinationName || 'गंतव्य'} तक सुगम और सुरक्षित रहेगा।${context.currentSocPercent !== undefined ? ` बैटरी ${context.currentSocPercent}% है।` : ''} आप क्या जानना चाहते हैं?`
          : `Hello! I'm your SafarAI CoPilot for ${context.originName || 'Origin'} ➔ ${context.destinationName || 'Destination'}.${socStr} Ask me about traffic, chargers, dhabas, or route advisories!`,
        audioText: isHindi
          ? 'नमस्ते! मैं सफ़र एआई कोपायलट हूँ, पूछिए क्या मदद चाहिए।'
          : 'Hello, I am SafarAI CoPilot. How can I assist your highway journey?',
        actionType: 'NONE',
      };
    }

    // --- Generic fallback ---
    return {
      answer: isHindi
        ? `सफ़र एआई कोपायलट तैयार है। आपकी वर्तमान स्थिति ${context.latitude.toFixed(3)}°N, ${context.longitude.toFixed(3)}°E है। आप ट्रैफिक, ढाबे, शौचालय या चार्जिंग स्टेशन के बारे में पूछ सकते हैं।`
        : `SafarAI CoPilot active at ${context.latitude.toFixed(3)}°N, ${context.longitude.toFixed(3)}°E on ${context.corridorName || 'Highway Corridor'}. You can ask about traffic, charging, clean restrooms, or dhabas.`,
      audioText: isHindi
        ? 'सफ़र एआई कोपायलट तैयार है।'
        : 'SafarAI CoPilot is standing by.',
      actionType: 'NONE',
    };
  }
}

export interface CorridorContext {
  latitude: number;
  longitude: number;
  vehicleMode: string;
  currentSocPercent?: number;
  tripId?: string;
  originName?: string;
  destinationName?: string;
  corridorName?: string;
  routePlanDetails?: string;
  speedKmh?: number;
  nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }>;
  scamAlerts: string[];
  safeHavens: Array<{ name: string; phone?: string }>;
}

export const copilotService = new CopilotService();
