import { EmergencyHelplineEntry, SosIncidentResponse } from '@safarai/types';
import { isValidLatLng } from './place-coordinates';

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
 * A device location fix as the browser reported it (Phase 1). Accuracy and the fix time are kept so the
 * traveler can judge the position before recording an alert. The SOS request sends only the
 * coordinates (`SosEmergencyRequestSchema`); accuracy and age are shown, never transmitted.
 */
export interface DeviceLocationFix {
  latitude: number;
  longitude: number;
  /** The browser's 95% radius in metres; null when not reported. */
  accuracyMeters: number | null;
  /** When the device determined the position (ms since epoch); null when not reported. */
  timestamp: number | null;
}

/** A fix older than this is shown as stale. A display threshold only; the backend never sees it. */
export const SOS_FIX_STALE_AFTER_MS = 2 * 60 * 1000;

/** A fix with a wider accuracy radius than this is shown as approximate. */
export const SOS_FIX_INACCURATE_ABOVE_M = 200;

/**
 * About the location only: the alert also carries what the traveler typed (for example vehicle, phone
 * number and notes on the SOS page), so this must never read as "nothing else is sent".
 */
export const SOS_LOCATION_SENT_NOTE = 'For your location, only these coordinates are sent; accuracy and age are not.';

/** Shown only where the traveler can request a new fix (the SOS page's "Update location" control). */
export const SOS_FIX_UPDATE_HINT = 'Update it if you can: use "Update location" to get a new fix before recording.';

/** A fix from a browser position; null when its coordinates are not valid. */
export function deviceFixFromPosition(position: {
  coords: { latitude: number; longitude: number; accuracy?: number | null };
  timestamp?: number | null;
}): DeviceLocationFix | null {
  const { latitude, longitude, accuracy } = position.coords;
  if (!isValidLatLng({ latitude, longitude })) return null;
  return {
    latitude,
    longitude,
    accuracyMeters: typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null,
    timestamp:
      typeof position.timestamp === 'number' && Number.isFinite(position.timestamp) ? position.timestamp : null,
  };
}

export type LocationFixState = 'MISSING' | 'CURRENT' | 'STALE' | 'AGE_UNKNOWN';

export interface LocationFixDescription {
  state: LocationFixState;
  /** Whole seconds since the fix; null when the fix time is unknown. */
  ageSeconds: number | null;
  accuracyMeters: number | null;
  /** The accuracy radius is wider than `SOS_FIX_INACCURATE_ABOVE_M`. */
  isApproximate: boolean;
  /** One line: accuracy and age, each "unknown" when the device did not report it. */
  detail: string;
  /** What the traveler should know before relying on this position; null when nothing. */
  warning: string | null;
}

/** "12 s", "4 min", "1 h 5 min". */
export function formatFixAge(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest > 0 ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
}

/** Describes a fix at `nowMs`, stating missing, stale and approximate positions plainly. */
export function describeLocationFix(fix: DeviceLocationFix | null, nowMs: number): LocationFixDescription {
  if (!fix || !isValidLatLng(fix)) {
    return {
      state: 'MISSING',
      ageSeconds: null,
      accuracyMeters: null,
      isApproximate: false,
      detail: 'Location not available',
      warning: SOS_LOCATION_REQUIRED,
    };
  }
  const ageSeconds = fix.timestamp === null ? null : Math.max(0, Math.round((nowMs - fix.timestamp) / 1000));
  const state: LocationFixState =
    ageSeconds === null ? 'AGE_UNKNOWN' : ageSeconds * 1000 > SOS_FIX_STALE_AFTER_MS ? 'STALE' : 'CURRENT';
  const isApproximate = fix.accuracyMeters !== null && fix.accuracyMeters > SOS_FIX_INACCURATE_ABOVE_M;
  const accuracyText = fix.accuracyMeters === null ? 'accuracy unknown' : `±${fix.accuracyMeters} m`;
  const ageText = ageSeconds === null ? 'age unknown' : `${formatFixAge(ageSeconds)} ago`;

  const warnings: string[] = [];
  if (state === 'STALE') warnings.push(`This location is ${formatFixAge(ageSeconds as number)} old and may not be where you are now.`);
  if (state === 'AGE_UNKNOWN') warnings.push('The device did not report when this location was measured.');
  if (isApproximate) warnings.push(`This location is approximate (within about ${fix.accuracyMeters} m).`);

  return {
    state,
    ageSeconds,
    accuracyMeters: fix.accuracyMeters,
    isApproximate,
    detail: `${accuracyText} • ${ageText}`,
    warning: warnings.length > 0 ? warnings.join(' ') : null,
  };
}

/**
 * The fix as it was when the alert was sent (`sentAtMs`), kept for display after recording so the
 * traveler still sees that the recorded position was old or approximate. Worded in the past tense:
 * it describes what was sent, not the device's position now.
 */
export function describeFixWhenSent(
  fix: DeviceLocationFix | null,
  sentAtMs: number
): { detail: string; warning: string | null } | null {
  const d = describeLocationFix(fix, sentAtMs);
  if (d.state === 'MISSING') return null;
  const accuracyText = d.accuracyMeters === null ? 'accuracy unknown' : `±${d.accuracyMeters} m`;
  const ageText = d.ageSeconds === null ? 'measurement time unknown' : `measured ${formatFixAge(d.ageSeconds)} before sending`;

  const warnings: string[] = [];
  if (d.state === 'STALE') warnings.push(`It was ${formatFixAge(d.ageSeconds as number)} old when sent and may not show where you were.`);
  if (d.state === 'AGE_UNKNOWN') warnings.push('The device did not report when this location was measured.');
  if (d.isApproximate) warnings.push(`It was approximate (within about ${d.accuracyMeters} m).`);

  return { detail: `When sent: ${accuracyText}, ${ageText}`, warning: warnings.length > 0 ? warnings.join(' ') : null };
}

/** The coordinates the backend recorded with the alert, as it returned them. */
export function describeRecordedLocation(incident: SosIncidentResponse): string {
  const { latitude, longitude } = incident.location;
  return `Location recorded with the alert: ${latitude.toFixed(5)}°, ${longitude.toFixed(5)}°`;
}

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
