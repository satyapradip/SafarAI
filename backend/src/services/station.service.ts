import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import {
  isReportedAvailable,
  stationRepository,
  toStationDto,
  type NewConnectorInput,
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
} from '@safarai/types';
import {
  NotFoundError,
  BadRequestError,
  ForbiddenError,
  ConflictError,
} from '../middleware/error.middleware.js';

// Haversine distance in meters between two lat/lng points
function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export class StationService {
  /**
   * Search and filter charging stations with spatial radius calculation.
   */
  public async listStations(query: StationFilterQuery): Promise<ChargingStationDto[]> {
    const {
      latitude,
      longitude,
      radiusKm = 50,
      connectorTypes,
      minPowerKw,
      maxTariff,
      status,
      availableOnly,
      search,
    } = query;

    const where: Prisma.ChargingStationWhereInput = {};

    if (status) {
      where.status = status;
    }

    if (minPowerKw) {
      where.maxPowerKw = { gte: minPowerKw };
    }

    if (maxTariff) {
      where.connectors = { some: { tariffPerKwh: { lte: maxTariff } } };
    }

    if (connectorTypes && connectorTypes.length > 0) {
      where.connectors = {
        some: {
          ...(maxTariff ? { tariffPerKwh: { lte: maxTariff } } : {}),
          connectorType: { in: connectorTypes as ConnectorType[] },
        },
      };
    }

    if (search && search.trim().length > 0) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { networkName: { contains: q, mode: 'insensitive' } },
        { address: { contains: q, mode: 'insensitive' } },
      ];
    }

    const stations = await stationRepository.findMany(where);
    const now = new Date();

    let stationDtos: ChargingStationDto[] = stations.map((st) => {
      const dto = toStationDto(st, now);
      if (latitude !== undefined && longitude !== undefined) {
        dto.distanceMeters = calculateDistanceMeters(latitude, longitude, dto.latitude, dto.longitude);
      }
      return dto;
    });

    // Only fresh, reported availability satisfies an "available only" filter; a free count alone (for
    // example on an UNKNOWN or stale observation) never does.
    if (availableOnly) {
      stationDtos = stationDtos.filter((st) => isReportedAvailable(st.availability));
    }

    // Apply radius filtering and sort by distance if coordinates provided
    if (latitude !== undefined && longitude !== undefined) {
      const maxDistanceMeters = radiusKm * 1000;
      return stationDtos
        .filter((st) => st.distanceMeters !== undefined && st.distanceMeters <= maxDistanceMeters)
        .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
    }

    return stationDtos;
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
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Fetch active bookings for this station on this day
    const activeSessions = await prisma.chargingSession.findMany({
      where: {
        stationId,
        status: { in: ['BOOKED', 'ACTIVE'] },
        slotStartTime: { lte: endOfDay },
        slotEndTime: { gte: startOfDay },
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

    // Generate 30-minute time intervals between 06:00 and 23:30 (35 slots)
    for (let hour = 6; hour < 24; hour++) {
      for (const minute of [0, 30]) {
        const slotStart = new Date(startOfDay);
        slotStart.setHours(hour, minute, 0, 0);

        const slotEnd = new Date(slotStart);
        slotEnd.setMinutes(slotEnd.getMinutes() + 30);

        // Count overlapping sessions
        const bookedCount = activeSessions.filter(
          (s) => s.slotStartTime < slotEnd && s.slotEndTime > slotStart
        ).length;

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
    }

    return {
      date: startOfDay.toISOString().split('T')[0],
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
    const endDateTime = new Date(startDateTime);
    endDateTime.setMinutes(endDateTime.getMinutes() + durationMinutes);

    if (startDateTime < new Date(Date.now() - 5 * 60 * 1000)) {
      throw new BadRequestError('Cannot book charging slot in the past.');
    }

    // Execute within atomic database transaction
    const session = await prisma.$transaction(async (tx) => {
      // 1. Check Station
      const stationRow = await stationRepository.findById(stationId);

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

      // 3. Concurrency Lock: Count active overlapping bookings
      const overlappingBookingsCount = await tx.chargingSession.count({
        where: {
          stationId,
          status: { in: ['BOOKED', 'ACTIVE'] },
          slotStartTime: { lt: endDateTime },
          slotEndTime: { gt: startDateTime },
        },
      });

      if (overlappingBookingsCount >= station.totalSlots) {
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
    socketService.emitStationOccupancyChanged(stationId, null, session.stationStatus);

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

  /**
   * Cancel an active booking and free up the charging bay.
   */
  public async cancelBooking(userId: string, bookingId: string): Promise<{ success: boolean; message: string }> {
    const session = await prisma.chargingSession.findUnique({
      where: { id: bookingId },
      include: { station: true },
    });

    // Another user's booking answers 404 exactly like a missing one (R1-E), so booking ids cannot be probed.
    if (!session || session.userId !== userId) {
      throw new NotFoundError('Booking');
    }

    if (session.status !== 'BOOKED') {
      throw new BadRequestError(`Cannot cancel booking in ${session.status} state.`);
    }

    await prisma.chargingSession.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });

    // Local booking cancelled; charger availability is only changed by availability observations.
    const station = await prisma.chargingStation.findUnique({
      where: { id: session.stationId },
      select: { status: true },
    });
    socketService.emitStationOccupancyChanged(session.stationId, null, station?.status ?? session.station.status);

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
    const existing = await stationRepository.findById(stationId);

    if (!existing) {
      throw new NotFoundError('Charging station', stationId);
    }

    if (existing.adminUserId && existing.adminUserId !== adminUserId) {
      throw new ForbiddenError('Unauthorized to modify this charging station.');
    }

    const current = toStationDto(existing);

    await stationRepository.update(stationId, {
      name: data.name,
      networkName: data.networkName,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      maxPowerKw: data.maxPowerKw,
      status: data.status as StationStatus | undefined,
    });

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
        StationService.ADMIN_SOURCE
      );
    }

    if (data.totalSlots !== undefined) {
      const now = new Date();
      await stationRepository.appendAvailability({
        stationId,
        state: 'UNKNOWN',
        totalCount: data.totalSlots,
        ...StationService.ADMIN_SOURCE,
        fetchedAt: now,
        observedAt: now,
      });
    }

    const updatedRow = await stationRepository.findById(stationId);
    const updated = toStationDto(updatedRow!);

    // Emit live update (availableSlots stays null/UNKNOWN unless an observation says otherwise)
    socketService.emitStationOccupancyChanged(stationId, updated.availableSlots, updated.status);

    return updated;
  }

  public async updateStationStatus(
    adminUserId: string,
    stationId: string,
    status: StationStatus
  ): Promise<ChargingStationDto> {
    const existing = await stationRepository.findById(stationId);

    if (!existing) {
      throw new NotFoundError('Charging station', stationId);
    }

    if (existing.adminUserId && existing.adminUserId !== adminUserId) {
      throw new ForbiddenError('Unauthorized to modify this charging station.');
    }

    const updated = toStationDto(await stationRepository.update(stationId, { status }));

    socketService.emitStationOccupancyChanged(stationId, updated.availableSlots, updated.status);

    return updated;
  }
}

export const stationService = new StationService();
