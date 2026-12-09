import type { Prisma } from '@prisma/client';
import {
  evaluateFreshness,
  type ChargingStationDto,
  type ConnectorType,
  type Provenance,
  type ProviderSourceType,
  type StationAvailabilityDto,
  type StationStatus,
} from '@safarai/types';

export const stationInclude = {
  connectors: { orderBy: { createdAt: 'asc' } },
  // Station-level observations only; the freshest one wins. Older observations stay in the table.
  availabilities: { where: { connectorId: null }, orderBy: { observedAt: 'desc' }, take: 1 },
  reviews: { select: { rating: true } },
} satisfies Prisma.ChargingStationInclude;

export type StationRow = Prisma.ChargingStationGetPayload<{ include: typeof stationInclude }>;

const num = (v: Prisma.Decimal | null | undefined): number | null => (v == null ? null : Number(v));

/**
 * Whether an availability is reported evidence that a charger is free (Phase 2): a FRESH, source-reported
 * AVAILABLE observation with an unknown or positive free count. UNKNOWN, OCCUPIED, FAULTED or OFFLINE
 * states, STALE or EXPIRED observations and a zero count never qualify, whatever `availableCount` says
 * (CLAUDE.md non-negotiable 1). The same rule as the frontend's `isReportedAvailable`
 * (frontend/src/lib/station-availability.ts), so the API and the UI agree on "available".
 */
export function isReportedAvailable(availability: StationAvailabilityDto): boolean {
  if (availability.state !== 'AVAILABLE' || availability.freshness !== 'FRESH') return false;
  return availability.availableCount === null || availability.availableCount > 0;
}

/** Reads only the station-level observation, so a narrower select (`id` + `availabilities`) is enough. */
export function toAvailabilityDto(row: Pick<StationRow, 'availabilities'>, now: Date): StationAvailabilityDto {
  const obs = row.availabilities[0];
  if (!obs) {
    return { state: 'UNKNOWN', availableCount: null, totalCount: null, freshness: 'UNKNOWN', provenance: null };
  }
  const provenance: Provenance = {
    sourceType: obs.sourceType,
    sourceName: obs.sourceName,
    sourceRecordId: obs.sourceRecordId,
    fetchedAt: obs.fetchedAt.toISOString(),
    observedAt: obs.observedAt.toISOString(),
    expiresAt: obs.expiresAt?.toISOString() ?? null,
    confidence: num(obs.confidence),
    rawPayloadHash: obs.rawPayloadHash,
  };
  // Bay occupancy changes quickly. An observation without a provider expiry must still age out.
  const freshness = obs.observedAt > now ? 'UNKNOWN' : evaluateFreshness(provenance, now, 5 * 60_000);
  // An expired observation must not be presented as current: degrade to UNKNOWN.
  if (freshness === 'EXPIRED' || freshness === 'UNKNOWN') {
    return { state: 'UNKNOWN', availableCount: null, totalCount: obs.totalCount, freshness, provenance };
  }
  return {
    state: obs.state,
    availableCount: obs.availableCount,
    totalCount: obs.totalCount,
    freshness,
    provenance,
  };
}

/**
 * A station as the charging planner sees it (DEC-052): the public DTO facts plus each connector's own
 * source and the station's verification fields, which decide whether connector facts are verified.
 * `connectorTypes` lists every reported type (verified or not); nothing here asserts verification.
 */
export interface CorridorStationRecord {
  id: string;
  name: string;
  networkName: string;
  latitude: number;
  longitude: number;
  connectorTypes: ConnectorType[];
  connectors: { connectorType: ConnectorType; sourceType: ProviderSourceType }[];
  maxPowerKw: number | null;
  availability: StationAvailabilityDto;
  bookingCapability: ChargingStationDto['bookingCapability'];
  provenance: Provenance;
  lastVerifiedAt: string | null;
  expiresAt: string | null;
}

export function toCorridorStation(row: StationRow, now: Date = new Date()): CorridorStationRecord {
  const dto = toStationDto(row, now);
  return {
    id: dto.id,
    name: dto.name,
    networkName: dto.networkName,
    latitude: dto.latitude,
    longitude: dto.longitude,
    connectorTypes: dto.connectorTypes,
    connectors: row.connectors.map((c) => ({ connectorType: c.connectorType as ConnectorType, sourceType: c.sourceType })),
    maxPowerKw: dto.maxPowerKw,
    availability: dto.availability,
    bookingCapability: dto.bookingCapability,
    provenance: dto.provenance,
    lastVerifiedAt: row.lastVerifiedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}

export function toStationDto(row: StationRow, now: Date = new Date()): ChargingStationDto {
  const connectors = row.connectors.map((c) => ({
    id: c.id,
    connectorType: c.connectorType as ConnectorType,
    powerKw: num(c.powerKw),
    tariffPerKwh: num(c.tariffPerKwh),
    quantity: c.quantity,
  }));
  const tariffs = connectors.map((c) => c.tariffPerKwh).filter((t): t is number => t !== null);
  const availability = toAvailabilityDto(row, now);
  const totalReviews = row.reviews.length;

  return {
    id: row.id,
    adminUserId: row.adminUserId,
    name: row.name,
    networkName: row.networkName,
    address: row.address,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    connectors,
    connectorTypes: [...new Set(connectors.map((c) => c.connectorType))],
    maxPowerKw: num(row.maxPowerKw),
    tariffPerKwh: tariffs.length > 0 ? Math.min(...tariffs) : null,
    totalSlots: availability.totalCount,
    availableSlots: availability.availableCount,
    availability,
    bookingCapability: row.bookingCapability,
    status: row.status as StationStatus,
    provenance: {
      sourceType: row.sourceType,
      sourceName: row.sourceName,
      sourceRecordId: row.providerStationId,
      fetchedAt: row.fetchedAt.toISOString(),
      observedAt: row.sourceUpdatedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      confidence: num(row.reliabilityScore),
    },
    // Verification time only; never derived from createdAt / updatedAt / fetchedAt.
    lastVerifiedAt: row.lastVerifiedAt?.toISOString() ?? null,
    averageRating:
      totalReviews > 0 ? Number((row.reviews.reduce((a, r) => a + r.rating, 0) / totalReviews).toFixed(1)) : null,
    totalReviews,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
