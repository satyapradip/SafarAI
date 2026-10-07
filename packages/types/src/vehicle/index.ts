import { z } from 'zod';
import { connectorTypeSchema } from '../enums.js';

export const vehicleSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  fleetId: z.string().uuid().nullable().optional(),
  make: z.string().min(1).max(50),
  model: z.string().min(1).max(50),
  year: z.number().int().min(1990).max(2100),
  batteryCapacityKwh: z.number().positive(),
  usableCapacityKwh: z.number().nonnegative(),
  currentSocPercent: z.number().min(0).max(100),
  preferredConnector: connectorTypeSchema,
  baseConsumptionKwhKm: z.number().positive(),
  odometerKm: z.number().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Vehicle = z.infer<typeof vehicleSchema>;
