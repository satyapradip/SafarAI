import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import {
  isReportedAvailable,
  stationRepository,
  toStationDto,
  type NewConnectorInput,
  type StationRow,
} from '../repositories/index.js';
import { socketService } from '../realtime/socket.js';
import {
  StationFilterQuery,
  CreateStationRequest,
  UpdateStationRequest,
  BookSlotRequest,
  ChargingStationDto,
  ChargingSessionDto,
  ConnectorType,
  StationStatus,
  DEFAULT_STATION_SEARCH_RADIUS_KM,
  updateStationSchema,
} from '@safarai/types';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  ConflictError,
  logger,
} from '../middleware/error.middleware.js';

/**
 * Most stations a location search takes from the PostGIS radius query before filters are applied. The
 * radius query itself runs in the database (GiST index); this cap only bounds the id list. When it is
 * reached the farthest stations in the radius are not considered, which is logged.
 */
export const SPATIAL_CANDIDATE_CAP = 2000;

/**
 * Necessary (not sufficient) database condition for "available only": the station has some station-level
 * AVAILABLE observation. The freshest-observation and freshness rule (`isReportedAvailable`) is applied
 * after mapping, so this only narrows the rows loaded.
 */
const MAY_BE_REPORTED_AVAILABLE: Prisma.ChargingStationWhereInput = {
  availabilities: { some: { connectorId: null, state: 'AVAILABLE' } },
};

/** Count simultaneous holds. At a shared timestamp [start, end) releases the bay before reuse. */
function peakHeldSlots(sessions: readonly { slotStartTime: Date; slotEndTime: Date }[]): number {
  const events = sessions.flatMap(({ slotStartTime, slotEndTime }) => {
    const start = slotStartTime.getTime();
    const end = slotEndTime.getTime();
    return start < end ? [{ at: start, change: 1 }, { at: end, change: -1 }] : [];
  });
  events.sort((a, b) => a.at - b.at || a.change - b.change);

  let held = 0;
  let peak = 0;
  for (const { change } of events) {
    held += change;
    peak = Math.max(peak, held);
  }
  return peak;
}

/** The attribute filters of a station query (everything but location), as a database condition. */
function attributeWhere(query: StationFilterQuery): Prisma.ChargingStationWhereInput {
  const { connectorTypes, minPowerKw, maxTariff, status, search } = query;
  const where: Prisma.ChargingStationWhereInput = {};

  if (status) {
    where.status = status;
  }

  if (maxTariff || connectorTypes?.length) {
    // A station's faster or cheaper connector of a different type cannot satisfy these filters.
    where.connectors = {
      some: {
        ...(minPowerKw ? { powerKw: { gte: minPowerKw } } : {}),
        ...(maxTariff ? { tariffPerKwh: { lte: maxTariff } } : {}),
        ...(connectorTypes?.length ? { connectorType: { in: connectorTypes as ConnectorType[] } } : {}),
      },
    };
  } else if (minPowerKw) {
    where.maxPowerKw = { gte: minPowerKw };
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { networkName: { contains: search, mode: 'insensitive' } },
      { address: { contains: search, mode: 'insensitive' } },
    ];
  }

  return where;
}

