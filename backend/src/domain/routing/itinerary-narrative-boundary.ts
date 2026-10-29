import type {
  DayPlanDto,
  ItineraryChargingNotice,
  ItineraryItemDto,
  TripItineraryResponse,
} from '@safarai/types';

/**
 * Narrative charging boundary (B6, DEC-055).
 *
 * The deterministic charging notice is the source of truth for charging; this module is only a safety
 * guard over the text an AI itinerary generator writes. It finds meaningful charging claims (explicit
 * charging signals, or explicit combinations), never single generic travel words: "battery", "range",
 * "driving", "energy", "station" and "power" alone are not claims, and FASTag recharges, railway
 * stations and phone chargers are not charging claims.
 *
 * - A claim is allowed only when the notice allows its category (`allowedNarrativeChargingClaims`):
 *   without confirmed vehicle inputs (every production EV itinerary) and for non-EV trips, none is.
 * - Charger and battery facts (connectors, charger power, availability, reservation, price, SOC) are
 *   never allowed in narrative: they live in the structured charging section.
 * - Detection is English-only and best-effort; a paraphrase can escape it. That is why the structured
 *   notice, not this guard, is what the UI shows about charging.
 */

/** The kinds of charging claim the guard distinguishes. */
export const NarrativeChargingClaimEnum = {
  /** States or implies that charging is not needed. */
  CHARGING_NOT_NEEDED: 'CHARGING_NOT_NEEDED',
  /** States that charging is needed. */
  CHARGING_NEEDED: 'CHARGING_NEEDED',
  /** A generic reference to a charging stop or break (no station facts). */
  CHARGING_STOP_REFERENCE: 'CHARGING_STOP_REFERENCE',
  /** A charger or battery fact: connectors, chargers, charger power, availability, price, SOC. */
  CHARGER_OR_BATTERY_FACT: 'CHARGER_OR_BATTERY_FACT',
} as const;
export type NarrativeChargingClaim = (typeof NarrativeChargingClaimEnum)[keyof typeof NarrativeChargingClaimEnum];

/**
 * How a field is treated (B6 plan §7):
 * - FACT: deterministic, overwritten, structurally validated or contract-controlled; never scanned.
 * - NARRATIVE: natural language the model writes; scanned with every rule.
 * - IDENTIFIER: a name or label the model writes; scanned with strong signals only (short labels such
 *   as "Power Plaza" or "Station Road" are common, combinations are not applied).
 * - REQUEST_IDENTIFIER: the user's own origin/destination names; never scanned, and masked out of the
 *   text before scanning (a trip may start at a place named after a charging hub).
 * - REJECTED: never accepted from AI output (weather swaps are rejected structurally).
 * - NESTED: a list of days or items, scanned through its own fields.
 */
export type ItineraryFieldClass = 'FACT' | 'NARRATIVE' | 'IDENTIFIER' | 'REQUEST_IDENTIFIER' | 'REJECTED' | 'NESTED';

export const ITINERARY_RESPONSE_FIELD_CLASSES = {
  tripId: 'FACT',
  title: 'NARRATIVE',
  mode: 'FACT',
  originName: 'REQUEST_IDENTIFIER',
  destinationName: 'REQUEST_IDENTIFIER',
  totalDays: 'FACT',
  totalDistanceKm: 'FACT',
  totalDurationMinutes: 'FACT',
  startingSocPercent: 'FACT',
  turnByTurnManeuvers: 'FACT',
  totalEstimatedCost: 'FACT',
  netEnergyKwh: 'FACT',
  co2SavedKg: 'FACT',
  safetyScore: 'FACT',
  corridorDataOrigin: 'FACT',
  vehicleInputs: 'FACT',
  weatherOverview: 'FACT',
  days: 'NESTED',
  routeGeometry: 'FACT',
  energyAssessment: 'FACT',
  charging: 'FACT',
  planningPolicy: 'FACT',
  chargingNotice: 'FACT',
  generatedBy: 'FACT',
} as const satisfies Record<keyof TripItineraryResponse, ItineraryFieldClass>;

export const ITINERARY_DAY_FIELD_CLASSES = {
  dayNumber: 'FACT',
  date: 'FACT',
  theme: 'NARRATIVE',
  summary: 'NARRATIVE',
  distanceKm: 'FACT',
  estimatedDriveTimeMinutes: 'FACT',
  weatherSummary: 'FACT',
  items: 'NESTED',
} as const satisfies Record<keyof DayPlanDto, ItineraryFieldClass>;

