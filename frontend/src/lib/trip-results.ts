import type { DayPlanDto, ItineraryDrivingConditions, PlannedVehicleInputs, RoutePlanResponse, RouteResult, TripIntentResponse, TripItineraryResponse } from '@safarai/types';
import { requireEvItineraryFacts } from './trip-session';
import type { TripConditions } from './trip-plan';

/**
 * Trip results view models (DEC-065). Distance and drive time are the routing provider's values; battery and
 * energy figures are the energy engine's estimates and say so; nothing is computed here from assumed values.
 */

/** `POST /routes/calculate` answer, as far as the results page reads it. */
export interface RouteCalculateResponse {
  totals: {distanceKm:number;durationMinutes:number};
  route: { status: 'READY'; data: RouteResult };
}

/** The map renders OpenStreetMap tiles through Leaflet. Ola Maps tiles are not integrated (DOCS/MEMORY.md DEC-066). */
export const MAP_TILE_SOURCE = 'OpenStreetMap';

const PROVIDER_NAMES: Readonly<Record<string, string>> = { 'ola-maps': 'Ola Maps', osrm: 'OSRM' };

/** Human name of the routing provider that produced the route; the raw id when unknown. */
export function routeProviderName(provider: string): string {
  return PROVIDER_NAMES[provider] ?? provider;
}

/** "Route by Ola Maps · fetched 11:04 pm" (and "from cache" when it was a cache hit). */
export function routeProvenanceText(route: Pick<RouteResult, 'provider' | 'servedFrom' | 'provenance'>, locale = 'en-IN'): string {
  const fetched = Date.parse(route.provenance.fetchedAt);
  const time = Number.isFinite(fetched) ? new Date(fetched).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : null;
  return [`Route by ${routeProviderName(route.provider)}`, time && `fetched ${time}`, route.servedFrom === 'CACHE' ? 'from cache' : null]
    .filter(Boolean)
    .join(' · ');
}

export type ArrivalBattery =
  | { kind: 'ESTIMATE'; percent: number }
  /** The energy engine floors SOC at 0: the trip cannot be completed on the starting charge. */
  | { kind: 'RUNS_OUT' };

export interface TripFacts {
  distanceKm: number;
  durationMinutes: number;
  /** EV only. */
  arrival: ArrivalBattery | null;
  energyKwh: number | null;
  chargingRequirement: 'REQUIRED' | 'NOT_REQUIRED' | 'UNKNOWN' | null;
}

/** A reserve warning is useful even when the formal stop plan cannot be calculated. */
export function estimatedChargingNeeded(plan: RoutePlanResponse | null | undefined): boolean {
  return plan?.energyAssessment?.terrain === 'NOT_MODELLED' &&
    (plan.belowReserveEstimate === true || plan.projectedArrivalSocPercent <= 0);
}

/** Facts for the summary strip, from the route plan (EV) or the provider route (any trip). */
export function tripFacts(plan: RoutePlanResponse | null, route: RouteCalculateResponse['totals'] | null): TripFacts | null {
  if (plan) {
    const terrainModelled = plan.energyAssessment?.terrain === 'MODELLED';
    return {
      distanceKm: plan.totalDistanceKm,
      durationMinutes: plan.totalDurationMinutes,
      arrival: plan.projectedArrivalSocPercent <= 0 ? { kind: 'RUNS_OUT' } : { kind: 'ESTIMATE', percent: plan.projectedArrivalSocPercent },
      energyKwh: plan.netEnergyConsumedKwh,
      // Without terrain the backend's decision is not confirmed (same rule as the route planner).
      chargingRequirement: terrainModelled ? plan.energyAssessment.chargingRequirement : 'UNKNOWN',
    };
  }
  if (route) {
    return {
      distanceKm: route.distanceKm,
      durationMinutes: route.durationMinutes,
      arrival: null,
      energyKwh: null,
      chargingRequirement: null,
    };
  }
  return null;
}

const INPUT_SOURCE_TEXT = {
  USER_PROVIDED: 'You entered',
  SAVED_VEHICLE: 'Saved vehicle',
  PLANNING_ASSUMPTION: 'Planning assumption',
  PLANNING_ESTIMATE: 'General estimate',
} as const;

export interface VehicleInputRow {
  label: string;
  value: string;
  source: string;
  /** True for values that are not the traveler's own facts. */
  assumed: boolean;
}

/** What the energy engine used, with where each value came from (`vehicleInputs`, DATA-SOURCES §4). */
export function vehicleInputRows(inputs: PlannedVehicleInputs): VehicleInputRow[] {
  return [
    { label: 'Battery at departure', value: `${inputs.startingSocPercent.value} %`, source: INPUT_SOURCE_TEXT.USER_PROVIDED, assumed: false },
    { label: 'Rated capacity', value: `${inputs.ratedCapacityKwh.value} kWh`, source: INPUT_SOURCE_TEXT[inputs.ratedCapacityKwh.source], assumed: false },
    {
      label: 'Usable capacity',
      value: `${inputs.usableCapacityKwh.value} kWh`,
      source: `${INPUT_SOURCE_TEXT.PLANNING_ASSUMPTION} (${Math.round(inputs.usableCapacityKwh.usableFraction * 100)} % of rated)`,
      assumed: true,
    },
    {
      label: 'Energy use',
      value: `${Math.round(inputs.consumptionKwhPerKm.value * 1000) / 10} kWh/100 km`,
      source: INPUT_SOURCE_TEXT[inputs.consumptionKwhPerKm.source],
      assumed: inputs.consumptionKwhPerKm.source !== 'USER_PROVIDED',
    },
  ];
}

