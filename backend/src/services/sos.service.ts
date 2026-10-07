import crypto from 'crypto';
import {
  SosEmergencyRequest,
  SosIncidentResponse,
  EmergencyHelplineEntry,
} from '@safarai/types';
import { logger } from '../middleware/error.middleware.js';
import { socketService } from '../realtime/socket.js';
import { safetyService } from './safety.service.js';

// Indian national emergency helplines — verified 24/7 services
const NATIONAL_HELPLINES: EmergencyHelplineEntry[] = [
  {
    name: 'National Emergency Response',
    number: '112',
    description: '24/7 Unified Police, Ambulance & Fire Services across India',
    iconType: 'POLICE',
  },
  {
    name: 'National Highway Helpline (NHAI)',
    number: '1033',
    description: '24/7 Roadside breakdown, towing, medical & emergency ambulance',
    iconType: 'HIGHWAY',
  },
  {
    name: 'National Ambulance Service',
    number: '108',
    description: 'Emergency medical trauma care & fast paramedic dispatch',
    iconType: 'AMBULANCE',
  },
  {
    name: 'National Women Helpline',
    number: '1091',
    description: '24/7 Dedicated Women Distress & Safety Helpline',
    iconType: 'WOMEN',
  },
];

// In-memory incident store (production would use Prisma SosRequest model)
const incidentStore = new Map<string, SosIncidentResponse>();

export class SosService {
  /**
   * Creates an emergency SOS incident, identifies nearest safe haven,
   * broadcasts via Socket.io, and returns helplines + nearest shelter.
   */
  public async createSosIncident(request: SosEmergencyRequest): Promise<SosIncidentResponse> {
    const incidentId = crypto.randomUUID();
    const { latitude, longitude, currentSocPercent, vehicleMode, notes } = request;

    // Resolve nearest safe haven from safety corridor data
    let nearestSafeHaven: SosIncidentResponse['nearestSafeHaven'] | undefined;
    try {
      const safetyReport = safetyService.getCorridorSafetyReport({
        originLat: latitude - 0.1,
        originLng: longitude - 0.1,
        destLat: latitude + 0.1,
        destLng: longitude + 0.1,
        maxDetourKm: 30,
      });

      if (safetyReport.safeHavens.length > 0) {
        const haven = safetyReport.safeHavens[0];
        const distKm = this.haversineDistanceKm(
          latitude, longitude,
          haven.location.latitude, haven.location.longitude
        );
        nearestSafeHaven = {
          name: haven.name,
          distanceKm: Math.round(distKm * 10) / 10,
          phone: haven.phone,
        };
      }
    } catch (err) {
      logger.warn({ err }, 'Failed to resolve nearest safe haven for SOS incident');
    }

    // Resolve nearest landmark (simple reverse approximation)
    const nearestLandmark = this.resolveNearestLandmark(latitude, longitude);

    const incident: SosIncidentResponse = {
      incidentId,
      status: 'BROADCAST',
      broadcastTimestamp: new Date().toISOString(),
      location: {
        latitude,
        longitude,
        nearestLandmark,
      },
      nearestSafeHaven,
      helplines: NATIONAL_HELPLINES,
    };

    // Store in memory
    incidentStore.set(incidentId, incident);

    // Broadcast via Socket.io
    socketService.emitSosNewRequest({
      incidentId,
      latitude,
      longitude,
      currentSocPercent,
      vehicleMode,
      notes,
      nearestLandmark,
      timestamp: incident.broadcastTimestamp,
    });

    logger.info(
      { incidentId, latitude, longitude, vehicleMode },
      'SOS emergency incident created and broadcast'
    );

    return incident;
  }

  /**
   * Returns the verified 24/7 national emergency helplines.
   */
  public getHelplines(): EmergencyHelplineEntry[] {
    return NATIONAL_HELPLINES;
  }

  /**
   * Retrieves a stored SOS incident by ID.
   */
  public getIncident(incidentId: string): SosIncidentResponse | undefined {
    return incidentStore.get(incidentId);
  }

  /**
   * Simple reverse landmark resolution based on approximate coordinates.
   * Production would integrate with a geocoding API.
   */
  private resolveNearestLandmark(lat: number, lng: number): string {
    // Major Indian highway landmarks (approximate bounding)
    const landmarks = [
      { name: 'Khandala Ghat Section, Western Ghats', minLat: 18.7, maxLat: 18.85, minLng: 73.2, maxLng: 73.45 },
      { name: 'Mumbai-Pune Expressway (KM 30-80)', minLat: 18.7, maxLat: 19.1, minLng: 73.1, maxLng: 73.6 },
      { name: 'Yamuna Expressway (KM 50-120)', minLat: 27.3, maxLat: 28.5, minLng: 77.3, maxLng: 78.1 },
      { name: 'NH 48 Delhi-Jaipur Corridor', minLat: 26.5, maxLat: 28.7, minLng: 75.5, maxLng: 77.2 },
      { name: 'NH 66 Coastal Highway, Goa-Karnataka', minLat: 14.5, maxLat: 15.8, minLng: 73.5, maxLng: 74.3 },
      { name: 'NH 748 Belagavi-Goa Ghat Pass', minLat: 15.2, maxLat: 15.9, minLng: 73.8, maxLng: 74.6 },
      { name: 'NH 16 Kolkata-Kharagpur-Bhubaneswar Corridor', minLat: 20.0, maxLat: 22.6, minLng: 85.5, maxLng: 88.4 },
      { name: 'NH 19 Kolkata-Durgapur-Dhanbad Expressway', minLat: 22.5, maxLat: 24.0, minLng: 86.2, maxLng: 88.5 },
      { name: 'NH 65 Hyderabad-Vijayawada Highway', minLat: 16.4, maxLat: 17.5, minLng: 78.4, maxLng: 80.7 },
      { name: 'NH 44 Hyderabad-Bengaluru Corridor', minLat: 12.9, maxLat: 17.4, minLng: 77.4, maxLng: 78.6 },
      { name: 'Chennai-Bangalore Expressway', minLat: 12.5, maxLat: 13.2, minLng: 77.3, maxLng: 80.3 },
    ];

    for (const lm of landmarks) {
      if (lat >= lm.minLat && lat <= lm.maxLat && lng >= lm.minLng && lng <= lm.maxLng) {
        return lm.name;
      }
    }

    return `Highway coordinates ${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`;
  }

  private haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}

export const sosService = new SosService();