/** Item fields; a CHARGING_STOP item is never scanned (it is rebuilt from the deterministic stop). */
export const ITINERARY_ITEM_FIELD_CLASSES = {
  id: 'FACT',
  timeSlot: 'FACT', // An AI time slot must match the itinerary format, or the itinerary is rejected.
  type: 'FACT',
  title: 'NARRATIVE',
  description: 'NARRATIVE',
  locationName: 'IDENTIFIER',
  coordinates: 'FACT',
  durationMinutes: 'FACT',
  estimatedCost: 'FACT',
  socExpectedPercent: 'FACT',
  chargingPowerKw: 'FACT',
  weather: 'FACT',
  isSwapped: 'REJECTED',
  swapDetails: 'REJECTED',
  scamAdvisory: 'NARRATIVE',
  amenities: 'IDENTIFIER',
  photoUrl: 'FACT',
} as const satisfies Record<keyof ItineraryItemDto, ItineraryFieldClass>;

export type ScanMode = 'NARRATIVE' | 'IDENTIFIER';

interface ClaimRule {
  id: string;
  category: NarrativeChargingClaim;
  pattern: RegExp;
  /** Strong signals apply to identifiers too; combinations apply to narrative only. */
  strong: boolean;
}

/** Phrases that look like charging but are not (removed before any rule runs). */
const EXCLUSIONS: RegExp[] = [
  /\bfree of charge\b/g,
  /\b(?:cover|service|entry|extra|delivery|parking) charges?\b/g,
  /\bin charge(?: of)?\b/g,
  /\bcharged at (?:₹|rs\.?|inr|\$)? ?\d/g,
  /\brecharge (?:your |the |a )?(?:fastag|phone|mobile|data|wallet|sim)\b/g,
  /\brecharge (?:yourself|with)\b/g,
  /\b(?:phone|mobile|usb|device|laptop) charg(?:er|ers|ing)(?: points?)?\b/g,
];

const NUMBER = String.raw`\d+(?:\.\d+)?`;

/**
 * Rules in priority order. A match is consumed (blanked) before later rules run, so "no charging
 * needed" is one NOT_NEEDED claim, never also a NEEDED one.
 */
