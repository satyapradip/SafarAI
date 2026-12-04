import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import type { StationRow } from '../repositories/index.js';

// Mock redis before importing anything that might pull it in.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// Mock socket service – we don't want real websocket behavior.
vi.mock('../realtime/socket.js', () => ({
  socketService: {
    emitStationOccupancyChanged: vi.fn(),
  },
}));

const mockTx = { __isTx: true };

// Mock prisma – not connecting to any database.
vi.mock('../db/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: typeof mockTx) => unknown) => fn(mockTx)),
  },
}));

import { stationRepository } from '../repositories/index.js';
import { stationService } from './station.service.js';
import { ForbiddenError, NotFoundError } from '../middleware/error.middleware.js';
import type { StationStatus } from '@safarai/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const ADMIN_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const ADMIN_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const STATION_ID = '5a5a5a5a-0000-4000-8000-000000000005';

function makeStation(overrides: Partial<StationRow> = {}): StationRow {
  const now = new Date();
  return {
    id: STATION_ID,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: 'Fixture Station',
    networkName: 'Fixture Net',
    address: '123 Test Road',
    latitude: 12.9,
    longitude: 77.5,
    location: null,
    maxPowerKw: 50,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: now,
    sourceUpdatedAt: null,
    lastVerifiedAt: null,
    expiresAt: null,
    reliabilityScore: null,
    createdAt: now,
    updatedAt: now,
    connectors: [
      { id: 'c1', stationId: STATION_ID, connectorType: 'CCS2', powerKw: 50, tariffPerKwh: 18, createdAt: now, updatedAt: now },
    ],
    availabilities: [],
    reviews: [],
    ...overrides,
  } as unknown as StationRow;
}

beforeEach(() => {
  vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// updateStation – ownership boundary
// ---------------------------------------------------------------------------

describe('StationService.updateStation ownership boundary', () => {
  const updatePayload = { name: 'Renamed' };

  it('allows admin to update their own station', async () => {
    const station = makeStation({ adminUserId: ADMIN_A });
    vi.spyOn(stationRepository, 'findById')
      .mockResolvedValueOnce(station)   // guard lookup
      .mockResolvedValueOnce(station);  // post-update reload
    const updateSpy = vi.spyOn(stationRepository, 'update').mockResolvedValue(station);

    const result = await stationService.updateStation(ADMIN_A, STATION_ID, updatePayload);

    expect(updateSpy).toHaveBeenCalledOnce();
    expect(result).toBeDefined();
    expect(result.id).toBe(STATION_ID);
  });

  it('denies admin B from updating admin A\'s station', async () => {
    const station = makeStation({ adminUserId: ADMIN_A });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');

    await expect(
      stationService.updateStation(ADMIN_B, STATION_ID, updatePayload),
    ).rejects.toThrow(ForbiddenError);

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('denies any admin from updating an unowned station (adminUserId=null)', async () => {
    const station = makeStation({ adminUserId: null });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');

    await expect(
      stationService.updateStation(ADMIN_A, STATION_ID, updatePayload),
    ).rejects.toThrow(ForbiddenError);

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('denies admin from updating a provider-imported station (adminUserId=null, sourceType=OPEN_CHARGE_MAP)', async () => {
    const station = makeStation({
      adminUserId: null,
      provider: 'OCM',
      providerStationId: 'ocm-12345',
      sourceType: 'OPEN_CHARGE_MAP',
      sourceName: 'open-charge-map',
    });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');
    const replaceConnectorsSpy = vi.spyOn(stationRepository, 'replaceConnectors');

    await expect(
      stationService.updateStation(ADMIN_A, STATION_ID, updatePayload),
    ).rejects.toThrow(ForbiddenError);

    expect(updateSpy).not.toHaveBeenCalled();
    expect(replaceConnectorsSpy).not.toHaveBeenCalled();
  });

  it('throws NotFoundError for a non-existent station', async () => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(null);

    await expect(
      stationService.updateStation(ADMIN_A, 'nonexistent', updatePayload),
    ).rejects.toThrow(NotFoundError);
  });
});

// ---------------------------------------------------------------------------
// updateStationStatus – ownership boundary
// ---------------------------------------------------------------------------

describe('StationService.updateStationStatus ownership boundary', () => {
  it('allows admin to toggle status of their own station', async () => {
    const station = makeStation({ adminUserId: ADMIN_A, status: 'ACTIVE' });
    const updated = makeStation({ adminUserId: ADMIN_A, status: 'MAINTENANCE' });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update').mockResolvedValue(updated);

    const result = await stationService.updateStationStatus(ADMIN_A, STATION_ID, 'MAINTENANCE' as StationStatus);

    expect(updateSpy).toHaveBeenCalledWith(STATION_ID, { status: 'MAINTENANCE' }, mockTx);
    expect(result).toBeDefined();
  });

  it('denies admin B from toggling status of admin A\'s station', async () => {
    const station = makeStation({ adminUserId: ADMIN_A });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');

    await expect(
      stationService.updateStationStatus(ADMIN_B, STATION_ID, 'MAINTENANCE' as StationStatus),
    ).rejects.toThrow(ForbiddenError);

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('denies any admin from toggling status of an unowned station (adminUserId=null)', async () => {
    const station = makeStation({ adminUserId: null });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');

    await expect(
      stationService.updateStationStatus(ADMIN_A, STATION_ID, 'INACTIVE' as StationStatus),
    ).rejects.toThrow(ForbiddenError);

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('denies admin from toggling status of a provider-imported station', async () => {
    const station = makeStation({
      adminUserId: null,
      provider: 'BEE',
      providerStationId: 'bee-67890',
      sourceType: 'BEE_PORTAL',
      sourceName: 'bee-portal',
    });
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');

    await expect(
      stationService.updateStationStatus(ADMIN_A, STATION_ID, 'ACTIVE' as StationStatus),
    ).rejects.toThrow(ForbiddenError);

    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('throws NotFoundError for a non-existent station', async () => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(null);

    await expect(
      stationService.updateStationStatus(ADMIN_A, 'nonexistent', 'ACTIVE' as StationStatus),
    ).rejects.toThrow(NotFoundError);
  });
});

// ---------------------------------------------------------------------------
// Source-code guard audit: the truthy short-circuit must be gone
// ---------------------------------------------------------------------------

describe('source guard: ownership check is strict equality, not truthy', () => {
  it('does not use a truthy guard on adminUserId for the authorization check', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const src = readFileSync(
      fileURLToPath(new URL('./station.service.ts', import.meta.url)),
      'utf8',
    );
    // The defective pattern was: if (existing.adminUserId && existing.adminUserId !== adminUserId)
    // After the fix only: if (existing.adminUserId !== adminUserId)
    const lines = src.split('\n');
    const ownershipGuards = lines.filter(
      (l) => l.includes('existing.adminUserId') && l.includes('adminUserId'),
    );
    for (const line of ownershipGuards) {
      expect(line).not.toMatch(/existing\.adminUserId\s*&&/);
    }
    // Positive check: at least two strict-equality guards exist (one per method)
    const strictGuards = lines.filter((l) =>
      /existing\.adminUserId\s*!==\s*adminUserId/.test(l),
    );
    expect(strictGuards.length).toBeGreaterThanOrEqual(2);
  });
});
