import { TripStatusEnum, type TripStatus } from '../enums.js';

/**
 * Trip state machine, exactly as defined in ARCHITECTURE §37. Pure data + functions: no I/O, no side effects.
 *
 *   DRAFT -> PLANNING -> PLANNED -> ACTIVE <-> PAUSED
 *   PLANNING -> DRAFT
 *   ACTIVE -> COMPLETED
 *   DRAFT | PLANNED | PAUSED -> CANCELLED
 *
 * COMPLETED and CANCELLED are terminal. Any transition not listed here (including a status to itself) is rejected.
 */
const S = TripStatusEnum;

export const TRIP_STATUS_TRANSITIONS: Readonly<Record<TripStatus, readonly TripStatus[]>> = {
  [S.DRAFT]: [S.PLANNING, S.CANCELLED],
  [S.PLANNING]: [S.PLANNED, S.DRAFT],
  [S.PLANNED]: [S.ACTIVE, S.CANCELLED],
  [S.ACTIVE]: [S.PAUSED, S.COMPLETED],
  [S.PAUSED]: [S.ACTIVE, S.CANCELLED],
  [S.COMPLETED]: [],
  [S.CANCELLED]: [],
};

export function canTransitionTripStatus(from: TripStatus, to: TripStatus): boolean {
  return TRIP_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function allowedTripStatusTransitions(from: TripStatus): readonly TripStatus[] {
  return TRIP_STATUS_TRANSITIONS[from] ?? [];
}

export function isTerminalTripStatus(status: TripStatus): boolean {
  return allowedTripStatusTransitions(status).length === 0;
}
