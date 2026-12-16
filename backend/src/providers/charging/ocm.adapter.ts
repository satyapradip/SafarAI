import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ConnectorType } from '@safarai/types';
import {
  ChargingProviderFailureKindEnum,
  QuarantineReasonEnum,
  type ChargingFetchPageResult,
  type ChargingFetchRequest,
  type ChargingProviderCapabilities,
  type ChargingProviderFailure,
  type ChargingStationProviderAdapter,
  type IncomingQuarantineItem,
  type NormalizedConnectorDraft,
  type NormalizedStationRecord,
  type ProviderReferenceDescriptor,
  type QuarantineReasonCode,
  type QuarantineSnapshot,
  type RejectedConnectorRecord,
} from './charging-provider.js';
import { evaluateOcmLicense, type OcmProviderLicenseInput } from './licensing.js';
import {
  getCountryGeoBounds,
  isCoordinateInBounds,
  isValidWgs84Coordinate,
  normalizeIsoCountryCode,
} from '../../domain/charging/quarantine.js';
import { normalizeProviderIdentity } from '../../domain/charging/station-identity.js';

export const OCM_PROVIDER_ID = 'open_charge_map';
export const OCM_DEFAULT_BASE_URL = 'https://api.openchargemap.io/v3';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_PLAUSIBLE_CONNECTOR_KW = 2_000;

/** Verified SafarAI connector mappings for documented OCM `ConnectionTypeID` integers. */
export const OCM_CONNECTOR_TYPE_MAP: ReadonlyMap<number, ConnectorType> = new Map<number, ConnectorType>([
  [1, 'AC_TYPE1'], // Type 1 (J1772)
  [2, 'CHADEMO'], // CHAdeMO
  [25, 'TYPE2'], // Type 2 (Socket Only)
  [33, 'CCS2'], // CCS (Type 2)
  [1036, 'TYPE2'], // Type 2 (Tethered Connector)
  [1040, 'GB_T'], // GB-T DC
]);

const ocmDataProviderSchema = z
  .object({
    ID: z.number().int().optional(),
    Title: z.string().nullable().optional(),
    License: z.string().nullable().optional(),
    IsOpenDataLicensed: z.boolean().nullable().optional(),
    IsApprovedImport: z.boolean().nullable().optional(),
  })
  .passthrough();

const ocmCountrySchema = z
  .object({
    ISOCode: z.unknown().optional(),
  })
  .passthrough();

const ocmAddressInfoSchema = z
  .object({
    Title: z.unknown().optional(),
    AddressLine1: z.unknown().optional(),
    AddressLine2: z.unknown().optional(),
    Town: z.unknown().optional(),
    StateOrProvince: z.unknown().optional(),
    Postcode: z.unknown().optional(),
    Country: ocmCountrySchema.nullable().optional(),
    Latitude: z.unknown().optional(),
    Longitude: z.unknown().optional(),
  })
  .passthrough();

const ocmConnectionSchema = z
  .object({
    ConnectionTypeID: z.unknown().optional(),
    ConnectionType: z.object({ Title: z.unknown().optional() }).passthrough().nullable().optional(),
    PowerKW: z.unknown().optional(),
    Quantity: z.unknown().optional(),
  })
  .passthrough();

const ocmPoiSchema = z
  .object({
    ID: z.unknown().optional(),
    UUID: z.unknown().optional(),
    DataProviderID: z.unknown().optional(),
    DataProvider: ocmDataProviderSchema.nullable().optional(),
    OperatorInfo: z.object({ Title: z.unknown().optional() }).passthrough().nullable().optional(),
    StatusType: z.object({ Title: z.unknown().optional() }).passthrough().nullable().optional(),
    SubmissionStatusTypeID: z.unknown().optional(),
    AddressInfo: ocmAddressInfoSchema.nullable().optional(),
    Connections: z.unknown().optional(),
    NumberOfPoints: z.unknown().optional(),
    DateLastStatusUpdate: z.unknown().optional(),
    DateLastVerified: z.unknown().optional(),
    IsRecentlyVerified: z.unknown().optional(),
    UsageCost: z.unknown().optional(),
  })
  .passthrough();

