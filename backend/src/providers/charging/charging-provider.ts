import type { AvailabilityState, BookingCapability, ConnectorType, ProviderSourceType } from '@safarai/types';

/**
 * Provider-agnostic charging directory boundary (Slice 2.5.27).
 *
 * Isolates external provider formats (OCM, future OCPI hubs, or public registries) from SafarAI's
 * domain model while keeping distinct identities and timestamps explicitly separated:
 * - `provider` + `providerStationId`: external source identity (never conflated with SafarAI's UUID `id`).
 * - `sourceUpdatedAt`: upstream edit/status timestamp reported by the provider.
 * - `fetchedAt`: observation timestamp when SafarAI's sync process retrieved the record.
 * - `lastVerifiedAt`: ALWAYS `null` unless independently verified by SafarAI (never inferred from provider flags).
 */

export type ChargingDirectoryProviderId = string;

export interface ChargingProviderCapabilities {
  readonly supportsKeysetPagination: boolean;
  readonly supportsIncrementalSince: boolean;
  readonly supportsDeletionTombstones: boolean;
  readonly providesLiveAvailability: boolean;
  readonly providesVerifiedConnectors: boolean;
  readonly providesTariffs: boolean;
  readonly providesReservations: boolean;
}

export interface ChargingFetchRequest {
  readonly nearby?: { latitude: number; longitude: number; radiusKm: number } | {polyline:string; radiusKm:number};
  readonly countryCode: string;
  readonly maxResults: number;
  readonly cursor?: string | null;
  readonly modifiedSince?: Date | null;
}

export interface NormalizedConnectorDraft {
  readonly connectorType: ConnectorType;
  readonly powerKw: number | null;
  readonly tariffPerKwh: number | null;
  readonly quantity: number | null;
}

export interface RejectedConnectorRecord {
  readonly rawTypeId: number | string | null;
  readonly rawTitle: string | null;
  readonly rawPowerKw: unknown;
  readonly reason: string;
}

export interface ProviderAttributionMetadata {
  readonly sourceProviderId: string | null;
  readonly sourceProviderTitle: string | null;
  readonly licenseId: string;
  readonly licenseText: string | null;
  readonly isOpenDataLicensed: boolean | null;
  readonly isApprovedImport: boolean | null;
  readonly attributionText: string;
  readonly rawPayloadHash: string | null;
}

export interface NormalizedStationRecord {
  /** Normalized external provider key (e.g. `open_charge_map`, `ocpi_pulse`). Never SafarAI's row UUID. */
  readonly provider: ChargingDirectoryProviderId;
  /** External stable record identifier within `provider`. */
  readonly providerStationId: string;
  /** Optional secondary UUID supplied upstream; metadata only. */
  readonly providerRecordUuid: string | null;
  readonly sourceType: ProviderSourceType;
  readonly sourceName: string;
  readonly licenseId: string;
  readonly attribution: ProviderAttributionMetadata;
  readonly name: string;
  readonly networkName: string;
  readonly address: string;
  readonly town: string | null;
  readonly stateOrProvince: string | null;
  readonly countryCode: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly maxPowerKw: number | null;
  /** Always `null` unless provided by an explicitly structured, trustworthy tariff feed. */
  readonly tariffPerKwh: number | null;
  /** Static physical bay count hint only; never interpreted as available capacity. */
  readonly reportedTotalSlots: number | null;
  /** Always `'UNKNOWN'` unless backed by a trusted live feed. */
  readonly availabilityState: AvailabilityState;
  readonly availableSlots: number | null;
  readonly bookingCapability: BookingCapability;
  /** Informational upstream label only; never treated as independent operational proof. */
  readonly upstreamStatusTitle: string | null;
  readonly connectors: readonly NormalizedConnectorDraft[];
  readonly rejectedConnectors: readonly RejectedConnectorRecord[];
  readonly sourceUpdatedAt: Date | null;
  readonly fetchedAt: Date;
  /** Independent SafarAI verification timestamp; always `null` on directory imports. */
  readonly lastVerifiedAt: null;
}

