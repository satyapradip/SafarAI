import { z } from 'zod';

export const UserRoleEnum = {
  TRAVELER: 'TRAVELER',
  DRIVER: 'DRIVER',
  FLEET_MANAGER: 'FLEET_MANAGER',
  STATION_ADMIN: 'STATION_ADMIN',
  SUPPORT_STAFF: 'SUPPORT_STAFF',
} as const;

export type UserRole = (typeof UserRoleEnum)[keyof typeof UserRoleEnum];
export const userRoleSchema = z.nativeEnum(UserRoleEnum);

export const ConnectorTypeEnum = {
  CCS2: 'CCS2',
  TYPE2: 'TYPE2',
  CHADEMO: 'CHADEMO',
  AC_TYPE1: 'AC_TYPE1',
  GB_T: 'GB_T',
} as const;

export type ConnectorType = (typeof ConnectorTypeEnum)[keyof typeof ConnectorTypeEnum];
export const connectorTypeSchema = z.nativeEnum(ConnectorTypeEnum);

/**
 * Upper bound for list fields in client requests (connector types, dietary preferences, interests). The
 * legitimate lists are drawn from enums of at most 6 values; the bound only stops oversized payloads.
 */
export const MAX_REQUEST_LIST_ITEMS = 32;

/**
 * A request list whose length is checked before any element is validated (GHSA-mrhx-c7xc-m3w5, zod < 4.6.6:
 * an unbounded array of invalid elements produces one issue per element). In zod 3 an array's own `.max()`
 * does not stop element validation, so the length gate runs first and the given list schema only runs on
 * a list within the bound. Input and output types are those of `list`. `maxItems` defaults to
 * MAX_REQUEST_LIST_ITEMS; a field with its own documented limit passes that limit instead.
 */
export function boundedRequestList<S extends z.ZodTypeAny>(
  list: S,
  maxItems: number = MAX_REQUEST_LIST_ITEMS
): z.ZodType<z.output<S>, z.ZodTypeDef, z.input<S>> {
  return z.array(z.unknown()).max(maxItems).pipe(list) as unknown as z.ZodType<
    z.output<S>,
    z.ZodTypeDef,
    z.input<S>
  >;
}

export const StationStatusEnum = {
  ACTIVE: 'ACTIVE',
  UNDER_MAINTENANCE: 'UNDER_MAINTENANCE',
  OFFLINE: 'OFFLINE',
} as const;

export type StationStatus = (typeof StationStatusEnum)[keyof typeof StationStatusEnum];
export const stationStatusSchema = z.nativeEnum(StationStatusEnum);

export const SessionStatusEnum = {
  BOOKED: 'BOOKED',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

export type SessionStatus = (typeof SessionStatusEnum)[keyof typeof SessionStatusEnum];
export const sessionStatusSchema = z.nativeEnum(SessionStatusEnum);

export const SosIssueTypeEnum = {
  BATTERY_DEPLETED: 'BATTERY_DEPLETED',
  CHARGER_UNREACHABLE: 'CHARGER_UNREACHABLE',
  BREAKDOWN: 'BREAKDOWN',
  OTHER: 'OTHER',
} as const;

export type SosIssueType = (typeof SosIssueTypeEnum)[keyof typeof SosIssueTypeEnum];
export const sosIssueTypeSchema = z.nativeEnum(SosIssueTypeEnum);

/**
 * @deprecated Mirrors the legacy Prisma `SosStatus` enum of the unused `SosRequest` table. It is not the
 * SOS API contract; the API uses `SosIncidentStatus` + `SosDispatchState` (copilot/index.ts).
 */
export const SosStatusEnum = {
  OPEN: 'OPEN',
  ASSIGNED: 'ASSIGNED',
  EN_ROUTE: 'EN_ROUTE',
  RESOLVED: 'RESOLVED',
} as const;

export type SosStatus = (typeof SosStatusEnum)[keyof typeof SosStatusEnum];
export const sosStatusSchema = z.nativeEnum(SosStatusEnum);

/** Trip lifecycle (ARCHITECTURE §37). Transitions: see `canTransitionTripStatus`. */
export const TripStatusEnum = {
  DRAFT: 'DRAFT',
  PLANNING: 'PLANNING',
  PLANNED: 'PLANNED',
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

export type TripStatus = (typeof TripStatusEnum)[keyof typeof TripStatusEnum];
export const tripStatusSchema = z.nativeEnum(TripStatusEnum);

export const ProviderSourceTypeEnum = {
  BEE: 'BEE',
  OPEN_CHARGE_MAP: 'OPEN_CHARGE_MAP',
  OCPI: 'OCPI',
  OPERATOR_API: 'OPERATOR_API',
  MANUAL_VERIFIED: 'MANUAL_VERIFIED',
  USER_REPORTED: 'USER_REPORTED',
} as const;

export type ProviderSourceType = (typeof ProviderSourceTypeEnum)[keyof typeof ProviderSourceTypeEnum];
export const providerSourceTypeSchema = z.nativeEnum(ProviderSourceTypeEnum);

/**
 * Source types for provenance across all domains (ARCHITECTURE §27). Superset of the charging
 * source types (§10, mirrored by the Prisma `ProviderSourceType` enum) plus neutral kinds so routing,
 * weather, places and safety providers can be described truthfully. The neutral kinds are not yet in
 * the database enum; they must be added there by the migration that first persists such a record.
 */
export const DataSourceTypeEnum = {
  ...ProviderSourceTypeEnum,
  /** Paid/commercial provider API (e.g. a commercial routing or weather API). */
  COMMERCIAL_API: 'COMMERCIAL_API',
  /** Open-data or community-run provider API (e.g. a public OSRM or open elevation service). */
  OPEN_DATA_API: 'OPEN_DATA_API',
} as const;

export type DataSourceType = (typeof DataSourceTypeEnum)[keyof typeof DataSourceTypeEnum];
export const dataSourceTypeSchema = z.nativeEnum(DataSourceTypeEnum);

export const AvailabilityStateEnum = {
  AVAILABLE: 'AVAILABLE',
  OCCUPIED: 'OCCUPIED',
  FAULTED: 'FAULTED',
  OFFLINE: 'OFFLINE',
  UNKNOWN: 'UNKNOWN',
} as const;

export type AvailabilityState = (typeof AvailabilityStateEnum)[keyof typeof AvailabilityStateEnum];
export const availabilityStateSchema = z.nativeEnum(AvailabilityStateEnum);

export const BookingCapabilityEnum = {
  RESERVATION: 'RESERVATION',
  START_SESSION: 'START_SESSION',
  EXTERNAL_BOOKING: 'EXTERNAL_BOOKING',
  NONE: 'NONE',
  UNKNOWN: 'UNKNOWN',
} as const;

export type BookingCapability = (typeof BookingCapabilityEnum)[keyof typeof BookingCapabilityEnum];
export const bookingCapabilitySchema = z.nativeEnum(BookingCapabilityEnum);

export const FreshnessStateEnum = {
  FRESH: 'FRESH',
  STALE: 'STALE',
  EXPIRED: 'EXPIRED',
  UNKNOWN: 'UNKNOWN',
  CONFLICTING: 'CONFLICTING',
  UNAVAILABLE: 'UNAVAILABLE',
} as const;

export type FreshnessState = (typeof FreshnessStateEnum)[keyof typeof FreshnessStateEnum];
export const freshnessStateSchema = z.nativeEnum(FreshnessStateEnum);
