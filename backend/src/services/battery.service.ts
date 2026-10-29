import type { Vehicle } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { config } from '../config/index.js';
import { SohEstimator } from '../domain/prediction/soh-estimator.js';
import {
  BatteryHealthResponse,
  BatteryLogIngestRequest,
  BatteryHealthLogDto,
  FleetBatteryMatrixDto,
  FleetBatteryStatusTier,
  FleetBatteryVehicleDto,
} from '@safarai/types';
import { NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';
import { findManagedFleetId, vehicleService, type VehicleActor } from './vehicle.service.js';

/** Fleet classification limits (unchanged from the previous matrix). */
export const FLEET_SOH_ATTENTION_BELOW = 85.0;
export const FLEET_SOH_MODERATE_BELOW = 92.0;
export const FLEET_TEMP_ALERT_ABOVE_C = 35.0;
export const FLEET_FAST_CHARGE_ALERT_ABOVE_PERCENT = 40;

/** The fields of a battery log the fleet matrix reads. */
export interface FleetLogFacts {
  sohPercent: number;
  fastChargeCount: number;
  totalChargeCycles: number;
  avgTemperatureC: number;
  recordedAt: Date;
}

/**
 * Fleet battery facts for one vehicle from its latest battery log (R1-G2). Nothing is assumed: without a log
 * every figure is null and the status is UNKNOWN (previously 98 % SOH, 50 cycles, 10 fast charges, 28 °C and
 * OPTIMAL). The fast-charge ratio needs a positive cycle count and no more fast charges than cycles (the
 * counts default to 0 in the database, so 0 cycles cannot be told apart from "not reported").
 * The thermal alert is true when a recorded value breaches a limit, false only when every input is known and
 * within limits, and null otherwise. OPTIMAL requires a known, non-alerting thermal state.
 */
export function classifyFleetVehicle(log: FleetLogFacts | null): Pick<
  FleetBatteryVehicleDto,
  'currentSohPercent' | 'fastChargeRatioPercent' | 'avgOperatingTempC' | 'thermalStressAlert' | 'statusTier' | 'measuredAt'
> {
  if (!log) {
    return {
      currentSohPercent: null,
      fastChargeRatioPercent: null,
      avgOperatingTempC: null,
      thermalStressAlert: null,
      statusTier: 'UNKNOWN',
      measuredAt: null,
    };
  }

  const soh = log.sohPercent;
  const temp = log.avgTemperatureC;
  const ratio =
    log.totalChargeCycles > 0 && log.fastChargeCount >= 0 && log.fastChargeCount <= log.totalChargeCycles
      ? Math.round((log.fastChargeCount / log.totalChargeCycles) * 100)
      : null;

  const breach = temp > FLEET_TEMP_ALERT_ABOVE_C || (ratio !== null && ratio > FLEET_FAST_CHARGE_ALERT_ABOVE_PERCENT);
  const thermalStressAlert: boolean | null = breach ? true : ratio === null ? null : false;

  let statusTier: FleetBatteryStatusTier;
  if (soh < FLEET_SOH_ATTENTION_BELOW || thermalStressAlert === true) {
    statusTier = 'ATTENTION_REQUIRED';
  } else if (soh < FLEET_SOH_MODERATE_BELOW) {
    statusTier = 'MODERATE_DEGRADATION';
  } else {
    // A healthy SOH with an unknown thermal state is not enough evidence for OPTIMAL.
    statusTier = thermalStressAlert === false ? 'OPTIMAL' : 'UNKNOWN';
  }

  return {
    currentSohPercent: soh,
    fastChargeRatioPercent: ratio,
    avgOperatingTempC: temp,
    thermalStressAlert,
    statusTier,
    measuredAt: log.recordedAt.toISOString(),
  };
}

/** Worst measured SOH first; unknown SOH last; ties by vehicle id, so the order is deterministic. */
export function compareFleetVehicles(a: FleetBatteryVehicleDto, b: FleetBatteryVehicleDto): number {
  if (a.currentSohPercent === null && b.currentSohPercent === null) return a.vehicleId.localeCompare(b.vehicleId);
  if (a.currentSohPercent === null) return 1;
  if (b.currentSohPercent === null) return -1;
  return a.currentSohPercent - b.currentSohPercent || a.vehicleId.localeCompare(b.vehicleId);
}

const batteryDataUnavailable = () =>
  new ServiceUnavailableError('BATTERY_DATA_UNAVAILABLE', 'Battery data is temporarily unavailable');

export class BatteryService {
  /**
   * Retrieves battery health analysis and SOH forecast for a vehicle the caller may read (R1): the owner,
   * or the manager of the vehicle's fleet. Any other vehicle answers 404 exactly like a missing one.
   */
  public async getVehicleBatteryHealth(vehicleId: string, actor: VehicleActor): Promise<BatteryHealthResponse> {
    const vehicle = await vehicleService.getAccessibleVehicle(vehicleId, actor, 'READ');
    return this.healthFor(vehicle);
  }

  /**
   * Battery health from the vehicle's recorded logs only. With no logs the estimator reports the health
   * as unknown; nothing is invented here.
   */
  private async healthFor(vehicle: Pick<Vehicle, 'id' | 'batteryCapacityKwh'>): Promise<BatteryHealthResponse> {
    let logs;
    try {
      logs = await prisma.batteryHealthLog.findMany({
        where: { vehicleId: vehicle.id },
        orderBy: { recordedAt: 'asc' },
      });
    } catch {
      throw batteryDataUnavailable();
    }

    const logsDto: BatteryHealthLogDto[] = logs.map((log) => ({
      id: log.id,
      vehicleId: log.vehicleId,
      sohPercent: Number(log.sohPercent),
      fastChargeCount: log.fastChargeCount,
      totalChargeCycles: log.totalChargeCycles,
      avgTemperatureC: Number(log.avgTemperatureC),
      highTempExposureHrs: Number(log.highTempExposureHrs),
      recordedAt: log.recordedAt.toISOString(),
    }));

    return SohEstimator.estimate({
      vehicleId: vehicle.id,
      nominalCapacityKwh: Number(vehicle.batteryCapacityKwh),
      logs: logsDto,
    });
  }

  /**
   * Retrieves the battery health for the user's own primary (oldest) vehicle. A user without a vehicle
   * gets 404; no other user's vehicle is ever substituted (R1: the previous code fell back to the first
   * stored vehicle of any user).
   */
  public async getPrimaryVehicleHealth(userId: string): Promise<BatteryHealthResponse> {
    let vehicle;
    try {
      vehicle = await prisma.vehicle.findFirst({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });
    } catch {
      throw new ServiceUnavailableError('VEHICLES_UNAVAILABLE', 'Vehicle data is temporarily unavailable');
    }

    if (!vehicle) {
      throw new NotFoundError('Vehicle');
    }

    return this.healthFor(vehicle);
  }

  /**
   * Ingests a new telemetry log from the vehicle BMS or OBD-II reader. Owner only (R1): a fleet manager
   * may read a fleet vehicle's health but not write its telemetry.
   */
  public async ingestBatteryLog(
    vehicleId: string,
    actor: VehicleActor,
    data: BatteryLogIngestRequest
  ): Promise<BatteryHealthResponse> {
    const vehicle = await vehicleService.getAccessibleVehicle(vehicleId, actor, 'WRITE');

    await prisma.batteryHealthLog.create({
      data: {
        vehicleId: vehicle.id,
        sohPercent: data.sohPercent,
        fastChargeCount: data.fastChargeCount,
        totalChargeCycles: data.totalChargeCycles,
        avgTemperatureC: data.avgTemperatureC,
        highTempExposureHrs: data.highTempExposureHrs,
      },
    });

    // Update usable capacity on vehicle
    const updatedUsable = Number(
      (Number(vehicle.batteryCapacityKwh) * (data.sohPercent / 100) * config.USABLE_CAPACITY_FRACTION).toFixed(2)
    );

    await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: {
        usableCapacityKwh: updatedUsable,
      },
    });

    return this.healthFor(vehicle);
  }

  /**
   * Aggregates and ranks all vehicles in a fleet by SOH percentage. Only the manager of that fleet, as
   * confirmed by the database, may read it (R1); any other fleet answers 404.
   * R1-G2: every figure comes from recorded battery logs; vehicles without one are UNKNOWN and are excluded
   * from the average and the high-risk count. An empty or unmeasured fleet has no average (null).
   */
  public async getFleetBatteryMatrix(fleetId: string, actor: VehicleActor): Promise<FleetBatteryMatrixDto> {
    const managedFleetId = await findManagedFleetId(actor);
    if (!managedFleetId || managedFleetId !== fleetId) {
      throw new NotFoundError('Fleet');
    }

    let vehicles;
    try {
      vehicles = await prisma.vehicle.findMany({
        where: { fleetId },
        include: {
          batteryHealthLogs: {
            orderBy: { recordedAt: 'desc' },
            take: 1,
          },
        },
      });
    } catch {
      throw batteryDataUnavailable();
    }

    const rows: FleetBatteryVehicleDto[] = vehicles.map((v) => {
      const latestLog = v.batteryHealthLogs[0];
      return {
        vehicleId: v.id,
        make: v.make,
        model: v.model,
        year: v.year,
        odometerKm: Number(v.odometerKm),
        ...classifyFleetVehicle(
          latestLog
            ? {
                sohPercent: Number(latestLog.sohPercent),
                fastChargeCount: latestLog.fastChargeCount,
                totalChargeCycles: latestLog.totalChargeCycles,
                avgTemperatureC: Number(latestLog.avgTemperatureC),
                recordedAt: latestLog.recordedAt,
              }
            : null
        ),
      };
    });

    const measured = rows.filter((r): r is FleetBatteryVehicleDto & { currentSohPercent: number } => r.currentSohPercent !== null);
    const avgFleetSohPercent =
      measured.length > 0
        ? Number((measured.reduce((sum, r) => sum + r.currentSohPercent, 0) / measured.length).toFixed(1))
        : null;

    return {
      fleetId,
      totalVehicles: rows.length,
      measuredVehiclesCount: measured.length,
      avgFleetSohPercent,
      highRiskVehiclesCount: rows.filter((r) => r.statusTier === 'ATTENTION_REQUIRED').length,
      vehicles: [...rows].sort(compareFleetVehicles),
    };
  }
}

export const batteryService = new BatteryService();
