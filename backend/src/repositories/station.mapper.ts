import type { Prisma } from '@prisma/client';
import {
  evaluateFreshness,
  type ChargingStationDto,
  type ConnectorType,
  type Provenance,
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

export function toAvailabilityDto(row: StationRow, now: Date): StationAvailabilityDto {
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
  const freshness = evaluateFreshness(provenance, now);
  // An expired observation must not be presented as current: degrade to UNKNOWN.
  if (freshness === 'EXPIRED') {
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
    averageRating:
      totalReviews > 0 ? Number((row.reviews.reduce((a, r) => a + r.rating, 0) / totalReviews).toFixed(1)) : null,
    totalReviews,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
