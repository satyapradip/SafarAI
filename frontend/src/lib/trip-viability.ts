import type { ChargingUiState, RoutePlanResponse } from '@safarai/types';
import { estimatedChargingNeeded, type TripFacts } from './trip-results';

/**
 * Viability category for an itinerary (Slice 2.4.1 / DEF-TP-01).
 *
 * - `VIABLE`: The trip has sufficient range or verified charging stops to complete the journey.
 * - `INSUFFICIENT_RANGE`: Battery runs out before reaching the destination (critical safety risk).
 * - `CHARGING_UNRESOLVED`: Charging is required, but stops cannot be confirmed (missing data, compatibility, or no chargers).
 * - `UNKNOWN_ENERGY`: Energy / charging needs could not be calculated (unmodelled terrain or missing inputs).
 */
export type TripViabilityKind =
  | 'VIABLE'
  | 'INSUFFICIENT_RANGE'
  | 'CHARGING_UNRESOLVED'
  | 'UNKNOWN_ENERGY';

export type TripViabilityLevel = 'none' | 'warning' | 'critical';

export type ViabilitySubReasonCode =
  | 'BATTERY_DEPLETION'
  | 'NO_COMPATIBLE_STATION'
  | 'COMPATIBILITY_UNKNOWN'
  | 'CHARGER_DATA_UNAVAILABLE'
  | 'NEED_UNDETERMINED'
  | 'TERRAIN_UNMODELLED'
  | 'VEHICLE_INPUTS_UNCONFIRMED'
  | 'ENGINE_ERROR'
  | 'GENERAL_UNKNOWN';

export interface TripViabilitySubReason {
  code: ViabilitySubReasonCode;
  title: string;
  detail: string;
}

export interface TripViability {
  kind: TripViabilityKind;
  level: TripViabilityLevel;
  /** Whether the user can directly start live navigation without safety gating */
  isDirectStartAllowed: boolean;
  /** Heading displayed on the warning banner or confirmation modal */
  title: string;
  /** High-level summary of the viability assessment */
  summary: string;
  /** Detailed explanation of the risks and physical reachability limitations */
  description: string;
  /** Actionable recommendations for the traveler to resolve the gap */
  recommendedActions: string[];
  /** Label for the toolbar button */
  actionLabel: string;
  /** Label for the acknowledgement button inside the modal */
  acknowledgeButtonLabel: string;
  /** Specific cause/sub-reason for non-viable or unresolved itineraries */
  subReason?: TripViabilitySubReason;
}

export interface DeriveTripViabilityParams {
  isEv: boolean;
  facts: TripFacts | null;
  chargingUiState: ChargingUiState | null;
  plan: RoutePlanResponse | null;
}

/**
 * Evaluates whether an itinerary is physically feasible and safe to start.
 *
 * Prevents non-viable EV trips from presenting a misleading "Start live trip"
 * button that implies physical reachability (DEF-TP-01).
 */
