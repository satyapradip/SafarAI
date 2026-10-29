import { describe, it, expect } from 'vitest';
import { TripStatus as PrismaTripStatus } from '@prisma/client';
import { TripStatusEnum } from '@safarai/types';

describe('TripStatus contract', () => {
  it('Prisma enum and shared @safarai/types enum have identical values', () => {
    expect(Object.values(PrismaTripStatus).sort()).toEqual(Object.values(TripStatusEnum).sort());
  });
});