export class StationService {
  /**
   * Station search (Charging Stations phase). The query schema guarantees a location, a name search, or
   * both.
   * - Location: PostGIS `findWithinRadius` selects stations inside the radius in the database; attribute
   *   filters are a database condition on those ids; the nearest `limit` are loaded. Distance is the
   *   straight-line distance from the search location, not a road distance.
   * - Name only: the database filters and orders by name and applies the limit. No distance.
   * `availableOnly` keeps only fresh, source-reported availability (`isReportedAvailable`).
   */
  public async listStations(query: StationFilterQuery): Promise<ChargingStationDto[]> {
    const { latitude, longitude, availableOnly, limit } = query;
    const where = attributeWhere(query);
    const now = new Date();

    if (latitude === undefined || longitude === undefined) {
      if (!availableOnly) {
        const rows = await stationRepository.findMany(where, { take: limit });
        return rows.map((row) => toStationDto(row, now));
      }
      const rows = await stationRepository.findMany(
        { AND: [where, MAY_BE_REPORTED_AVAILABLE] },
        { take: SPATIAL_CANDIDATE_CAP },
      );
      if (rows.length >= SPATIAL_CANDIDATE_CAP) {
        logger.warn({ cap: SPATIAL_CANDIDATE_CAP }, 'station availability search reached its candidate cap');
      }
      return rows
        .map((row) => toStationDto(row, now))
        .filter((st) => isReportedAvailable(st.availability))
        .slice(0, limit);
    }

    const radiusKm = query.radiusKm ?? DEFAULT_STATION_SEARCH_RADIUS_KM;
    const hits = await stationRepository.findWithinRadius(latitude, longitude, radiusKm * 1000, SPATIAL_CANDIDATE_CAP);
    if (hits.length === 0) return [];
    if (hits.length >= SPATIAL_CANDIDATE_CAP) {
      logger.warn({ radiusKm, cap: SPATIAL_CANDIDATE_CAP }, 'station radius search reached its candidate cap');
    }
    // Keep exact float distances for sorting (avoid inverting sub-meter neighbours) and tie-break by id.
    const rawDistance = new Map<string, number>();
    for (const hit of hits) {
      const meters = Number(hit.distanceMeters);
      if (!Number.isFinite(meters) || meters < 0) continue;
      const prev = rawDistance.get(hit.id);
      if (prev === undefined || meters < prev) rawDistance.set(hit.id, meters);
    }
    if (rawDistance.size === 0) return [];
    const byDistance = (a: string, b: string) => {
      const diff = (rawDistance.get(a) ?? Number.POSITIVE_INFINITY) - (rawDistance.get(b) ?? Number.POSITIVE_INFINITY);
      return diff !== 0 ? diff : a.localeCompare(b);
    };
    const inRadius: Prisma.ChargingStationWhereInput = { AND: [where, { id: { in: [...rawDistance.keys()] } }] };

    const withDistance = (row: StationRow): ChargingStationDto => {
      const dto = toStationDto(row, now);
      const meters = rawDistance.get(dto.id);
      dto.distanceMeters = meters !== undefined ? Math.round(meters) : undefined;
      return dto;
    };

    if (availableOnly) {
      const rows = await stationRepository.findMany({ AND: [inRadius, MAY_BE_REPORTED_AVAILABLE] });
      return rows
        .map(withDistance)
        .filter((st) => isReportedAvailable(st.availability))
        .sort((a, b) => byDistance(a.id, b.id))
        .slice(0, limit);
    }

    const nearestIds = (await stationRepository.findIdsWhere(inRadius)).sort(byDistance).slice(0, limit);
    if (nearestIds.length === 0) return [];
    const rows = await stationRepository.findManyByIds(nearestIds);
    return rows.map(withDistance).sort((a, b) => byDistance(a.id, b.id));
  }

  /**
   * Retrieve a single charging station by ID.
   */
  public async getStationById(id: string): Promise<ChargingStationDto> {
    const st = await stationRepository.findById(id);

    if (!st) {
      throw new NotFoundError('Charging station');
    }

    return toStationDto(st);
  }

