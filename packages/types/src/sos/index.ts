import { z } from 'zod';
import { SosIssueType, SosStatus, sosIssueTypeSchema, sosStatusSchema } from '../enums.js';

export const createSosRequestSchema = z.object({
  vehicleId: z.string().uuid(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  locationAddress: z.string().min(3),
  issueType: sosIssueTypeSchema,
  notes: z.string().max(1000).optional(),
});

export type CreateSosRequest = z.infer<typeof createSosRequestSchema>;

export const updateSosStatusSchema = z.object({
  status: sosStatusSchema,
  resolutionNotes: z.string().max(1000).optional(),
});

export type UpdateSosStatusRequest = z.infer<typeof updateSosStatusSchema>;

export interface SosRequestDto {
  id: string;
  userId: string;
  driverName: string;
  driverPhone?: string | null;
  vehicleId: string;
  vehicleModel: string;
  batterySocPercent?: number | null;
  assignedSupportStaffId?: string | null;
  assignedStaffName?: string | null;
  latitude: number;
  longitude: number;
  locationAddress: string;
  issueType: SosIssueType;
  notes?: string | null;
  status: SosStatus;
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}
