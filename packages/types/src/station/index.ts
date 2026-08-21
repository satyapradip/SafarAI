import { z } from 'zod';
import {
  ConnectorType,
  StationStatus,
  SessionStatus,
  connectorTypeSchema,
  stationStatusSchema,
} from '../enums.js';

export interface ChargingStationDto {
  id: string;
  adminUserId?: string | null;
  name: string;
  networkName: string;
  address: string;
  latitude: number;
  longitude: number;
  connectorTypes: ConnectorType[];
  maxPowerKw: number;
  tariffPerKwh: number;
  totalSlots: number;
  availableSlots: number;
  status: StationStatus;
  distanceMeters?: number;
  averageRating?: number;
  totalReviews?: number;
  createdAt: string;
  updatedAt: string;
}

export const stationFilterQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().positive().max(500).default(25),
  connectorTypes: z
    .union([connectorTypeSchema, z.array(connectorTypeSchema)])
    .transform((val) => (Array.isArray(val) ? val : [val]))
    .optional(),
  minPowerKw: z.coerce.number().positive().optional(),
  maxTariff: z.coerce.number().positive().optional(),
  status: stationStatusSchema.optional(),
  availableOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().optional(),
});

export type StationFilterQuery = z.infer<typeof stationFilterQuerySchema>;

export const createStationSchema = z.object({
  name: z.string().min(3).max(150),
  networkName: z.string().min(2).max(100),
  address: z.string().min(5),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  connectorTypes: z.array(connectorTypeSchema).min(1),
  maxPowerKw: z.number().positive(),
  tariffPerKwh: z.number().positive(),
  totalSlots: z.number().int().positive(),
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

export interface ChargingSessionDto {
  id: string;
  stationId: string;
  stationName: string;
  userId: string;
  vehicleId: string;
  vehicleModel: string;
  slotStartTime: string;
  slotEndTime: string;
  energyDeliveredKwh?: number | null;
  totalCost?: number | null;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
}
