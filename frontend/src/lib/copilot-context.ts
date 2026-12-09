import { AssistantQueryRequest } from '@safarai/types';

/**
 * Context the client actually knows when asking the Copilot (R0 containment). Every field is optional:
 * unknown stays unknown and is omitted from the request, never replaced by a default.
 */
export interface CopilotKnownContext {
  /** A real device position fix only, never a default or a trip origin. */
  currentLocation?: { latitude: number; longitude: number } | null;
  /** Battery level from an authoritative source. Live vehicle telemetry is not connected. */
  currentSocPercent?: number | null;
  vehicleMode?: 'EV' | 'PETROL';
  stationId?: string;
  tripId?: string | null;
  originName?: string | null;
  destinationName?: string | null;
  routePlanDetails?: string | null;
  /** Speed reported by the device. */
  speedKmh?: number | null;
}

/** Trip names count as context only when both ends are known. */
export function hasTripContext(ctx: Pick<CopilotKnownContext, 'originName' | 'destinationName'>): boolean {
  return Boolean(ctx.originName?.trim() && ctx.destinationName?.trim());
}

/** Builds the /copilot/query body from known context only. */
export function buildCopilotQueryPayload(
  query: string,
  language: 'en' | 'hi',
  ctx: CopilotKnownContext
): AssistantQueryRequest {
  const payload: AssistantQueryRequest = {
    query,
    language,
    ...(ctx.vehicleMode && { vehicleMode: ctx.vehicleMode }),
    ...(ctx.stationId && { stationId: ctx.stationId }),
  };

  if (ctx.currentLocation) payload.currentLocation = ctx.currentLocation;
  if (typeof ctx.currentSocPercent === 'number' && Number.isFinite(ctx.currentSocPercent)) {
    payload.currentSocPercent = ctx.currentSocPercent;
  }
  if (ctx.tripId) payload.tripId = ctx.tripId;
  if (hasTripContext(ctx)) {
    payload.originName = ctx.originName!.trim();
    payload.destinationName = ctx.destinationName!.trim();
  }
  if (ctx.routePlanDetails?.trim()) payload.routePlanDetails = ctx.routePlanDetails.trim();
  if (typeof ctx.speedKmh === 'number' && Number.isFinite(ctx.speedKmh)) payload.speedKmh = ctx.speedKmh;

  return payload;
}
