import crypto from 'crypto';
import {
  SosEmergencyRequest,
  SosIncidentResponse,
  EmergencyHelplineEntry,
} from '@safarai/types';
import { z } from 'zod';
import { logger } from '../middleware/error.middleware.js';
import { socketService } from '../realtime/socket.js';

// Indian national emergency numbers held in the project. Descriptions name the service only and make no
// claim about availability hours, response times or what a service sends. The external source of this
// list is still to be recorded in DOCS/DATA-SOURCES.md (DOCS/PAGES.md §6.6).
const NATIONAL_HELPLINES: EmergencyHelplineEntry[] = [
  {
    name: 'National Emergency Number',
    number: '112',
    description: 'Police, fire and ambulance',
    iconType: 'POLICE',
  },
  {
    name: 'National Highway Helpline (NHAI)',
    number: '1033',
    description: 'National highway assistance',
    iconType: 'HIGHWAY',
  },
  {
    name: 'Ambulance',
    number: '108',
    description: 'Emergency medical services',
    iconType: 'AMBULANCE',
  },
  {
    name: 'Women Helpline',
    number: '1091',
    description: 'Women in distress',
    iconType: 'WOMEN',
  },
];

/** No dispatch provider is integrated (DOCS/ARCHITECTURE.md §20): a recorded incident notifies nobody. */
export const SOS_DISPATCH_NOT_CONNECTED_MESSAGE =
  'Emergency dispatch is not currently connected. No emergency service, rescue team or roadside assistance has been notified. Call a helpline directly.';

// In-memory incident store: lost on restart. Persistence is a later checkpoint. Each incident records the
// verified account that created it; only that account can read it (R1-C). The owner is never returned.
const incidentStore = new Map<string, { ownerUserId: string; incident: SosIncidentResponse }>();

const incidentIdSchema = z.string().uuid();

export class SosService {
  /**
   * Records an SOS incident. It dispatches nobody: no provider exists, so the dispatch state is
   * NOT_CONNECTED. The location is exactly the client-supplied coordinates; no landmark or safe haven
   * is derived from them. `ownerUserId` is the verified caller, never a client-supplied id.
   */
  public async createSosIncident(ownerUserId: string, request: SosEmergencyRequest): Promise<SosIncidentResponse> {
    const incidentId = crypto.randomUUID();
    const { latitude, longitude, currentSocPercent, vehicleMode, notes } = request;

    const incident: SosIncidentResponse = {
      incidentId,
      status: 'CREATED',
      createdAt: new Date().toISOString(),
      dispatch: {
        state: 'NOT_CONNECTED',
        message: SOS_DISPATCH_NOT_CONNECTED_MESSAGE,
      },
      location: {
        latitude,
        longitude,
      },
      helplines: NATIONAL_HELPLINES,
    };

    incidentStore.set(incidentId, { ownerUserId, incident });

    // Internal support channel only; it is not a dispatch provider and confirms nothing to the traveler.
    socketService.emitSosNewRequest({
      incidentId,
      latitude,
      longitude,
      currentSocPercent,
      vehicleMode,
      notes,
      timestamp: incident.createdAt,
    });

    logger.info(
      // No coordinates in logs (Phase 2): the location is in the incident record, readable only by its owner.
      { incidentId, vehicleMode },
      'SOS incident recorded; no dispatch provider connected'
    );

    return incident;
  }

  /**
   * Returns the national emergency numbers held in the project.
   */
  public getHelplines(): EmergencyHelplineEntry[] {
    return NATIONAL_HELPLINES;
  }

  /**
   * Retrieves a stored SOS incident owned by `userId`. Another user's incident is undefined exactly like a
   * missing one, so incident ids cannot be probed. A malformed id is undefined without a lookup.
   */
  public getIncident(incidentId: string, userId: string): SosIncidentResponse | undefined {
    if (!incidentIdSchema.safeParse(incidentId).success) return undefined;
    const stored = incidentStore.get(incidentId);
    return stored && stored.ownerUserId === userId ? stored.incident : undefined;
  }

  /** Whether `userId` owns the incident: the only basis for subscribing to its realtime room (R1-C). */
  public isIncidentOwner(incidentId: string, userId: string): boolean {
    return this.getIncident(incidentId, userId) !== undefined;
  }
}

export const sosService = new SosService();
