import { z } from 'zod';
import { userRoleSchema, UserRole } from '../enums.js';

export const registerRequestSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  role: userRoleSchema.default('TRAVELER'),
  phoneNumber: z.string().optional(),
  fleetId: z.string().uuid().optional(),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phoneNumber?: string | null;
  fleetId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: UserDto;
  accessToken: string;
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  fleetId?: string | null;
  jti?: string;
  iat?: number;
  exp?: number;
}