const RULES: ClaimRule[] = [
  // S5 (negative) and C5: charging is not needed.
  {
    id: 'S5_NOT_NEEDED',
    category: 'CHARGING_NOT_NEEDED',
    strong: true,
    pattern:
      /\bno (?:need (?:for|to) (?:re)?charg\w*|(?:re)?charg\w*(?: stops?)? (?:is |are )?(?:needed|required|necessary))\b|\b(?:doesn't|does not|won't|will not|don't|do not|wouldn't|would not) (?:need|require) (?:to (?:re)?charge|(?:any |a )?(?:re)?charg\w*)|\bwithout (?:any |a )?(?:need(?:ing)? to |stopping to )?(?:re)?charg(?:e|ing)\b|\bcharging (?:is |are )?(?:not |un)(?:needed|necessary|required)\b|\bon a single charge\b/g,
  },
  {
    // "enough charge" is itself a claim; "enough range" only together with battery, EV or charging.
    id: 'C5_SUFFICIENT_CHARGE',
    category: 'CHARGING_NOT_NEEDED',
    strong: false,
    pattern:
      /\b(?:sufficient|enough|plenty of) (?:battery|charge)\b|\b(?:sufficient|enough|plenty of) range\b(?=.*\b(?:battery|ev|charg\w*)\b)|\b(?:battery|ev|charg\w*)\b.*\b(?:sufficient|enough|plenty of) range\b/g,
  },
  // S5 (positive): charging is needed.
  {
    id: 'S5_NEEDED',
    category: 'CHARGING_NEEDED',
    strong: true,
    pattern: /\b(?:re)?charging (?:is |will be )?(?:required|needed|necessary)\b|\bneeds? to (?:re)?charge\b|\bmust (?:re)?charge\b/g,
  },
  // A generic charging stop or break.
  {
    id: 'STOP_REFERENCE',
    category: 'CHARGING_STOP_REFERENCE',
    strong: true,
    pattern: /\bcharging (?:stops?|breaks?)\b/g,
  },
  // S1: connector standards.
  {
    id: 'S1_CONNECTOR',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: true,
    pattern: /\bccs[ -]?[12]?\b|\bchademo\b|\btype[ -]?2\b|\bgb\/t\b|\bbharat (?:ac|dc)[ -]?\d+\b/g,
  },
  // S2: charging infrastructure.
  {
    id: 'S2_INFRASTRUCTURE',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: true,
    pattern:
      /\bev[ -]?charg(?:er|ers|ing)\b|\bcharging (?:stations?|points?|hubs?|bays?|slots?|sessions?|networks?)\b|\b(?:fast|rapid|dc|ac|super|ultra[ -]?fast)[ -]?charg(?:er|ers|ing)\b/g,
  },
  // S3: state of charge.
  { id: 'S3_SOC', category: 'CHARGER_OR_BATTERY_FACT', strong: true, pattern: /\bstate of charge\b|\bsoc\b/g },
  // S4: charging the vehicle.
  {
    id: 'S4_CHARGE_VEHICLE',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: true,
    pattern:
      /\b(?:re)?charg(?:e|es|ed|ing) (?:the |your |our |an? )?(?:ev|car|vehicle|battery|batteries)\b|\btop[ -]?ups? (?:of )?(?:the |your )?(?:battery|charge)\b|\bplug (?:in|into) (?:the |your )?(?:ev|car|vehicle)\b/g,
  },
  // C6: an EV station, point, hub or bay (adjacent words only: "Electric Odyssey" is not a claim).
  {
    id: 'C6_EV_STATION',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: true,
    pattern: /\b(?:ev|electric vehicle|electric) (?:charging )?(?:stations?|points?|hubs?|bays?)\b/g,
  },
  // C1: a charger together with availability, reservation or price.
  {
    id: 'C1_CHARGER_STATUS',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: false,
    pattern:
      /\b(?:chargers?|charge points?)\b(?=.*\b(?:available|availability|free|occupied|reserved?|reservation|book(?:ed|ing)?|slots?|prices?|tariffs?|costs?|per kwh)\b|.*₹)|\b(?:available|availability|free|occupied|reserved?|reservation|book(?:ed|ing)?|slots?|prices?|tariffs?|costs?|per kwh)\b.*\b(?:chargers?|charge points?)\b/g,
  },
  // C2: charger power or energy together with charging.
  {
    id: 'C2_POWER_ENERGY',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: false,
    pattern: new RegExp(
      String.raw`(?:\b${NUMBER} ?kwh?\b|\bper kwh\b)(?=.*\bcharg\w*)|\bcharg\w*\b.*(?:\b${NUMBER} ?kwh?\b|\bper kwh\b)`,
      'g'
    ),
  },
  // C3: a battery / charge / EV percentage (within a few words, so a rain chance is not one).
  {
    id: 'C3_BATTERY_PERCENT',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: false,
    pattern: new RegExp(
      String.raw`\b(?:battery|charge|ev)\b(?:\W+\w+){0,4}?\W+${NUMBER} ?%|${NUMBER} ?%(?:\W+\w+){0,2}?\W+(?:battery|charge|range)\b`,
      'g'
    ),
  },
  // C4: a battery range in kilometres.
  {
    id: 'C4_BATTERY_RANGE',
    category: 'CHARGER_OR_BATTERY_FACT',
    strong: false,
    pattern: new RegExp(
      String.raw`\b(?:(?:battery|remaining|ev|electric|estimated) range|range (?:left|remaining))\b(?=.*\b${NUMBER} ?km\b)|\b${NUMBER} ?km\b.*\b(?:(?:battery|remaining|ev|electric|estimated) range|range (?:left|remaining))\b`,
      'g'
    ),
  },
];

