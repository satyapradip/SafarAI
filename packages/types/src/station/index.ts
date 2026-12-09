import { z } from 'zod';
import { latitudeQuerySchema, longitudeQuerySchema } from '../geo.js';
import {
  ConnectorType,
  StationStatus,
  SessionStatus,
  BookingCapability,
  boundedRequestList,
  connectorTypeSchema,
  stationStatusSchema,
  availabilityStateSchema,
  freshnessStateSchema,
} from '../enums.js';
import { Provenance, provenanceSchema } from '../provenance/index.js';

export const stationConnectorSchema = z.object({
  id: z.string().uuid(),
  connectorType: connectorTypeSchema,
  powerKw: z.number().positive().nullable(),
  tariffPerKwh: z.number().nonnegative().nullable(),
  quantity: z.number().int().positive().nullable(),
});
export type StationConnectorDto = z.infer<typeof stationConnectorSchema>;

/** Latest usable availability observation. `state: 'UNKNOWN'` when none exists or it has expired. */
export const stationAvailabilitySchema = z.object({
  state: availabilityStateSchema,
  availableCount: z.number().int().nonnegative().nullable(),
  totalCount: z.number().int().nonnegative().nullable(),
  freshness: freshnessStateSchema,
  provenance: provenanceSchema.nullable(),
});
export type StationAvailabilityDto = z.infer<typeof stationAvailabilitySchema>;

/**
 * Station view model. Connector / tariff / slot fields are DERIVED from StationConnector and
 * StationAvailability rows; `null` means UNKNOWN and must not be rendered or computed as 0.
 */
export interface ChargingStationDto {
  id: string;
  adminUserId?: string | null;
  name: string;
  networkName: string;
  address: string;
  latitude: number;
  longitude: number;
  connectors: StationConnectorDto[];
  /** Derived from `connectors`; empty array means no connector facts are known. */
  connectorTypes: ConnectorType[];
  maxPowerKw: number | null;
  /** Lowest known connector tariff; null when no tariff is known. */
  tariffPerKwh: number | null;
  totalSlots: number | null;
  availableSlots: number | null;
  availability: StationAvailabilityDto;
  bookingCapability: BookingCapability;
  /**
   * Listing status of the SafarAI record (new records default to ACTIVE). Not live operational status and
   * not charging availability: read `availability` for that.
   */
  status: StationStatus;
  /** Where the station record came from; `fetchedAt` is when SafarAI stored it. */
  provenance: Provenance;
  /**
   * When the station's identity facts were last verified; null = never verified. Not `updatedAt`, which
   * only says the row last changed.
   */
  lastVerifiedAt: string | null;
  /** Straight-line distance from the search location, in metres; only on a location search. */
  distanceMeters?: number;
  averageRating?: number | null;
  totalReviews?: number;
  createdAt: string;
  updatedAt: string;
}

/** Radius used when a location is sent without `radiusKm`. */
export const DEFAULT_STATION_SEARCH_RADIUS_KM = 25;
/** Result limit used when `limit` is not sent, and the largest one accepted. */
export const DEFAULT_STATION_SEARCH_LIMIT = 50;
export const MAX_STATION_SEARCH_LIMIT = 100;
/** Station name / network / address search text length (after trimming). */
export const MIN_STATION_SEARCH_LENGTH = 2;
export const MAX_STATION_SEARCH_LENGTH = 100;

/**
 * `GET /stations` query (Charging Stations phase). Two kinds of search:
 * - a location search: `latitude` and `longitude` together (optionally `radiusKm`), nearest first, with
 *   straight-line distance;
 * - a name search: `search` alone, without any location, ordered by name.
 * Both may be combined. A request with neither is rejected: there is no default location and no
 * "every station" listing. A lone coordinate, or a radius without a location, is rejected instead of
 * being silently ignored.
 */