  /**
   * Calculate 30-minute interval slot availability grid for a given station and date.
   */
  public async getStationSlotAvailability(
    stationId: string,
    dateString: string
  ): Promise<{
    date: string;
    stationId: string;
    /** null = capacity UNKNOWN; per-slot availability is then UNKNOWN too. */
    totalSlots: number | null;
    slots: Array<{
      startTime: string;
      endTime: string;
      bookedCount: number;
      availableCount: number | null;
      isAvailable: boolean | null;
    }>;
  }> {
    const stationRow = await stationRepository.findById(stationId);

    if (!stationRow) {
      throw new NotFoundError('Charging station');
    }
    const station = toStationDto(stationRow);

    const targetDate = new Date(dateString);
    if (Number.isNaN(targetDate.getTime())) {
      throw new BadRequestError('Invalid date format.');
    }
    // A date identifies the station's calendar day in India, independent of the API host timezone.
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(targetDate);
    const midnight = Date.parse(`${day}T00:00:00+05:30`);
    const startOfDay = new Date(midnight);
    const nextDay = new Date(midnight + 86_400_000);

    // Fetch active bookings for this station on this day
    const activeSessions = await prisma.chargingSession.findMany({
      where: {
        stationId,
        status: { in: ['BOOKED', 'ACTIVE'] },
        slotStartTime: { lt: nextDay },
        slotEndTime: { gt: startOfDay },
      },
      select: {
        slotStartTime: true,
        slotEndTime: true,
      },
    });

    const slots: Array<{
      startTime: string;
      endTime: string;
      bookedCount: number;
      availableCount: number | null;
      isAvailable: boolean | null;
    }> = [];

    // Thirty-six half-hours starting at 06:00 through 23:30 India time.
    for (let minutes = 6 * 60; minutes < 24 * 60; minutes += 30) {
      const slotStart = new Date(midnight + minutes * 60_000);
      const slotEnd = new Date(slotStart.getTime() + 1_800_000);

      // Count overlapping sessions
      const bookedCount = peakHeldSlots(activeSessions.filter(
        (hold) => hold.slotStartTime < slotEnd && hold.slotEndTime > slotStart
      ));

      const availableCount =
        station.totalSlots === null ? null : Math.max(0, station.totalSlots - bookedCount);
      const isAvailable =
        availableCount === null ? null : availableCount > 0 && station.status === 'ACTIVE';

      slots.push({
        startTime: slotStart.toISOString(),
        endTime: slotEnd.toISOString(),
        bookedCount,
        availableCount,
        isAvailable,
      });
    }

    return {
      date: day,
      stationId,
      totalSlots: station.totalSlots,
      slots,
    };
  }

