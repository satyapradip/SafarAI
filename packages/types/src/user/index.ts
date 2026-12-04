import { z } from 'zod';
import { userRoleSchema } from '../enums.js';

export const userSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  email: z.string().email(),
  role: userRoleSchema,
  phoneNumber: z.string().nullable().optional(),
  fleetId: z.string().uuid().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const sessionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  createdAt: z.string().datetime(),
  lastUsedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime(),
  revokedAt: z.string().datetime().nullable(),
});
export type SessionRecord = z.infer<typeof sessionSchema>;

export const updateProfileSchema = z.object({ name: z.string().trim().min(1).max(100) }).strict();
export type UpdateProfileRequest = z.infer<typeof updateProfileSchema>;

export interface AccountPrivacyDto {
  deletionRequestedAt: string | null;
}
