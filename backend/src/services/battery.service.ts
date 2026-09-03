import { prisma } from '../db/prisma.js';
import { SohEstimator } from '../domain/prediction/soh-estimator.js';
import {
  BatteryHealthResponse,
  BatteryLogIngestRequest,
  BatteryHealthLogDto,
} from '@safarai/types';
import { NotFoundError } from '../middleware/error.middleware.js';

export class BatteryService {
  /**
   * Retrieves battery health analysis and SOH forecast for a vehicle.
   */
  public async getVehicleBatteryHealth(vehicleId: string): Promise<BatteryHealthResponse> {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      include: {
        batteryHealthLogs: {
          orderBy: { recordedAt: 'asc' },
        },
      },
    });

    if (!vehicle) {
      throw new NotFoundError('Vehicle', vehicleId);
    }

    const logsDto: BatteryHealthLogDto[] = vehicle.batteryHealthLogs.map((log) => ({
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
   * Retrieves the battery health for the user's primary vehicle.
   */
  public async getPrimaryVehicleHealth(userId: string): Promise<BatteryHealthResponse> {
    const vehicle = await prisma.vehicle.findFirst({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    if (!vehicle) {
      // Fallback to demo vehicle
      const demoVehicle = await prisma.vehicle.findFirst({
        orderBy: { createdAt: 'asc' },
      });

      if (!demoVehicle) {
        throw new NotFoundError('Vehicle');
      }

      return this.getVehicleBatteryHealth(demoVehicle.id);
    }

    return this.getVehicleBatteryHealth(vehicle.id);
  }

  /**
   * Ingests a new telemetry log from the vehicle BMS or OBD-II reader.
   */
  public async ingestBatteryLog(
    vehicleId: string,
    data: BatteryLogIngestRequest
  ): Promise<BatteryHealthResponse> {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
    });

    if (!vehicle) {
      throw new NotFoundError('Vehicle', vehicleId);
    }

    await prisma.batteryHealthLog.create({
      data: {
        vehicleId,
        sohPercent: data.sohPercent,
        fastChargeCount: data.fastChargeCount,
        totalChargeCycles: data.totalChargeCycles,
        avgTemperatureC: data.avgTemperatureC,
        highTempExposureHrs: data.highTempExposureHrs,
      },
    });

    // Update usable capacity on vehicle
    const updatedUsable = Number(
      (Number(vehicle.batteryCapacityKwh) * (data.sohPercent / 100) * 0.92).toFixed(2)
    );

    await prisma.vehicle.update({
      where: { id: vehicleId },
      data: {
        usableCapacityKwh: updatedUsable,
      },
    });

    return this.getVehicleBatteryHealth(vehicleId);
  }

  /**
   * Aggregates and ranks all vehicles in a fleet by SOH percentage.
   */
  public async getFleetBatteryMatrix(fleetId: string): Promise<{
    fleetId: string;
    totalVehicles: number;
    avgFleetSohPercent: number;
    highRiskVehiclesCount: number;
    vehicles: Array<{
      vehicleId: string;
      make: string;
      model: string;
      year: number;
      odometerKm: number;
      currentSohPercent: number;
      fastChargeRatioPercent: number;
      avgOperatingTempC: number;
      thermalStressAlert: boolean;
      statusTier: 'OPTIMAL' | 'MODERATE_DEGRADATION' | 'ATTENTION_REQUIRED';
    }>;
  }> {
    const vehicles = await prisma.vehicle.findMany({
      where: { fleetId },
      include: {
        batteryHealthLogs: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
    });

    let totalSohSum = 0;
    let highRiskCount = 0;

    const vehicleRows = vehicles.map((v) => {
      const latestLog = v.batteryHealthLogs[0];
      const soh = latestLog ? Number(latestLog.sohPercent) : 98.0;
      const cycles = latestLog ? latestLog.totalChargeCycles : 50;
      const fastCount = latestLog ? latestLog.fastChargeCount : 10;
      const temp = latestLog ? Number(latestLog.avgTemperatureC) : 28.0;

      const fastChargeRatio = cycles > 0 ? Math.round((fastCount / cycles) * 100) : 0;
      const thermalStressAlert = temp > 35.0 || fastChargeRatio > 40;

      let statusTier: 'OPTIMAL' | 'MODERATE_DEGRADATION' | 'ATTENTION_REQUIRED' = 'OPTIMAL';
      if (soh < 85.0 || thermalStressAlert) {
        statusTier = 'ATTENTION_REQUIRED';
        highRiskCount++;
      } else if (soh < 92.0) {
        statusTier = 'MODERATE_DEGRADATION';
      }

      totalSohSum += soh;

      return {
        vehicleId: v.id,
        make: v.make,
        model: v.model,
        year: v.year,
        odometerKm: Number(v.odometerKm),
        currentSohPercent: soh,
        fastChargeRatioPercent: fastChargeRatio,
        avgOperatingTempC: temp,
        thermalStressAlert,
        statusTier,
      };
    });

    const avgFleetSoh =
      vehicles.length > 0 ? Number((totalSohSum / vehicles.length).toFixed(1)) : 98.0;

    return {
      fleetId,
      totalVehicles: vehicles.length,
      avgFleetSohPercent: avgFleetSoh,
      highRiskVehiclesCount: highRiskCount,
      vehicles: vehicleRows.sort((a, b) => a.currentSohPercent - b.currentSohPercent),
    };
  }
}

export const batteryService = new BatteryService();
