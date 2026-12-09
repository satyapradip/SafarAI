import { z } from 'zod';

// ==========================================
// Telemetry & Live Navigation Types
// ==========================================

export const TelemetryUpdateSchema = z.object({
  timestamp: z.string(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  altitudeMeters: z.number().optional(),
  speedKmh: z.number().min(0).max(300),
  headingDegrees: z.number().min(0).max(360),
  currentSocPercent: z.number().min(0).max(100),
  powerDrawKw: z.number(),
  estimatedRemainingRangeKm: z.number().min(0),
  isRegenActive: z.boolean().default(false),
});
export type TelemetryUpdateDto = z.infer<typeof TelemetryUpdateSchema>;

export const ManeuverTypeEnum = {
  STRAIGHT: 'STRAIGHT',
  TURN_LEFT: 'TURN_LEFT',
  TURN_RIGHT: 'TURN_RIGHT',
  EXIT_RAMP: 'EXIT_RAMP',
  U_TURN: 'U_TURN',
  ROUNDABOUT: 'ROUNDABOUT',
  CHARGING_AHEAD: 'CHARGING_AHEAD',
  TOLL_AHEAD: 'TOLL_AHEAD',
  /** The routing provider gave no maneuver this vocabulary can represent. */
  UNKNOWN: 'UNKNOWN',
} as const;
export type ManeuverType = (typeof ManeuverTypeEnum)[keyof typeof ManeuverTypeEnum];
export const maneuverTypeSchema = z.nativeEnum(ManeuverTypeEnum);

/** A provider-supplied navigation step. Missing provider text is null, never a placeholder. */
export const TurnByTurnManeuverSchema = z.object({
  instruction: z.string().nullable(),
  maneuverType: maneuverTypeSchema,
  distanceMeters: z.number().min(0),
  roadName: z.string().nullable(),
  speedLimitKmh: z.number().optional(),
});
export type TurnByTurnManeuverDto = z.infer<typeof TurnByTurnManeuverSchema>;

// ==========================================
// AI Travel Assistant Types
// ==========================================

export const AssistantLanguageEnum = {
  EN: 'en',
  HI: 'hi',
} as const;
export type AssistantLanguage = (typeof AssistantLanguageEnum)[keyof typeof AssistantLanguageEnum];

export const AssistantActionTypeEnum = {
  NONE: 'NONE',
  REROUTE_CHARGER: 'REROUTE_CHARGER',
  SHOW_PLACES: 'SHOW_PLACES',
  SAFETY_ALERT: 'SAFETY_ALERT',
} as const;
export type AssistantActionType = (typeof AssistantActionTypeEnum)[keyof typeof AssistantActionTypeEnum];

export const AssistantQueryRequestSchema = z.object({
  query: z.string().min(1).max(2000),
  language: z.enum(['en', 'hi']).default('en'),
  /** A device position fix. Omitted when the client has none; never a default location. */
  currentLocation: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
  /** Battery level from an authoritative source. Omitted when unknown; never assumed. */
  currentSocPercent: z.number().min(0).max(100).optional(),
  vehicleMode: z.enum(['EV', 'PETROL']).optional(),
  stationId: z.string().uuid().optional(),
  // Bounds (R1-E): free text reaches the LLM prompt, so its size is capped.
  tripId: z.string().max(100).optional(),
  originName: z.string().max(200).optional(),
  destinationName: z.string().max(200).optional(),
  routePlanDetails: z.string().max(4000).optional(),
  speedKmh: z.number().min(0).max(300).optional(),
});
export type AssistantQueryRequest = z.infer<typeof AssistantQueryRequestSchema>;

export interface AssistantQueryResponse {
  answer: string;
  audioText: string;
  /** Resolved by the server after confirming ownership. */
  tripLabel?: string;
  actionType: AssistantActionType;
  suggestedAction?: {
    label: string;
    coordinates?: { latitude: number; longitude: number };
    targetId?: string;
  };
}

// ==========================================
// SOS Emergency Types
// ==========================================

export const SosEmergencyRequestSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  currentSocPercent: z.number().min(0).max(100).optional(),
  vehicleMode: z.enum(['EV', 'PETROL']).default('EV'),
  tripId: z.string().max(100).optional(),
  notes: z.string().max(500).optional(),
});
export type SosEmergencyRequest = z.infer<typeof SosEmergencyRequestSchema>;

/**
 * SOS incident lifecycle (DOCS/ARCHITECTURE.md §20). Only CREATED is reachable today: no dispatch
 * provider is integrated, so DISPATCHING / NOTIFIED / ACKNOWLEDGED are never set.
 */
export const SosIncidentStatusEnum = {
  CREATED: 'CREATED',
} as const;
export type SosIncidentStatus = (typeof SosIncidentStatusEnum)[keyof typeof SosIncidentStatusEnum];

/** Dispatch state. NOT_CONNECTED: no dispatch provider exists, so nobody outside SafarAI was notified. */
export const SosDispatchStateEnum = {
  NOT_CONNECTED: 'NOT_CONNECTED',
} as const;
export type SosDispatchState = (typeof SosDispatchStateEnum)[keyof typeof SosDispatchStateEnum];

export interface SosIncidentResponse {
  incidentId: string;
  /** The incident was recorded by SafarAI. It does not mean any responder received it. */
  status: SosIncidentStatus;
  createdAt: string;
  dispatch: {
    state: SosDispatchState;
    message: string;
  };
  /** Coordinates exactly as supplied by the client. No place label is derived from them. */
  location: {
    latitude: number;
    longitude: number;
  };
  helplines: EmergencyHelplineEntry[];
}

export interface EmergencyHelplineEntry {
  name: string;
  number: string;
  description: string;
  iconType: 'POLICE' | 'HIGHWAY' | 'AMBULANCE' | 'WOMEN';
}

// ==========================================
// Low Battery Alert
// ==========================================

export interface LowBatteryAlertDto {
  tripId: string;
  currentSocPercent: number;
  estimatedRangeKm: number;
  nearestCharger?: {
    stationName: string;
    distanceKm: number;
    latitude: number;
    longitude: number;
    chargerPowerKw: number;
  };
  alertLevel: 'WARNING' | 'CRITICAL';
  message: string;
}