export interface DetectedChargingClaim {
  category: NarrativeChargingClaim;
  /** The rule that matched, e.g. S2_INFRASTRUCTURE. */
  rule: string;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function normalize(text: string, mode: ScanMode): string {
  let t = text.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'");
  // Tags and labels use separators: FAST_CHARGER, EV-Charging-Hub.
  t = mode === 'IDENTIFIER' ? t.replace(/[_-]+/g, ' ') : t.replace(/_+/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

/** Sentences, split on terminal punctuation (not inside a number such as 1.5) and line breaks. */
const sentences = (text: string) => text.split(/[.!?;](?=\s|$)|\n+/).filter((s) => s.trim() !== '');

/**
 * The charging claims in a text. `masked` phrases (the user's origin and destination names) are
 * removed first. Narrative uses every rule; an identifier only the strong signals.
 */
export function detectChargingClaims(text: string, mode: ScanMode, masked: readonly string[] = []): DetectedChargingClaim[] {
  let normalized = normalize(text, mode);
  for (const phrase of masked) {
    const p = normalize(phrase, mode);
    if (p !== '') normalized = normalized.replace(new RegExp(escapeRegExp(p), 'g'), ' ');
  }
  const claims: DetectedChargingClaim[] = [];
  for (const sentence of sentences(normalized)) {
    let remaining = sentence;
    for (const exclusion of EXCLUSIONS) remaining = remaining.replace(exclusion, ' ');
    for (const rule of RULES) {
      if (mode === 'IDENTIFIER' && !rule.strong) continue;
      remaining = remaining.replace(rule.pattern, (match) => {
        claims.push({ category: rule.category, rule: rule.id });
        return ' '.repeat(match.length);
      });
    }
  }
  return claims;
}

/**
 * The claim categories the notice allows in narrative. None without confirmed vehicle inputs or for
 * a non-EV trip; charger and battery facts never.
 */
export function allowedNarrativeChargingClaims(notice: ItineraryChargingNotice): ReadonlySet<NarrativeChargingClaim> {
  const allowed = new Set<NarrativeChargingClaim>();
  if (notice.vehicleInputsConfirmed !== true) return allowed;
  const hasData = notice.sectionStatus === 'READY' || notice.sectionStatus === 'STALE';
  if (hasData && notice.outcome === 'NOT_REQUIRED') allowed.add('CHARGING_NOT_NEEDED');
  const engineError = notice.sectionStatus === 'FAILED' && notice.issueCode === 'ENGINE_ERROR';
  if (notice.chargingRequirement === 'REQUIRED' && !engineError) allowed.add('CHARGING_NEEDED');
  if (hasData && notice.outcome === 'STOPS_PLANNED') allowed.add('CHARGING_STOP_REFERENCE');
  return allowed;
}

export interface NarrativeChargingIssue {
  /** Where the claim is, e.g. days[0].items[2].description. */
  path: string;
  category: NarrativeChargingClaim;
  rule: string;
}

const scanMode = (fieldClass: ItineraryFieldClass): ScanMode | null =>
  fieldClass === 'NARRATIVE' ? 'NARRATIVE' : fieldClass === 'IDENTIFIER' ? 'IDENTIFIER' : null;

/**
 * The charging claims in an itinerary's AI-writable text that its charging notice does not allow.
 * Empty = no unsupported charging claim. CHARGING_STOP items are not scanned: they are rebuilt from
 * the deterministic stop (and rejected outright without confirmed vehicle inputs).
 */
export function itineraryNarrativeChargingIssues(
  itinerary: TripItineraryResponse,
  notice: ItineraryChargingNotice
): NarrativeChargingIssue[] {
  const allowed = allowedNarrativeChargingClaims(notice);
  const masked = [itinerary.originName, itinerary.destinationName].filter((n): n is string => typeof n === 'string');
  const issues: NarrativeChargingIssue[] = [];

  const scanFields = <T extends object>(record: T, classes: Record<string, ItineraryFieldClass>, path: string) => {
    for (const [field, value] of Object.entries(record)) {
      const mode = scanMode(classes[field] ?? 'FACT');
      if (mode === null) continue;
      const texts = typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
      texts.forEach((text, i) => {
        const at = Array.isArray(value) ? `${path}${field}[${i}]` : `${path}${field}`;
        for (const claim of detectChargingClaims(text, mode, masked)) {
          if (!allowed.has(claim.category)) issues.push({ path: at, ...claim });
        }
      });
    }
  };

  scanFields(itinerary, ITINERARY_RESPONSE_FIELD_CLASSES, '');
  itinerary.days.forEach((day, d) => {
    scanFields(day, ITINERARY_DAY_FIELD_CLASSES, `days[${d}].`);
    day.items.forEach((item, i) => {
      if (item.type === 'CHARGING_STOP') return;
      scanFields(item, ITINERARY_ITEM_FIELD_CLASSES, `days[${d}].items[${i}].`);
    });
  });
  return issues;
}