  /**
   * Atomic 30-minute local slot hold, recorded in SafarAI's database with transactional isolation.
   * R1-G3 (D4): this is never a charger reservation. No charging operator is contacted, so the response is
   * `holdKind: 'LOCAL_HOLD'`, `operatorConfirmed: false`.
   */
  public async bookSlot(
    userId: string,
    stationId: string,
    body: BookSlotRequest
  ): Promise<ChargingSessionDto> {
    const { vehicleId, slotStartTime, durationMinutes = 30 } = body;

    const startDateTime = new Date(slotStartTime);
    if (Number.isNaN(startDateTime.getTime()) || (durationMinutes !== 30 && durationMinutes !== 60)) {
      throw new BadRequestError('A valid slot start time and a duration of 30 or 60 minutes are required.');
    }
    const endDateTime = new Date(startDateTime.getTime() + durationMinutes * 60_000);

    if (startDateTime < new Date(Date.now() - 5 * 60 * 1000)) {
      throw new BadRequestError('Cannot book charging slot in the past.');
    }

    // Execute within atomic database transaction
    const session = await prisma.$transaction(async (tx) => {
      // 1. Lock parent station row FOR UPDATE to serialize concurrent bookings and status/capacity changes.
      const locked = await stationRepository.lockForUpdate(stationId, tx);
      if (!locked) {
        throw new NotFoundError('Charging station', stationId);
      }

      const stationRow = await stationRepository.findById(stationId, tx);

      if (!stationRow) {
        throw new NotFoundError('Charging station', stationId);
      }
      const station = toStationDto(stationRow);

      if (station.status !== 'ACTIVE') {
        throw new ConflictError(`Station is currently ${station.status}, so a slot hold cannot be recorded.`);
      }

      // A local booking needs a known capacity; UNKNOWN is never treated as "plenty" or "zero".
      if (station.totalSlots === null) {
        throw new ConflictError(
          'Station capacity is UNKNOWN, so a local booking cannot be recorded. This is not a charger reservation.'
        );
      }

      // 2. Check Vehicle: only the caller's own vehicle can be attached to their booking (R1-E). Another
      // user's vehicle answers 404 like a missing one.
      const vehicle = await tx.vehicle.findFirst({
        where: { id: vehicleId, userId },
      });

      if (!vehicle) {
        throw new NotFoundError('Vehicle');
      }

      // 3. Only the simultaneous occupancy within the requested window consumes capacity.
      const overlappingBookings = await tx.chargingSession.findMany({
        where: {
          stationId,
          status: { in: ['BOOKED', 'ACTIVE'] },
          slotStartTime: { lt: endDateTime },
          slotEndTime: { gt: startDateTime },
        },
        select: { vehicleId: true, slotStartTime: true, slotEndTime: true },
      });

      // A repeated submission for the same vehicle and interval must not consume another bay.
      if (overlappingBookings.some(hold => hold.vehicleId === vehicleId &&
        hold.slotStartTime.getTime() === startDateTime.getTime() && hold.slotEndTime.getTime() === endDateTime.getTime())) {
        throw new ConflictError('A hold already exists for this vehicle and interval. Check your charging holds.');
      }

      if (peakHeldSlots(overlappingBookings) >= station.totalSlots) {
        throw new ConflictError(
          `No slot hold can be recorded between ${startDateTime.toLocaleTimeString()} and ${endDateTime.toLocaleTimeString()}: all ${station.totalSlots} bays already have a SafarAI slot hold. This says nothing about live charger availability.`
        );
      }

      // 4. R1-G3: a hold delivers no energy and charges nothing, so the delivered-energy and cost columns
      // stay null. (Previously a planning estimate was stored there as if it had been delivered.)

      // 5. Create Charging Session
      const createdSession = await tx.chargingSession.create({
        data: {
          stationId,
          userId,
          vehicleId,
          slotStartTime: startDateTime,
          slotEndTime: endDateTime,
          energyDeliveredKwh: null,
          totalCost: null,
          // Kept for compatibility: BOOKED means "slot hold recorded in SafarAI" (see ChargingSessionDto).
          status: 'BOOKED',
        },
        include: {
          station: { select: { name: true } },
          vehicle: { select: { make: true, model: true } },
        },
      });

      return { createdSession, stationStatus: station.status };
    });

    // 6. Realtime: a local booking is not a charger availability observation, so slots stay UNKNOWN.
    try {
      socketService.emitStationOccupancyChanged(stationId, null, session.stationStatus);
    } catch {
      logger.warn('Station update could not be broadcast after hold creation');
    }

    return {
      id: session.createdSession.id,
      stationId: session.createdSession.stationId,
      stationName: session.createdSession.station.name,
      userId: session.createdSession.userId,
      vehicleId: session.createdSession.vehicleId,
      vehicleModel: `${session.createdSession.vehicle.make} ${session.createdSession.vehicle.model}`,
      slotStartTime: session.createdSession.slotStartTime.toISOString(),
      slotEndTime: session.createdSession.slotEndTime.toISOString(),
      energyDeliveredKwh: null,
      totalCost: null,
      status: session.createdSession.status,
      // This request recorded the hold itself, so its origin is known: local, never seen by an operator.
      holdKind: 'LOCAL_HOLD',
      operatorConfirmed: false,
      createdAt: session.createdSession.createdAt.toISOString(),
      updatedAt: session.createdSession.updatedAt.toISOString(),
    };
  }