export const stationFilterQuerySchema = z
  .object({
    latitude: latitudeQuerySchema.optional(),
    longitude: longitudeQuerySchema.optional(),
    radiusKm: z.coerce.number().positive().max(500).optional(),
    connectorTypes: z.preprocess(
      (value) => value === undefined || Array.isArray(value) ? value : [value],
      boundedRequestList(z.array(connectorTypeSchema)).optional()
    ),
    minPowerKw: z.coerce.number().positive().optional(),
    maxTariff: z.coerce.number().positive().optional(),
    status: stationStatusSchema.optional(),
    availableOnly: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    search: z.string().trim().min(MIN_STATION_SEARCH_LENGTH).max(MAX_STATION_SEARCH_LENGTH).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_STATION_SEARCH_LIMIT).default(DEFAULT_STATION_SEARCH_LIMIT),
  })
  .superRefine((q, ctx) => {
    const hasLat = q.latitude !== undefined;
    const hasLng = q.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasLat ? 'longitude' : 'latitude'],
        message: 'latitude and longitude must be sent together',
      });
      return;
    }
    const hasLocation = hasLat && hasLng;
    if (q.radiusKm !== undefined && !hasLocation) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['radiusKm'],
        message: 'radiusKm needs a location (latitude and longitude)',
      });
    }
    if (!hasLocation && q.search === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['search'],
        message: 'Send a location (latitude and longitude) or a station name to search for',
      });
    }
  });

export type StationFilterQuery = z.infer<typeof stationFilterQuerySchema>;

export const createStationSchema = z.object({
  name: z.string().min(3).max(150),
  networkName: z.string().min(2).max(100),
  address: z.string().min(5),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  connectorTypes: boundedRequestList(z.array(connectorTypeSchema).min(1)),
  maxPowerKw: z.number().positive(),
  tariffPerKwh: z.number().positive(),
  totalSlots: z.number().int().positive().max(2_147_483_647),
  status: stationStatusSchema.default('ACTIVE'),
});

export type CreateStationRequest = z.infer<typeof createStationSchema>;

export const updateStationSchema = createStationSchema.partial();
export type UpdateStationRequest = z.infer<typeof updateStationSchema>;

export const bookSlotRequestSchema = z.object({
  vehicleId: z.string().uuid('Valid vehicle ID required'),
  slotStartTime: z.string().datetime({ message: 'Valid ISO slot start time required' }),
  durationMinutes: z.enum(['30', '60']).default('30').transform(Number),
});

export type BookSlotRequest = z.infer<typeof bookSlotRequestSchema>;

/**
 * What a charging-session record is (R1-G3, D4).
 * LOCAL_HOLD: a slot hold this request just recorded in SafarAI's own database. No charging operator was
 *   contacted; it is not a charger reservation (non-negotiable 6).
 * UNKNOWN: a stored record whose origin cannot be established. `ChargingSession` has no origin column, so
 *   a stored row cannot show whether SafarAI created it; deployed data may hold rows from elsewhere.
 */
export const SlotHoldKindEnum = {
  LOCAL_HOLD: 'LOCAL_HOLD',
  UNKNOWN: 'UNKNOWN',
} as const;
export type SlotHoldKind = (typeof SlotHoldKindEnum)[keyof typeof SlotHoldKindEnum];

export interface ChargingSessionDto {
  id: string;
  stationId: string;
  stationName: string;
  userId: string;
  vehicleId: string;
  vehicleModel: string;
  slotStartTime: string;
  slotEndTime: string;
  /** Energy actually delivered: only for a COMPLETED session; null otherwise (a hold delivers nothing). */
  energyDeliveredKwh?: number | null;
  /** Amount actually charged: only for a COMPLETED session; null otherwise. */
  totalCost?: number | null;
  /**
   * @deprecated as a reservation signal. `BOOKED` means "a slot hold recorded in SafarAI", never an
   * operator-confirmed reservation. Read `holdKind` and `operatorConfirmed` instead. Kept for compatibility;
   * the enum is renamed with the charging-provider integration.
   */
  status: SessionStatus;
  holdKind: SlotHoldKind;
  /**
   * Whether a charging operator confirmed this session. `false`: a LOCAL_HOLD, which no operator saw.
   * `null`: UNKNOWN provenance. Never `true`: no operator integration exists.
   */
  operatorConfirmed: false | null;
  createdAt: string;
  updatedAt: string;
}

/** A record created for QA or tests (e.g. source name `QA-FIXTURE`). Never presented as real station data. */
export function isTestFixtureSource(sourceName: string): boolean {
  return /\b(?:(?:qa|test)[-_ ]?fixture|demo[-_ ]?seed)\b/i.test(sourceName);
}