const ocmReferenceDataSchema = z
  .object({
    DataProviders: z.array(ocmDataProviderSchema),
  })
  .passthrough();

export type OcmNormalizationOutcome =
  | { readonly ok: true; readonly record: NormalizedStationRecord }
  | { readonly ok: false; readonly quarantine: IncomingQuarantineItem };

function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

function cleanText(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function finiteNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  return null;
}

function parseIsoDateOrNull(val: unknown): Date | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? new Date(ms) : null;
}

function sanitizeSnapshot(raw: unknown, idStr: string | null, providerId: string | null, lat: number | null, lng: number | null): QuarantineSnapshot {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const addrObj = obj.AddressInfo && typeof obj.AddressInfo === 'object' ? (obj.AddressInfo as Record<string, unknown>) : {};
  const countryObj = addrObj.Country && typeof addrObj.Country === 'object' ? (addrObj.Country as Record<string, unknown>) : {};
  const rawCountryIso = countryObj.ISOCode;
  return {
    id: idStr,
    dataProviderId: providerId,
    submissionStatusTypeId: typeof obj.SubmissionStatusTypeID === 'number' ? obj.SubmissionStatusTypeID : null,
    countryIsoCode: typeof rawCountryIso === 'string' || typeof rawCountryIso === 'number' ? rawCountryIso : null,
    latitude: lat,
    longitude: lng,
    dateLastStatusUpdate: typeof obj.DateLastStatusUpdate === 'string' ? obj.DateLastStatusUpdate : null,
  };
}

function quarantineItem(args: {
  sourceProviderId: string | null;
  providerStationId: string | null;
  rawName: string | null;
  rawLatitude: number | null;
  rawLongitude: number | null;
  reason: QuarantineReasonCode;
  reasonDetail: string;
  now: Date;
  rawPayloadHash: string | null;
  rawSnapshot: QuarantineSnapshot;
}): OcmNormalizationOutcome {
  return {
    ok: false,
    quarantine: {
      provider: OCM_PROVIDER_ID,
      sourceType: 'OPEN_CHARGE_MAP',
      sourceProviderId: args.sourceProviderId,
      providerStationId: args.providerStationId,
      rawName: args.rawName,
      rawLatitude: args.rawLatitude,
      rawLongitude: args.rawLongitude,
      reason: args.reason,
      reasonDetail: args.reasonDetail,
      detectedAt: args.now,
      rawPayloadHash: args.rawPayloadHash,
      rawSnapshot: args.rawSnapshot,
    },
  };
}

export interface NormalizeOcmOptions {
  readonly expectedCountryCode?: string;
  readonly referenceProviders?: ReadonlyMap<number, ProviderReferenceDescriptor>;
  readonly now?: Date;
}

/**
 * Validates and normalizes one raw OCM POI object at the boundary. Never throws on malformed input
 * and never lets unmapped OCM fields, timestamps, or unapproved providers become trusted domain data.
 */