  /** Cancel an owned local hold before its slot begins. */
  public async cancelBooking(userId: string, bookingId: string): Promise<{ success: boolean; message: string }> {
    await prisma.$transaction(async (tx) => {
      // Take the row lock before sampling the clock, so a request waiting behind another writer
      // cannot use a decision time from before the wait.
      const owned = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM charging_sessions
        WHERE id = ${bookingId}::uuid AND user_id = ${userId}::uuid
        FOR UPDATE
      `;
      if (owned.length === 0) throw new NotFoundError('Booking');

      const decisionNow = await stationRepository.holdDecisionTime(tx);
      const cancelled = await tx.$executeRaw`
        UPDATE charging_sessions
        SET status = 'CANCELLED', updated_at = ${decisionNow}::timestamptz
        WHERE id = ${bookingId}::uuid
          AND user_id = ${userId}::uuid
          AND status = 'BOOKED'
          AND slot_start_time > ${decisionNow}::timestamptz
      `;
      if (cancelled === 1) return;

      const existing = await tx.chargingSession.findFirst({
        where: { id: bookingId, userId },
        select: { status: true },
      });
      if (!existing) throw new NotFoundError('Booking');
      if (existing.status !== 'BOOKED') {
        throw new BadRequestError(`Cannot cancel booking in ${existing.status} state.`);
      }
      throw new BadRequestError('This hold can only be cancelled before its slot starts.');
    });

    try {
      const session = await prisma.chargingSession.findFirst({
        where: { id: bookingId, userId },
        select: { stationId: true, station: { select: { status: true } } },
      });
      if (session) socketService.emitStationOccupancyChanged(session.stationId, null, session.station.status);
    } catch {
      logger.warn('Station update could not be broadcast after hold cancellation');
    }

    return { success: true, message: 'Slot hold cancelled in SafarAI. No charging operator was contacted.' };
  }

  /**
   * List the authenticated user's stored charging-session records (R1-G3).
   * Their origin cannot be established (no origin column; deployed data may hold rows not created by
   * SafarAI), so each is `holdKind: 'UNKNOWN'`, `operatorConfirmed: null`, never asserted to be a local hold
   * or a reservation. Delivered energy and cost are reported only for a COMPLETED session.
   */
  public async getUserBookings(userId: string): Promise<ChargingSessionDto[]> {
    const sessions = await prisma.chargingSession.findMany({
      where: { userId },
      include: {
        station: { select: { name: true } },
        vehicle: { select: { make: true, model: true } },
      },
      orderBy: { slotStartTime: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      stationId: s.stationId,
      stationName: s.station.name,
      userId: s.userId,
      vehicleId: s.vehicleId,
      vehicleModel: `${s.vehicle.make} ${s.vehicle.model}`,
      slotStartTime: s.slotStartTime.toISOString(),
      slotEndTime: s.slotEndTime.toISOString(),
      energyDeliveredKwh:
        s.status === 'COMPLETED' && s.energyDeliveredKwh !== null ? Number(s.energyDeliveredKwh) : null,
      totalCost: s.status === 'COMPLETED' && s.totalCost !== null ? Number(s.totalCost) : null,
      status: s.status,
      holdKind: 'UNKNOWN' as const,
      operatorConfirmed: null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  // --- Station Admin / CPO Management Operations ---

  private static readonly ADMIN_SOURCE = {
    sourceType: 'USER_REPORTED' as const,
    sourceName: 'station-admin-portal',
  };

  private static buildConnectors(
    connectorTypes: ConnectorType[],
    maxPowerKw: number | null | undefined,
    tariffPerKwh: number | null | undefined
  ): NewConnectorInput[] {
    return connectorTypes.map((connectorType) => ({
      connectorType,
      powerKw: maxPowerKw ?? null,
      tariffPerKwh: tariffPerKwh ?? null,
    }));
  }

  public async getAdminStations(adminUserId: string): Promise<ChargingStationDto[]> {
    const stations = await stationRepository.findByAdmin(adminUserId);
    const now = new Date();
    return stations.map((st) => toStationDto(st, now));
  }

  public async createStation(
    adminUserId: string,
    data: CreateStationRequest
  ): Promise<ChargingStationDto> {
    const station = await stationRepository.create({
      adminUserId,
      name: data.name,
      networkName: data.networkName,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      maxPowerKw: data.maxPowerKw,
      status: (data.status as StationStatus) || 'ACTIVE',
      ...StationService.ADMIN_SOURCE,
      connectors: StationService.buildConnectors(
        data.connectorTypes as ConnectorType[],
        data.maxPowerKw,
        data.tariffPerKwh
      ),
      reportedTotalSlots: data.totalSlots,
    });

    return toStationDto(station);
  }

  public async updateStation(
    adminUserId: string,
    stationId: string,
    data: UpdateStationRequest
  ): Promise<ChargingStationDto> {
    const capacity = updateStationSchema.shape.totalSlots.safeParse(data.totalSlots);
    if (!capacity.success) {
      throw new BadRequestError('Station capacity must be a positive whole number within the supported range.');
    }
    const totalSlots = capacity.data;

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await stationRepository.lockForUpdate(stationId, tx);
      if (!locked) {
        throw new NotFoundError('Charging station', stationId);
      }

      const existing = await stationRepository.findById(stationId, tx);

      if (!existing) {
        throw new NotFoundError('Charging station', stationId);
      }

      if (existing.adminUserId !== adminUserId) {
        throw new ForbiddenError('Unauthorized to modify this charging station.');
      }

      const current = toStationDto(existing);

      // A newly known capacity can also conflict with existing holds. Check before any writes.
      if (totalSlots !== undefined && (current.totalSlots === null || totalSlots < current.totalSlots)) {
        const holds = await tx.chargingSession.findMany({
          where: {
            stationId,
            status: { in: ['BOOKED', 'ACTIVE'] },
            slotEndTime: { gt: new Date() },
          },
          select: { slotStartTime: true, slotEndTime: true },
        });
        const peak = peakHeldSlots(holds);
        if (peak > totalSlots) {
          throw new ConflictError(
            `Station capacity cannot be set to ${totalSlots}: existing SafarAI holds require ${peak} bays at the same time.`
          );
        }
      }

      await stationRepository.update(
        stationId,
        {
          name: data.name,
          networkName: data.networkName,
          address: data.address,
          latitude: data.latitude,
          longitude: data.longitude,
          maxPowerKw: data.maxPowerKw,
          status: data.status as StationStatus | undefined,
        },
        tx
      );

      if (
        data.connectorTypes !== undefined ||
        data.tariffPerKwh !== undefined ||
        data.maxPowerKw !== undefined
      ) {
        await stationRepository.replaceConnectors(
          stationId,
          StationService.buildConnectors(
            (data.connectorTypes as ConnectorType[] | undefined) ?? current.connectorTypes,
            data.maxPowerKw ?? current.maxPowerKw,
            data.tariffPerKwh ?? current.tariffPerKwh
          ),
          StationService.ADMIN_SOURCE,
          tx
        );
      }

      if (totalSlots !== undefined) {
        const now = new Date();
        await stationRepository.appendAvailability(
          {
            stationId,
            state: 'UNKNOWN',
            totalCount: totalSlots,
            ...StationService.ADMIN_SOURCE,
            fetchedAt: now,
            observedAt: now,
          },
          tx
        );
      }

      const updatedRow = await stationRepository.findById(stationId, tx);
      return toStationDto(updatedRow!);
    });

    // Emit live update (availableSlots stays null/UNKNOWN unless an observation says otherwise)
    socketService.emitStationOccupancyChanged(stationId, updated.availableSlots, updated.status);

    return updated;
  }

  public async updateStationStatus(
    adminUserId: string,
    stationId: string,
    status: StationStatus
  ): Promise<ChargingStationDto> {
    const updated = await prisma.$transaction(async (tx) => {
      const locked = await stationRepository.lockForUpdate(stationId, tx);
      if (!locked) {
        throw new NotFoundError('Charging station', stationId);
      }

      const existing = await stationRepository.findById(stationId, tx);

      if (!existing) {
        throw new NotFoundError('Charging station', stationId);
      }

      if (existing.adminUserId !== adminUserId) {
        throw new ForbiddenError('Unauthorized to modify this charging station.');
      }

      return toStationDto(await stationRepository.update(stationId, { status }, tx));
    });

    socketService.emitStationOccupancyChanged(stationId, updated.availableSlots, updated.status);

    return updated;
  }
}

export const stationService = new StationService();
