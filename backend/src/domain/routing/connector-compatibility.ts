import type { ConnectorType, ProviderSourceType, VehicleConnectorCompatibility } from '@safarai/types';

/**
 * Vehicle connector compatibility from a request (DEC-052). Only connectors the caller states
 * explicitly count (`USER_ENTERED`); absent = UNKNOWN. A stored preferred connector is never used: it
 * is a preference with a database default, not the vehicle's supported set.
 */
export function requestedVehicleCompatibility(supportedConnectors: readonly ConnectorType[] | undefined): VehicleConnectorCompatibility {
  return supportedConnectors === undefined
    ? { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' }
    : { status: 'KNOWN', supportedConnectors: [...supportedConnectors], source: 'USER_ENTERED' };
}

/**
 * Station connector compatibility (DEC-052). A vehicle's supported connectors are compared only with
 * VERIFIED station connector facts. A connector fact is verified only when all of these hold:
 * - its source is in the trust policy's allowlist of approved, verified ingestion adapters;
 * - the station records when it was last verified (`lastVerifiedAt`);
 * - the station record has an expiry (`expiresAt`) that has not passed.
 * A source label alone is never verification. No ingestion adapter writes verified station data
 * today, so the production allowlist is empty and every station's connector data is unverified.
 */

export interface ConnectorTrustPolicy {
  /** Sources produced by an approved, documented, verified ingestion adapter. */
  readonly trustedSources: readonly ProviderSourceType[];
}

/** Production policy: no source is trusted until a verified ingestion adapter is approved. */
export const PRODUCTION_CONNECTOR_TRUST: ConnectorTrustPolicy = Object.freeze({ trustedSources: Object.freeze([]) });

/** The connector and verification facts of one station, as stored. */
export interface StationConnectorFacts {
  connectors: readonly { connectorType: ConnectorType; sourceType: ProviderSourceType }[];
  /** ISO timestamp, or null when the station was never verified. */
  lastVerifiedAt: string | null;
  /** ISO timestamp, or null when the record has no expiry (then it cannot be treated as current). */
  expiresAt: string | null;
}

export type StationConnectorVerdict =
  | { kind: 'COMPATIBLE'; connectorType: ConnectorType }
  | { kind: 'INCOMPATIBLE' }
  | { kind: 'UNKNOWN'; reason: 'NO_CONNECTOR_DATA' | 'UNVERIFIED_CONNECTOR_DATA' };

/** Whether the station record carries a verification that is still current. */
export function isStationVerificationCurrent(station: StationConnectorFacts, now: Date): boolean {
  if (station.lastVerifiedAt === null || station.expiresAt === null) return false;
  const verifiedAt = Date.parse(station.lastVerifiedAt);
  const expiresAt = Date.parse(station.expiresAt);
  return Number.isFinite(verifiedAt) && Number.isFinite(expiresAt) && verifiedAt <= now.getTime() && expiresAt > now.getTime();
}

/** Connector types backed by verified facts (empty when nothing is verified). */
export function verifiedConnectorTypes(station: StationConnectorFacts, policy: ConnectorTrustPolicy, now: Date): ConnectorType[] {
  if (!isStationVerificationCurrent(station, now)) return [];
  return [...new Set(station.connectors.filter((c) => policy.trustedSources.includes(c.sourceType)).map((c) => c.connectorType))];
}

/**
 * The station's compatibility with a vehicle whose supported connectors are known:
 * - COMPATIBLE: a verified station connector is one the vehicle supports (the vehicle's order wins);
 * - INCOMPATIBLE: verified connectors exist and no reported connector, verified or not, is supported;
 * - UNKNOWN: no connectors reported, or the only evidence is unverified. Unknown is never compatible,
 *   and missing or unverified data is never incompatibility.
 */
export function stationConnectorVerdict(
  supportedConnectors: readonly ConnectorType[],
  station: StationConnectorFacts,
  policy: ConnectorTrustPolicy,
  now: Date,
): StationConnectorVerdict {
  if (station.connectors.length === 0) return { kind: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };
  const verified = verifiedConnectorTypes(station, policy, now);
  const match = supportedConnectors.find((c) => verified.includes(c));
  if (match) return { kind: 'COMPATIBLE', connectorType: match };
  const anyReportedSupported = station.connectors.some((c) => supportedConnectors.includes(c.connectorType));
  if (verified.length > 0 && !anyReportedSupported) return { kind: 'INCOMPATIBLE' };
  return { kind: 'UNKNOWN', reason: 'UNVERIFIED_CONNECTOR_DATA' };
}
