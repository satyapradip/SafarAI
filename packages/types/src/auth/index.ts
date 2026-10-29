import { z } from 'zod';
import { UserRole } from '../enums.js';

/**
 * Public self-registration (R1-D). It always creates a TRAVELER account: a client can never choose a role,
 * a fleet or any other privilege. `role` is accepted only as the literal 'TRAVELER' (the registration page
 * sends it) and is ignored by the server; any other role, a `fleetId` or any unknown field is rejected
 * (400). Privileged roles have no public provisioning path.
 */
export const registerRequestSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  role: z.literal('TRAVELER').optional(),
  phoneNumber: z.string().optional(),
}).strict();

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
