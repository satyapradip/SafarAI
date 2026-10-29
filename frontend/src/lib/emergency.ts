import { EmergencyHelplineEntry, SosIncidentResponse } from '@safarai/types';

/**
 * Emergency copy and numbers shared by the SOS page and the Live Trip SOS control (R0 containment).
 *
 * No emergency dispatch or roadside-assistance provider is integrated (DOCS/ARCHITECTURE.md §20,
 * DOCS/PAGES.md §6.6). These surfaces must never claim a dispatch, responder, rescue vehicle, ETA or
 * response guarantee.
 */
export const SOS_DISPATCH_NOT_CONNECTED =
  'Emergency dispatch is not currently connected. SafarAI does not contact emergency services or send help. In an emergency, call a helpline directly.';

export const SOS_CONTACTS_NOT_CONFIGURED = 'Not configured. Saving emergency contacts is not available yet.';

export const SOS_RECORD_FAILED =
  'The SOS alert could not be recorded. Nobody has been notified. Call 112 or another helpline directly.';

/** Recording an SOS needs an account (R1-C); a guest is told so and shown a sign-in path (R1-F). */
export const SOS_SIGN_IN_REQUIRED =
  'Sign in to record an SOS alert in SafarAI. Nothing has been recorded and nobody has been notified. In an emergency, call 112 or another helpline now.';

export const SOS_RATE_LIMITED =
  'Too many SOS alerts were recorded recently, so this one was not recorded. Nobody has been notified. Call 112 or another helpline directly.';

/** Why recording failed, as shown to the traveler. Never implies an alert was sent. */
export interface SosRecordFailure {
  message: string;
  /** Offer the sign-in path: the request was refused for lack of a valid session. */
  needsSignIn: boolean;
}

/** Maps a failed `POST /sos` (an ApiError from the API client, or anything else) to its message. */
export function describeSosRecordFailure(err: unknown): SosRecordFailure {
  const statusCode =
    typeof err === 'object' && err !== null && 'statusCode' in err ? (err as { statusCode: unknown }).statusCode : undefined;
  if (statusCode === 401) return { message: SOS_SIGN_IN_REQUIRED, needsSignIn: true };
  if (statusCode === 429) return { message: SOS_RATE_LIMITED, needsSignIn: false };
  return { message: SOS_RECORD_FAILED, needsSignIn: false };
}

export const SOS_LOCATION_REQUIRED =
  'Your location is not available, so an SOS alert cannot be recorded. Call a helpline directly.';

/**
 * The national numbers from the backend list (backend/src/services/sos.service.ts), shown when that list
 * cannot be loaded so an emergency surface never has no number. Keep the two lists identical.
 */
export const NATIONAL_HELPLINES_FALLBACK: EmergencyHelplineEntry[] = [
  { name: 'National Emergency Number', number: '112', description: 'Police, fire and ambulance', iconType: 'POLICE' },
  { name: 'National Highway Helpline (NHAI)', number: '1033', description: 'National highway assistance', iconType: 'HIGHWAY' },
  { name: 'Ambulance', number: '108', description: 'Emergency medical services', iconType: 'AMBULANCE' },
  { name: 'Women Helpline', number: '1091', description: 'Women in distress', iconType: 'WOMEN' },
];

/** What a recorded incident means, stated from the response's own dispatch state. */
export function describeRecordedIncident(incident: SosIncidentResponse): { title: string; body: string } {
  if (incident.dispatch.state === 'NOT_CONNECTED') {
    return {
      title: `SOS alert recorded (${incident.incidentId})`,
      body: incident.dispatch.message,
    };
  }
  // Exhaustive today; a new dispatch state must be described explicitly before it is shown.
  return { title: `SOS alert recorded (${incident.incidentId})`, body: SOS_DISPATCH_NOT_CONNECTED };
}