export const QuarantineReasonEnum = {
  INVALID_COORDINATES: 'INVALID_COORDINATES',
  OUT_OF_COUNTRY_BOUNDS: 'OUT_OF_COUNTRY_BOUNDS',
  COUNTRY_CODE_MISMATCH: 'COUNTRY_CODE_MISMATCH',
  SUSPECTED_COORDINATE_COLLISION: 'SUSPECTED_COORDINATE_COLLISION',
  SPATIAL_PROXIMITY_REVIEW: 'SPATIAL_PROXIMITY_REVIEW',
  CONFLICTING_PROVIDER_IDENTITY: 'CONFLICTING_PROVIDER_IDENTITY',
  MISSING_PROVIDER_IDENTITY: 'MISSING_PROVIDER_IDENTITY',
  INVALID_CONNECTOR_DATA: 'INVALID_CONNECTOR_DATA',
  INVALID_POWER_VALUE: 'INVALID_POWER_VALUE',
  MALFORMED_PAYLOAD: 'MALFORMED_PAYLOAD',
  UNAPPROVED_PROVIDER_LICENSE: 'UNAPPROVED_PROVIDER_LICENSE',
} as const;

export type QuarantineReasonCode = (typeof QuarantineReasonEnum)[keyof typeof QuarantineReasonEnum];

export type QuarantineSnapshotValue =
  | string
  | number
  | boolean
  | null
  | readonly QuarantineSnapshotValue[]
  | { readonly [key: string]: QuarantineSnapshotValue };

export type QuarantineSnapshot = Record<string, QuarantineSnapshotValue>;

export interface IncomingQuarantineItem {
  readonly provider: ChargingDirectoryProviderId;
  readonly sourceType: ProviderSourceType;
  readonly sourceProviderId: string | null;
  readonly providerStationId: string | null;
  readonly rawName: string | null;
  readonly rawLatitude: number | null;
  readonly rawLongitude: number | null;
  readonly reason: QuarantineReasonCode;
  readonly reasonDetail: string;
  readonly conflictingStationId?: string | null;
  readonly detectedAt: Date;
  readonly rawPayloadHash: string | null;
  readonly rawSnapshot: QuarantineSnapshot | null;
}

export const ChargingProviderFailureKindEnum = {
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  TIMEOUT: 'TIMEOUT',
  NETWORK: 'NETWORK',
  AUTH: 'AUTH',
  RATE_LIMITED: 'RATE_LIMITED',
  HTTP_5XX: 'HTTP_5XX',
  HTTP_4XX: 'HTTP_4XX',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  INCOMPLETE_PAGINATION: 'INCOMPLETE_PAGINATION',
} as const;

export type ChargingProviderFailureKind =
  (typeof ChargingProviderFailureKindEnum)[keyof typeof ChargingProviderFailureKindEnum];

export interface ChargingProviderFailure {
  readonly kind: ChargingProviderFailureKind;
  /** Sanitized safe description: never carries credentials, raw tokens, or query secrets. */
  readonly detail: string;
  readonly httpStatus?: number;
  readonly retryAfterMs?: number;
}

export type ChargingFetchPageResult =
  | {
      readonly ok: true;
      readonly records: readonly NormalizedStationRecord[];
      readonly quarantined: readonly IncomingQuarantineItem[];
      readonly nextCursor: string | null;
      /** True strictly when the upstream returned a clean empty array terminating pagination. */
      readonly reachedEnd: boolean;
      readonly hasMore: boolean;
      readonly sourceWatermark: Date | null;
      readonly httpStatus: number;
      readonly bytes: number;
      readonly rawPayloadHash: string;
    }
  | {
      readonly ok: false;
      readonly failure: ChargingProviderFailure;
    };

export interface ProviderReferenceDescriptor {
  readonly sourceProviderId: string;
  readonly title: string;
  readonly license: string | null;
  readonly isOpenDataLicensed: boolean | null;
  readonly isApprovedImport: boolean | null;
}

export interface ChargingStationProviderAdapter {
  readonly provider: ChargingDirectoryProviderId;
  readonly sourceType: ProviderSourceType;
  readonly capabilities: ChargingProviderCapabilities;
  isConfigured(): boolean;
  fetchPage(request: ChargingFetchRequest, signal?: AbortSignal): Promise<ChargingFetchPageResult>;
  fetchReferenceProviders?(signal?: AbortSignal): Promise<
    | { readonly ok: true; readonly providers: readonly ProviderReferenceDescriptor[]; readonly rawPayloadHash: string }
    | { readonly ok: false; readonly failure: ChargingProviderFailure }
  >;
}