/** The conditions in the itinerary request's form: the same values `POST /routes/plan` receives. */
export function itineraryDrivingConditions(conditions: TripConditions): ItineraryDrivingConditions {
  return {
    ambientTemperatureC: conditions.ambientTemperatureC,
    hvacActive: conditions.hvacActive,
    ...(conditions.hvacActive && conditions.targetCabinTempC !== null ? { targetCabinTempC: conditions.targetCabinTempC } : {}),
    payloadKg: conditions.payloadKg,
    ...(conditions.consumptionKwhPerKm !== null ? { baseConsumptionKwhKm: conditions.consumptionKwhPerKm } : {}),
    ...(conditions.reservePercent !== null ? { safetyMarginPercent: conditions.reservePercent } : {}),
  };
}

/**
 * `POST /itinerary/plan` for a stored intent: the intent's own values; an EV intent needs its facts. The trip
 * conditions are sent when known, so the day plan uses the same energy and charging as the rest of the page.
 */
export function itineraryRequest(sessionId: string, intent: TripIntentResponse['intent'], conditions: TripConditions | null = null): Record<string, unknown> {
  return {
    intentSessionId: sessionId,
    origin: intent.origin,
    destination: intent.destination,
    mode: intent.mode,
    durationDays: intent.durationDays,
    travelerCount: intent.travelerCount,
    budgetTier: intent.budgetTier,
    dietaryPreferences: intent.dietaryPreferences,
    interests: intent.interests,
    ...(intent.mode === 'EV' ? requireEvItineraryFacts(intent.evParams) : {}),
    ...(intent.mode === 'EV' && conditions
      ? {
          drivingConditions: itineraryDrivingConditions(conditions),
          ...(conditions.supportedConnectors.length > 0 ? { supportedConnectors: conditions.supportedConnectors } : {}),
        }
      : {}),
  };
}

/** "Sun, 8 Nov 2026" for a YYYY-MM-DD calendar date, whatever the device's time zone; the input when unreadable. */
export function formatItineraryDate(isoDate: string, locale = 'en-IN'): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const hoursAndMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
};

const clockTime = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};

/** One line of facts for a day, or null when an older stored plan has no route stretch for it. */
export function itineraryDayFacts(day: Pick<DayPlanDto, 'distanceKm' | 'estimatedDriveTimeMinutes' | 'segment'>): string | null {
  const segment = day.segment;
  if (!segment) return null;
  if (segment.kind === 'NO_DRIVING') return 'No driving';
  const roads = segment.roads.length > 0 ? ` · ${segment.roads.join(', ')}` : '';
  return `${Math.round(day.distanceKm)} km · ${hoursAndMinutes(day.estimatedDriveTimeMinutes)} driving · route km ${Math.round(segment.startKm)} to ${Math.round(segment.endKm)}${roads}`;
}

export interface ItineraryNoticeView {
  tone: 'warning' | 'info';
  text: string;
}

/** What the traveler must know to read this day plan correctly. Every notice comes from a response field. */
export function itineraryNotices(
  itinerary: Pick<TripItineraryResponse, 'pace' | 'departure' | 'placesSource' | 'chargingNotice' | 'mode' | 'days'>
): ItineraryNoticeView[] {
  const notices: ItineraryNoticeView[] = [];
  const { pace, departure, chargingNotice } = itinerary;
  if (pace?.status === 'EXCESSIVE') {
    notices.push({
      tone: 'warning',
      text: `The longest day has ${hoursAndMinutes(pace.longestDayDriveMinutes)} of driving, which is too much for one day. Plan this trip over at least ${pace.suggestedMinimumDays} days.`,
    });
  } else if (pace?.status === 'LONG') {
    notices.push({ tone: 'warning', text: `The longest day has ${hoursAndMinutes(pace.longestDayDriveMinutes)} of driving, before stops. That is a long day.` });
  }
  if (pace && pace.noDrivingDays > 0) {
    notices.push({
      tone: 'info',
      text: `The route needs ${pace.drivingDays} driving ${pace.drivingDays === 1 ? 'day' : 'days'}, so ${pace.noDrivingDays} of your days ${pace.noDrivingDays === 1 ? 'has' : 'have'} no driving.`,
    });
  }
  if (itinerary.mode === 'EV') {
    const hasStops = itinerary.days.some((day) => day.items.some((item) => item.type === 'CHARGING_STOP'));
    if (chargingNotice.vehicleInputsConfirmed !== true) {
      notices.push({ tone: 'warning', text: 'Charging stops are not placed on this plan because its driving conditions were not entered. Enter them above to place any stops.' });
    } else if (chargingNotice.chargingRequirement === 'UNKNOWN') {
      notices.push({ tone: 'warning', text: 'No charging stops were added because elevation data was unavailable. Check the battery estimate and confirm charging stops with operators before departure.' });
    } else if (chargingNotice.chargingRequirement === 'REQUIRED' && !hasStops) {
      notices.push({ tone: 'warning', text: 'This trip needs charging on the way, but no charging stop could be placed on the plan. See the charging section above before you set off.' });
    }
  }
  if (itinerary.placesSource === 'UNAVAILABLE') {
    notices.push({
      tone: 'info',
      text: 'SafarAI has no verified source of restaurants, hotels or sights yet, so none is named. Breaks and overnight points are positions on the route: choose your own place near them.',
    });
  }
  if (departure) {
    const start = `Times start at ${clockTime(departure.time)}${departure.source === 'PLANNING_ASSUMPTION' ? ', because no departure time was entered' : ''}.`;
    notices.push({ tone: 'info', text: `${start} They use the routing provider's drive times, without traffic.` });
  }
  return notices;
}

/** "Pune → Nashik" for titles. */
export function routeTitle(intent: Pick<TripIntentResponse['intent'], 'origin' | 'destination'>): string {
  return `${intent.origin.name} to ${intent.destination.name}`;
}