export function deriveTripViability({
  isEv,
  facts,
  chargingUiState,
  plan,
}: DeriveTripViabilityParams): TripViability {
  // Non-EV trips do not depend on EV battery or charging stops.
  if (!isEv) {
    return {
      kind: 'VIABLE',
      level: 'none',
      isDirectStartAllowed: true,
      title: 'Route is ready',
      summary: 'Route is ready for live navigation.',
      description: 'This route does not require electric vehicle range or charging calculations.',
      recommendedActions: [],
      actionLabel: 'Start live trip',
      acknowledgeButtonLabel: 'Start live trip',
    };
  }

  // Without route facts, the route calculation has not resolved.
  if (!facts) {
    return {
      kind: 'UNKNOWN_ENERGY',
      level: 'warning',
      isDirectStartAllowed: false,
      title: 'Trip facts not available',
      summary: 'Route calculation is still pending or unavailable.',
      description: 'Energy and route facts have not been loaded yet.',
      recommendedActions: ['Wait for route calculations to finish or plan the trip again.'],
      actionLabel: 'Start live trip',
      acknowledgeButtonLabel: 'Start live trip',
    };
  }

  // 1. Confirmed insufficient range (battery projected to deplete before arrival).
  // This is the most dangerous scenario for an EV driver.
  if (facts.arrival?.kind === 'RUNS_OUT' || (plan && plan.projectedArrivalSocPercent <= 0)) {
    return {
      kind: 'INSUFFICIENT_RANGE',
      level: 'critical',
      isDirectStartAllowed: false,
      title: 'Insufficient range to reach destination',
      summary: 'Your battery is projected to run out before reaching the destination.',
      description:
        plan?.energyAssessment?.terrain === 'NOT_MODELLED'
          ? 'This estimate excludes terrain. Plan for charging and confirm suitable stops before leaving. Starting now may leave you stranded.'
          : 'Based on your starting battery level and driving conditions, this route cannot be completed without charging stops. Starting live navigation now may leave you stranded.',
      recommendedActions: [
        'Increase your starting battery charge level before departure.',
        'Plan intermediate charging stops along the route.',
        'Adjust driving conditions (such as speed or AC usage) in the route planner.',
      ],
      actionLabel: 'Review range warning',
      acknowledgeButtonLabel: 'Acknowledge range warning & start tracking only',
      subReason: {
        code: 'BATTERY_DEPLETION',
        title: 'Projected Battery Depletion',
        detail: 'The energy engine calculates that battery charge drops to 0% before reaching your destination.',
      },
    };
  }

  // 2. Charging required or unresolved charging state with no confirmed stops.
  const isChargingRequired =
    facts.chargingRequirement === 'REQUIRED' ||
    chargingUiState?.requiredWithoutStop === true;

  const hasPlannedStops = chargingUiState?.kind === 'STOPS_PLANNED';

  // Sub-causes for unresolved charging
  if (!hasPlannedStops) {
    if (chargingUiState?.kind === 'NO_COMPATIBLE_STATION') {
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'No compatible charging stations found',
        summary: 'Charging is required for this route, but no compatible stations were found.',
        description:
          'No verified charging station matching your vehicle connectors was found within the configured corridor. You will need to locate independent third-party charging before proceeding.',
        recommendedActions: [
          'Identify and verify working public chargers along your corridor before departing.',
          'Widen your search corridor or adjust your route via intermediate waypoints.',
          'Charge your vehicle to 100% before starting.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'NO_COMPATIBLE_STATION',
          title: 'No Compatible Stations',
          detail: 'No verified charging station matching your vehicle connectors was found within the configured corridor.',
        },
      };
    }

    if (chargingUiState?.kind === 'COMPATIBILITY_UNKNOWN') {
      const promptForConnectors = chargingUiState.promptForConnectors;
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'Station compatibility unverified',
        summary: 'Candidate charging stations exist along the route, but connector compatibility could not be verified.',
        description: promptForConnectors
          ? "Your vehicle's connectors are unknown, so station compatibility cannot be confirmed. You must verify plug types independently."
          : "Station connector data is not verified by the provider, so charging stops cannot be confirmed safely.",
        recommendedActions: [
          promptForConnectors
            ? 'Enter your vehicle connector types in the route planner.'
            : 'Check candidate station plug types manually on the route map.',
          'Ensure compatible DC fast chargers are available on your corridor before driving.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'COMPATIBILITY_UNKNOWN',
          title: 'Compatibility Unverified',
          detail: promptForConnectors
            ? "Your vehicle's connectors aren't known, so charging stop compatibility cannot be verified."
            : "Station connector data isn't verified, so no charging stop can be confirmed.",
        },
      };
    }

    if (chargingUiState?.kind === 'CHARGER_DATA_UNAVAILABLE') {
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'Live charger data unavailable',
        summary: 'Live charging station data is currently unavailable from the provider.',
        description:
          'Live charger status and availability could not be verified. Independent charging arrangements must be made before departure.',
        recommendedActions: [
          'Verify station availability through third-party charging apps before departing.',
          'Plan extra time for potential queueing or offline chargers.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'CHARGER_DATA_UNAVAILABLE',
          title: 'Charger Data Unavailable',
          detail: 'Live charger status is temporarily unavailable. Station operational status cannot be verified.',
        },
      };
    }

    if (chargingUiState?.kind === 'NEED_UNDETERMINED') {
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'Charging need undetermined',
        summary: 'Whether charging is needed could not be determined for this route.',
        description:
          'The energy calculation could not confirm whether charging stops are required. Proceed with caution and check battery consumption frequently.',
        recommendedActions: [
          'Monitor battery state of charge closely while driving.',
          'Identify backup chargers along the route.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'NEED_UNDETERMINED',
          title: 'Need Undetermined',
          detail: "Whether charging is needed couldn't be determined for this route.",
        },
      };
    }

    if (chargingUiState?.kind === 'VEHICLE_INPUTS_UNCONFIRMED') {
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'Vehicle inputs unconfirmed',
        summary: 'Charging needs cannot be verified because estimated vehicle inputs were used.',
        description:
          'This itinerary uses assumed vehicle consumption and driving conditions. Charging stops cannot be confirmed without specific vehicle details.',
        recommendedActions: [
          'Configure your vehicle model and battery details in the route planner.',
          'Verify public charger locations independently.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'VEHICLE_INPUTS_UNCONFIRMED',
          title: 'Vehicle Inputs Unconfirmed',
          detail: "Charging can't be confirmed because assumed vehicle consumption and driving conditions were used.",
        },
      };
    }

    if (chargingUiState?.kind === 'ENGINE_ERROR') {
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'Charging calculation error',
        summary: 'Charging could not be calculated for this route.',
        description: 'An error occurred while calculating charging stops. Verify charging options independently.',
        recommendedActions: [
          'Re-plan the route or adjust vehicle parameters.',
          'Verify charging locations independently before driving.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'ENGINE_ERROR',
          title: 'Engine Error',
          detail: "Charging couldn't be calculated for this route.",
        },
      };
    }

    if (isChargingRequired) {
      return {
        kind: 'CHARGING_UNRESOLVED',
        level: 'warning',
        isDirectStartAllowed: false,
        title: 'Charging required without confirmed stops',
        summary: 'Charging is required for this route, but no confirmed charging stop has been planned.',
        description:
          'To reach your destination safely above your minimum reserve, you will need to stop and charge at independent third-party charging stations.',
        recommendedActions: [
          'Locate working chargers along your corridor before departure.',
          'Increase starting state of charge if possible.',
        ],
        actionLabel: 'Review charging notice',
        acknowledgeButtonLabel: 'Acknowledge charging notice & start tracking',
        subReason: {
          code: 'NO_COMPATIBLE_STATION',
          title: 'Charging Required Without Stops',
          detail: 'Charging is needed to reach your destination above reserve, but no confirmed charging stop is planned.',
        },
      };
    }
  }

  // 3. Unknown Energy / Terrain Unmodelled
  const terrainUnmodelled = plan?.energyAssessment?.terrain !== 'MODELLED';
  if (facts.chargingRequirement === 'UNKNOWN' || terrainUnmodelled) {
    const reserveWarning = estimatedChargingNeeded(plan);
    return {
      kind: 'UNKNOWN_ENERGY',
      level: 'warning',
      isDirectStartAllowed: false,
      title: reserveWarning ? 'Plan for charging to protect your reserve' : 'Energy and charging unconfirmed',
      summary: reserveWarning
        ? 'The battery estimate falls below your selected reserve.'
        : 'Elevation data was unavailable. The charging requirement is uncertain.',
      description: 'The estimate excludes climbs and downhill energy recovery. Check your range and confirm charging options before leaving.',
      recommendedActions: [
        'Monitor your battery level closely during the drive.',
        'Allow extra reserve battery for unexpected terrain, headwind, or traffic.',
        'Locate backup charging stations along your corridor in advance.',
      ],
      actionLabel: 'Review energy warning',
      acknowledgeButtonLabel: 'Acknowledge energy warning & start tracking',
      subReason: {
        code: 'TERRAIN_UNMODELLED',
        title: 'Terrain Not Modelled',
        detail: 'Elevation data was not available for this corridor; elevation-based energy modelling could not run.',
      },
    };
  }

  // 4. Viable EV trip (sufficient range or verified charging stops).
  return {
    kind: 'VIABLE',
    level: 'none',
    isDirectStartAllowed: true,
    title: 'Route is viable',
    summary: 'Your trip plan has sufficient range or confirmed charging stops.',
    description: 'The energy engine has verified that your vehicle can complete this route with the planned battery charge and stops.',
    recommendedActions: [],
    actionLabel: 'Start live trip',
    acknowledgeButtonLabel: 'Start live trip',
  };
}
