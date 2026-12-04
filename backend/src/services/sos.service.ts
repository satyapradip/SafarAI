import {
  SosEmergencyRequest,
  SosIncidentResponse,
  EmergencyHelplineEntry,
} from '@safarai/types';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { logger, ServiceUnavailableError } from '../middleware/error.middleware.js';

// Nationwide emergency numbers (DEC-071, owner-approved 2026-11-02; sources in DOCS/DATA-SOURCES.md §1). Only numbers
// whose national coverage is sourced are listed. Descriptions name the service and its stated coverage only, with no
// claim about availability hours, response times or what a service sends. Not listed: 108 (state-operated, not
// uniform nationally) and 1091 / 181 (181 is not operational in every state; deferred until state-specific
// availability can be represented). Keep identical to NATIONAL_HELPLINES_FALLBACK in frontend/src/lib/emergency.ts.
const NATIONAL_HELPLINES: EmergencyHelplineEntry[] = [
  {
    name: 'National Emergency Number',
    number: '112',
    description: 'Police, fire and ambulance',
    iconType: 'POLICE',
  },
  {
    name: 'NHAI Highway Helpline',
    number: '1033',
    description: 'Assistance on NHAI tolled National Highways',
    iconType: 'HIGHWAY',
  },
];

/** No dispatch provider is integrated (DOCS/ARCHITECTURE.md §20): a recorded incident notifies nobody. */
export const SOS_DISPATCH_NOT_CONNECTED_MESSAGE =
  'Emergency dispatch is not currently connected. No emergency service, rescue team or roadside assistance has been notified. Call a helpline directly.';

const incidentIdSchema = z.string().uuid();
const RECORD_WINDOW_MS = 24 * 60 * 60_000;

function incidentResponse(row: { id: string; createdAt: Date; latitude: number; longitude: number }): SosIncidentResponse {
  return {
    incidentId: row.id, status: 'CREATED', createdAt: row.createdAt.toISOString(),
    dispatch: { state: 'NOT_CONNECTED', message: SOS_DISPATCH_NOT_CONNECTED_MESSAGE },
    location: { latitude: row.latitude, longitude: row.longitude },
    helplines: NATIONAL_HELPLINES.map((entry) => ({ ...entry })),
  };
}

const unavailable = () => new ServiceUnavailableError('SOS_RECORD_UNAVAILABLE', 'The incident record could not be saved or loaded.');

export class SosService {
  /**
   * Records an SOS incident. It dispatches nobody: no provider exists, so the dispatch state is
   * NOT_CONNECTED. The location is exactly the client-supplied coordinates; no landmark or safe haven
   * is derived from them. `ownerUserId` is the verified caller, never a client-supplied id.
   */
  public async createSosIncident(ownerUserId: string, request: SosEmergencyRequest): Promise<SosIncidentResponse> {
    const createdAt = new Date();
    try {
      const row = await prisma.sosIncident.create({ data: {
        ownerUserId, latitude: request.latitude, longitude: request.longitude,
        createdAt, expiresAt: new Date(createdAt.getTime() + RECORD_WINDOW_MS),
      } });
      logger.info({ incidentId: row.id }, 'Private SOS incident recorded');
      return incidentResponse(row);
    } catch {
      throw unavailable();
    }
  }

  /**
   * Returns the national emergency numbers held in the project.
   */
  public getHelplines(): EmergencyHelplineEntry[] {
    return NATIONAL_HELPLINES.map((entry) => ({ ...entry }));
  }

  /**
   * Retrieves a stored SOS incident owned by `userId`. Another user's incident is undefined exactly like a
   * missing one, so incident ids cannot be probed. A malformed id is undefined without a lookup.
   */
  public async getIncident(incidentId: string, userId: string): Promise<SosIncidentResponse | undefined> {
    if (!incidentIdSchema.safeParse(incidentId).success) return undefined;
    try {
      const row = await prisma.sosIncident.findFirst({ where: { id: incidentId, ownerUserId: userId, expiresAt: { gt: new Date() } } });
      return row ? incidentResponse(row) : undefined;
    } catch {
      throw unavailable();
    }
  }

  /** Whether `userId` owns the incident: the only basis for subscribing to its realtime room (R1-C). */
  public async isIncidentOwner(incidentId: string, userId: string): Promise<boolean> {
    return (await this.getIncident(incidentId, userId)) !== undefined;
  }

  public async purgeExpired(): Promise<void> {
    const now = new Date();
    const expired = await prisma.sosIncident.findMany({ where: { expiresAt: { lte: now } },
      orderBy: { expiresAt: 'asc' }, take: 500, select: { id: true } });
    if (expired.length === 0) return;
    await prisma.sosIncident.deleteMany({ where: { id: { in: expired.map(({ id }) => id) }, expiresAt: { lte: now } } });
  }
}

export const sosService = new SosService();
