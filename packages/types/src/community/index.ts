import { z } from 'zod';

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(5).max(1000),
  faultReported: z.boolean().default(false),
  faultDetails: z.string().max(1000).optional(),
});

export type CreateReviewRequest = z.infer<typeof createReviewSchema>;

export interface StationReviewDto {
  id: string;
  stationId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  faultReported: boolean;
  faultDetails?: string | null;
  createdAt: string;
}