export function normalizeOcmPoi(raw: unknown, options: NormalizeOcmOptions = {}): OcmNormalizationOutcome {
  const now = options.now ?? new Date();
  const expectedCountryParsed = normalizeIsoCountryCode(
    options.expectedCountryCode === undefined ? 'IN' : options.expectedCountryCode,
  );
  const payloadText = (() => {
    try {
      return JSON.stringify(raw) ?? 'null';
    } catch {
      return 'unserializable';
    }
  })();
  const rawPayloadHash = sha256Hex(payloadText);

  const parsed = ocmPoiSchema.safeParse(raw);
  if (!parsed.success) {
    return quarantineItem({
      sourceProviderId: null,
      providerStationId: null,
      rawName: null,
      rawLatitude: null,
      rawLongitude: null,
      reason: QuarantineReasonEnum.MALFORMED_PAYLOAD,
      reasonDetail: 'Raw OCM POI is not a JSON object',
      now,
      rawPayloadHash,
      rawSnapshot: { parseOk: false },
    });
  }

  const poi = parsed.data;
  const rawIdNum = typeof poi.ID === 'number' && Number.isInteger(poi.ID) && poi.ID > 0 ? poi.ID : null;
  const rawProviderStationId = rawIdNum !== null ? String(rawIdNum) : null;
  const addr = poi.AddressInfo ?? null;
  const rawName = cleanText(addr?.Title, 200);
  const rawLat = finiteNumberOrNull(addr?.Latitude);
  const rawLng = finiteNumberOrNull(addr?.Longitude);
  const dpId =
    typeof poi.DataProviderID === 'number' && Number.isInteger(poi.DataProviderID)
      ? poi.DataProviderID
      : (poi.DataProvider?.ID ?? null);
  const dpIdStr = dpId !== null ? String(dpId) : null;
  const snapshot = sanitizeSnapshot(raw, rawProviderStationId, dpIdStr, rawLat, rawLng);

  if (rawProviderStationId === null) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: null,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.MISSING_PROVIDER_IDENTITY,
      reasonDetail: 'Missing or non-positive numeric OCM POI ID',
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  const identity = normalizeProviderIdentity(OCM_PROVIDER_ID, rawProviderStationId);
  if (!identity.ok || !identity.provider || !identity.providerStationId) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: rawProviderStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.CONFLICTING_PROVIDER_IDENTITY,
      reasonDetail: identity.ok ? 'Empty provider identity' : identity.reason,
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  // Merge `/v3/referencedata` descriptor with inline `DataProvider` metadata if present.
  const refProvider = dpId !== null ? options.referenceProviders?.get(dpId) : undefined;
  const licenseInput: OcmProviderLicenseInput = {
    dataProviderId: dpId,
    title: refProvider?.title ?? poi.DataProvider?.Title ?? null,
    license: refProvider?.license ?? poi.DataProvider?.License ?? null,
    isOpenDataLicensed: refProvider?.isOpenDataLicensed ?? poi.DataProvider?.IsOpenDataLicensed ?? null,
    isApprovedImport: refProvider?.isApprovedImport ?? poi.DataProvider?.IsApprovedImport ?? null,
  };
  const licenseDecision = evaluateOcmLicense(licenseInput);
  if (!licenseDecision.allowed) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.UNAPPROVED_PROVIDER_LICENSE,
      reasonDetail: licenseDecision.detail,
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  if (rawLat === null || rawLng === null || !isValidWgs84Coordinate(rawLat, rawLng)) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.INVALID_COORDINATES,
      reasonDetail: 'Missing, non-finite, null-island, or out-of-range WGS84 coordinates',
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  if (expectedCountryParsed.status !== 'VALID') {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.COUNTRY_CODE_MISMATCH,
      reasonDetail: 'Invalid expectedCountryCode supplied to OCM normalizer',
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  const expectedCountry = expectedCountryParsed.code;
  const poiCountryParsed = normalizeIsoCountryCode(addr?.Country?.ISOCode);
  if (poiCountryParsed.status === 'MALFORMED') {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.COUNTRY_CODE_MISMATCH,
      reasonDetail: `Malformed OCM AddressInfo.Country.ISOCode "${poiCountryParsed.rawValue}"`,
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  if (poiCountryParsed.status === 'VALID' && poiCountryParsed.code !== expectedCountry) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.COUNTRY_CODE_MISMATCH,
      reasonDetail: `OCM AddressInfo.Country.ISOCode "${poiCountryParsed.code}" conflicts with expected country "${expectedCountry}"`,
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  const normalizedCountryCode = poiCountryParsed.status === 'VALID' ? poiCountryParsed.code : null;
  const countryBounds = getCountryGeoBounds(expectedCountry);
  if (!countryBounds) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.OUT_OF_COUNTRY_BOUNDS,
      reasonDetail: `No geographic bounding filter configured for expected country "${expectedCountry}"`,
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  if (!isCoordinateInBounds(rawLat, rawLng, countryBounds)) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.OUT_OF_COUNTRY_BOUNDS,
      reasonDetail: `Coordinates (${rawLat}, ${rawLng}) fall outside coarse geographic bounds for ${expectedCountry}`,
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  if (!Array.isArray(poi.Connections) || poi.Connections.length === 0) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.INVALID_CONNECTOR_DATA,
      reasonDetail: 'POI carries no Connections entries',
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  const connectors: NormalizedConnectorDraft[] = [];
  const rejectedConnectors: RejectedConnectorRecord[] = [];
  let maxPowerKw: number | null = null;

  for (const rawConn of poi.Connections) {
    const connParsed = ocmConnectionSchema.safeParse(rawConn);
    if (!connParsed.success) {
      return quarantineItem({
        sourceProviderId: dpIdStr,
        providerStationId: identity.providerStationId,
        rawName,
        rawLatitude: rawLat,
        rawLongitude: rawLng,
        reason: QuarantineReasonEnum.MALFORMED_PAYLOAD,
        reasonDetail: 'Malformed connector object inside OCM Connections[]',
        now,
        rawPayloadHash,
        rawSnapshot: snapshot,
      });
    }

    const c = connParsed.data;
    const rawPower = c.PowerKW;
    let powerKw: number | null = null;
    if (rawPower !== null && rawPower !== undefined) {
      if (typeof rawPower !== 'number' || !Number.isFinite(rawPower) || rawPower < 0 || rawPower > MAX_PLAUSIBLE_CONNECTOR_KW) {
        return quarantineItem({
          sourceProviderId: dpIdStr,
          providerStationId: identity.providerStationId,
          rawName,
          rawLatitude: rawLat,
          rawLongitude: rawLng,
          reason: QuarantineReasonEnum.INVALID_POWER_VALUE,
          reasonDetail: `Invalid OCM PowerKW value (${String(rawPower)})`,
          now,
          rawPayloadHash,
          rawSnapshot: snapshot,
        });
      }
      // OCM occasionally stores 0 for unknown; never fabricate 0 as power output.
      powerKw = rawPower > 0 ? Number(rawPower.toFixed(2)) : null;
    }

    let quantity: number | null = null;
    if (c.Quantity !== null && c.Quantity !== undefined) {
      if (typeof c.Quantity === 'number' && Number.isInteger(c.Quantity) && c.Quantity > 0) {
        quantity = c.Quantity;
      }
    }

    const connTypeId = typeof c.ConnectionTypeID === 'number' && Number.isInteger(c.ConnectionTypeID) ? c.ConnectionTypeID : null;
    const mappedType = connTypeId !== null ? OCM_CONNECTOR_TYPE_MAP.get(connTypeId) : undefined;
    if (!mappedType) {
      rejectedConnectors.push({
        rawTypeId: connTypeId ?? (c.ConnectionTypeID !== undefined ? String(c.ConnectionTypeID) : null),
        rawTitle: cleanText(c.ConnectionType?.Title, 80),
        rawPowerKw: rawPower ?? null,
        reason: 'UNMAPPED_OR_UNKNOWN_CONNECTOR_TYPE',
      });
      continue;
    }

    connectors.push({
      connectorType: mappedType,
      powerKw,
      // UsageCost prose is never parsed into fake currency numbers.
      tariffPerKwh: null,
      quantity,
    });

    if (powerKw !== null && (maxPowerKw === null || powerKw > maxPowerKw)) {
      maxPowerKw = powerKw;
    }
  }

  if (connectors.length === 0) {
    return quarantineItem({
      sourceProviderId: dpIdStr,
      providerStationId: identity.providerStationId,
      rawName,
      rawLatitude: rawLat,
      rawLongitude: rawLng,
      reason: QuarantineReasonEnum.INVALID_CONNECTOR_DATA,
      reasonDetail: 'No SafarAI-mappable connectors remain after strict enum mapping',
      now,
      rawPayloadHash,
      rawSnapshot: snapshot,
    });
  }

  const addressParts = [
    cleanText(addr?.AddressLine1, 200),
    cleanText(addr?.AddressLine2, 150),
    cleanText(addr?.Town, 100),
    cleanText(addr?.StateOrProvince, 100),
    cleanText(addr?.Postcode, 24),
  ].filter((p): p is string => p !== null);

  const rawOperator = cleanText(poi.OperatorInfo?.Title, 100);
  const networkName = rawOperator && rawOperator !== '(Unknown Operator)' ? rawOperator : 'Independent / Unknown';
  const reportedTotalSlots =
    typeof poi.NumberOfPoints === 'number' && Number.isInteger(poi.NumberOfPoints) && poi.NumberOfPoints > 0
      ? poi.NumberOfPoints
      : null;

  const record: NormalizedStationRecord = {
    provider: identity.provider,
    providerStationId: identity.providerStationId,
    providerRecordUuid: cleanText(poi.UUID, 64),
    sourceType: 'OPEN_CHARGE_MAP',
    sourceName: licenseDecision.attributionText.slice(0, 100),
    licenseId: licenseDecision.canonicalLicenseId,
    attribution: {
      sourceProviderId: dpIdStr,
      sourceProviderTitle: cleanText(licenseInput.title, 100) ?? 'Open Charge Map Contributors',
      licenseId: licenseDecision.canonicalLicenseId,
      licenseText: cleanText(licenseInput.license, 250),
      isOpenDataLicensed: licenseInput.isOpenDataLicensed ?? null,
      isApprovedImport: licenseInput.isApprovedImport ?? null,
      attributionText: licenseDecision.attributionText,
      rawPayloadHash,
    },
    name: rawName ?? `OCM Station ${identity.providerStationId}`,
    networkName,
    address: addressParts.length > 0 ? addressParts.join(', ') : (rawName ?? 'India'),
    town: cleanText(addr?.Town, 100),
    stateOrProvince: cleanText(addr?.StateOrProvince, 100),
    countryCode: normalizedCountryCode,
    latitude: Number(rawLat.toFixed(6)),
    longitude: Number(rawLng.toFixed(6)),
    maxPowerKw,
    tariffPerKwh: null,
    reportedTotalSlots,
    availabilityState: 'UNKNOWN',
    availableSlots: null,
    bookingCapability: 'UNKNOWN',
    upstreamStatusTitle: cleanText(poi.StatusType?.Title, 64),
    connectors,
    rejectedConnectors,
    sourceUpdatedAt: parseIsoDateOrNull(poi.DateLastStatusUpdate),
    fetchedAt: now,
    // MANDATORY TRUST RULE: never set lastVerifiedAt from OCM DateLastVerified / IsRecentlyVerified.
    lastVerifiedAt: null,
  };

  return { ok: true, record };
}

export interface OcmAdapterOptions {
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
  readonly timeoutMs?: number;
  readonly referenceProviders?: ReadonlyMap<number, ProviderReferenceDescriptor>;
}

function classifyOcmHttpStatus(status: number, retryAfterHeader: string | null): ChargingProviderFailure | null {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403) {
    return { kind: ChargingProviderFailureKindEnum.AUTH, detail: `OCM API rejected credentials (HTTP ${status})`, httpStatus: status };
  }
  if (status === 429) {
    const secs = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const retryAfterMs = Number.isFinite(secs) && secs >= 0 ? secs * 1000 : undefined;
    return {
      kind: ChargingProviderFailureKindEnum.RATE_LIMITED,
      detail: 'OCM API rate limited request (HTTP 429)',
      httpStatus: 429,
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
    };
  }
  if (status >= 500) {
    return { kind: ChargingProviderFailureKindEnum.HTTP_5XX, detail: `OCM API server error (HTTP ${status})`, httpStatus: status };
  }
  return { kind: ChargingProviderFailureKindEnum.HTTP_4XX, detail: `OCM API client error (HTTP ${status})`, httpStatus: status };
}

/**
 * Open Charge Map REST v3 adapter boundary. Passes `OPEN_CHARGE_MAP_API_KEY` exclusively via
 * `X-API-Key` header (never URL query params) and never leaks keys or raw response types.
 */
export class OcmStationProviderAdapter implements ChargingStationProviderAdapter {
  readonly provider = OCM_PROVIDER_ID;
  readonly sourceType = 'OPEN_CHARGE_MAP' as const;
  readonly capabilities: ChargingProviderCapabilities = Object.freeze({
    supportsKeysetPagination: true,
    supportsIncrementalSince: true,
    supportsDeletionTombstones: false,
    providesLiveAvailability: false,
    providesVerifiedConnectors: false,
    providesTariffs: false,
    providesReservations: false,
  });

  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly nowImpl: () => Date;
  private readonly timeoutMs: number;
  private referenceProviders?: ReadonlyMap<number, ProviderReferenceDescriptor>;

  constructor(private readonly options: OcmAdapterOptions) {
    this.baseUrl = (options.baseUrl ?? OCM_DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.nowImpl = options.now ?? (() => new Date());
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.referenceProviders = options.referenceProviders;
  }

  isConfigured(): boolean {
    return this.options.apiKey.trim().length > 0 && this.baseUrl.length > 0;
  }

  async fetchReferenceProviders(signal?: AbortSignal): Promise<
    | { readonly ok: true; readonly providers: readonly ProviderReferenceDescriptor[]; readonly rawPayloadHash: string }
    | { readonly ok: false; readonly failure: ChargingProviderFailure }
  > {
    if (!this.isConfigured()) {
      return {
        ok: false,
        failure: { kind: ChargingProviderFailureKindEnum.NOT_CONFIGURED, detail: 'OPEN_CHARGE_MAP_API_KEY is not configured' },
      };
    }

    const res = await this.getJson(`${this.baseUrl}/referencedata`, signal);
    if (!res.ok) return res;

    const parsed = ocmReferenceDataSchema.safeParse(res.json);
    if (!parsed.success) {
      return {
        ok: false,
        failure: { kind: ChargingProviderFailureKindEnum.INVALID_RESPONSE, detail: 'OCM /v3/referencedata payload failed schema check' },
      };
    }

    const providers: ProviderReferenceDescriptor[] = [];
    const map = new Map<number, ProviderReferenceDescriptor>();
    for (const dp of parsed.data.DataProviders) {
      if (typeof dp.ID !== 'number' || !Number.isInteger(dp.ID) || dp.ID <= 0) continue;
      const desc: ProviderReferenceDescriptor = {
        sourceProviderId: String(dp.ID),
        title: (dp.Title ?? '').trim() || `Provider ${dp.ID}`,
        license: dp.License ?? null,
        isOpenDataLicensed: dp.IsOpenDataLicensed ?? null,
        isApprovedImport: dp.IsApprovedImport ?? null,
      };
      providers.push(desc);
      map.set(dp.ID, desc);
    }
    this.referenceProviders = map;
    return { ok: true, providers, rawPayloadHash: res.rawPayloadHash };
  }

  async fetchPage(request: ChargingFetchRequest, signal?: AbortSignal): Promise<ChargingFetchPageResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        failure: { kind: ChargingProviderFailureKindEnum.NOT_CONFIGURED, detail: 'OPEN_CHARGE_MAP_API_KEY is not configured' },
      };
    }

    const parsedCountryReq = normalizeIsoCountryCode(request.countryCode);
    if (parsedCountryReq.status !== 'VALID') {
      return {
        ok: false,
        failure: { kind: ChargingProviderFailureKindEnum.HTTP_4XX, detail: 'Invalid ISO countryCode requested' },
      };
    }

    const params = new URLSearchParams({
      countrycode: parsedCountryReq.code,
      sortby: 'id_asc',
      greaterthanid: request.cursor ?? '0',
      maxresults: String(request.maxResults),
      compact: 'false',
      verbose: 'false',
    });
    if (request.nearby) {
      params.delete('sortby');
      params.delete('greaterthanid');
      params.set('opendata','true');
      if ('polyline' in request.nearby) params.set('polyline',request.nearby.polyline);
      else {
        params.set('latitude',String(request.nearby.latitude));
        params.set('longitude',String(request.nearby.longitude));
      }
      params.set('distance', String(request.nearby.radiusKm));
      params.set('distanceunit', 'km');
    }
    if (request.modifiedSince) {
      params.set('modifiedsince', request.modifiedSince.toISOString());
    }

    const res = await this.getJson(`${this.baseUrl}/poi/?${params.toString()}`, signal);
    if (!res.ok) return res;

    if (!Array.isArray(res.json)) {
      return {
        ok: false,
        failure: { kind: ChargingProviderFailureKindEnum.INVALID_RESPONSE, detail: 'OCM /v3/poi response must be a JSON array' },
      };
    }

    const now = this.nowImpl();
    const records: NormalizedStationRecord[] = [];
    const quarantined: IncomingQuarantineItem[] = [];
    let maxSeenId = 0;
    let sourceWatermark: Date | null = null;

    for (const item of res.json) {
      const idVal =
        item && typeof item === 'object' && typeof (item as { ID?: unknown }).ID === 'number'
          ? (item as { ID: number }).ID
          : null;
      if (idVal !== null && Number.isInteger(idVal) && idVal > maxSeenId) {
        maxSeenId = idVal;
      }

      // Exclude explicitly private, planned and non-operational sites from public discovery.
      const access = z.object({ UsageType: z.object({ Title: z.string().nullish() }).nullish(), StatusType: z.object({ IsOperational: z.boolean().nullish() }).nullish() }).safeParse(item);
      if (!access.success || (/private|staff only|residential/i.test(access.data.UsageType?.Title ?? '') || access.data.StatusType?.IsOperational === false)) continue;
      const norm = normalizeOcmPoi(item, {
        expectedCountryCode: request.countryCode,
        referenceProviders: this.referenceProviders,
        now,
      });

      if (norm.ok) {
        records.push(norm.record);
        if (norm.record.sourceUpdatedAt && (!sourceWatermark || norm.record.sourceUpdatedAt > sourceWatermark)) {
          sourceWatermark = norm.record.sourceUpdatedAt;
        }
      } else {
        quarantined.push(norm.quarantine);
      }
    }

    const reachedEnd = res.json.length === 0;
    const nextCursor = !reachedEnd && maxSeenId > 0 ? String(maxSeenId) : null;

    return {
      ok: true,
      records,
      quarantined,
      nextCursor,
      reachedEnd,
      hasMore: !reachedEnd && nextCursor !== null,
      sourceWatermark,
      httpStatus: res.status,
      bytes: res.bytes,
      rawPayloadHash: res.rawPayloadHash,
    };
  }

  private async getJson(
    url: string,
    externalSignal?: AbortSignal,
  ): Promise<
    | { readonly ok: true; readonly status: number; readonly json: unknown; readonly bytes: number; readonly rawPayloadHash: string }
    | { readonly ok: false; readonly failure: ChargingProviderFailure }
  > {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await this.fetchImpl(url, {
        method: 'GET',
        signal: controller.signal,
        redirect: 'error',
        headers: {
          'X-API-Key': this.options.apiKey.trim(),
          'User-Agent': 'SafarAI-ChargingDirectory/1.0',
          Accept: 'application/json',
        },
      });
      const failure = classifyOcmHttpStatus(response.status, response.headers.get('retry-after'));
      if (failure) {
        await response.body?.cancel().catch(() => undefined);
        return { ok: false, failure };
      }

      const maxBytes = 2 * 1024 * 1024;
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let bytes = 0;
      let text = '';
      if (reader) {
        try {
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            bytes += chunk.value.byteLength;
            if (bytes > maxBytes) {
              await reader.cancel().catch(() => undefined);
              return {
                ok: false,
                failure: { kind: ChargingProviderFailureKindEnum.INVALID_RESPONSE, detail: 'OCM response exceeded the byte limit' },
              };
            }
            text += decoder.decode(chunk.value, { stream: true });
          }
          text += decoder.decode();
        } finally {
          reader.releaseLock();
        }
      }

      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return {
          ok: false,
          failure: { kind: ChargingProviderFailureKindEnum.INVALID_RESPONSE, detail: 'OCM returned malformed JSON', httpStatus: response.status },
        };
      }

      return {
        ok: true,
        status: response.status,
        json,
        bytes,
        rawPayloadHash: sha256Hex(text),
      };
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'))) {
        return {
          ok: false,
          failure: { kind: ChargingProviderFailureKindEnum.TIMEOUT, detail: `OCM request timed out after ${this.timeoutMs} ms` },
        };
      }
      return {
        ok: false,
        failure: { kind: ChargingProviderFailureKindEnum.NETWORK, detail: 'OCM endpoint unreachable' },
      };
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
