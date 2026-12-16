import { describe, it, expect } from 'vitest';
import {
  normalizeOcmPoi,
  OcmStationProviderAdapter,
  OCM_PROVIDER_ID,
} from './ocm.adapter.js';
import { QuarantineReasonEnum } from './charging-provider.js';

function validOcmPoi(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ID: 487809,
    UUID: 'D64CE3A4-4D6D-4374-9FC7-4AD65C536259',
    DataProviderID: 1,
    DataProvider: {
      ID: 1,
      Title: 'Open Charge Map Contributors',
      License: 'Licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)',
      IsOpenDataLicensed: true,
      IsApprovedImport: true,
    },
    OperatorInfo: { Title: 'Zeon Charging' },
    StatusType: { Title: 'Operational', IsOperational: true },
    SubmissionStatusTypeID: 200,
    AddressInfo: {
      Title: 'Menu 99',
      AddressLine1: 'NH 44',
      Town: 'Dindigul',
      StateOrProvince: 'Tamil Nadu',
      Postcode: '624001',
      Country: { ISOCode: 'IN' },
      Latitude: 10.337347,
      Longitude: 77.957579,
    },
    Connections: [
      { ConnectionTypeID: 33, ConnectionType: { Title: 'CCS (Type 2)' }, PowerKW: 120, Quantity: 2 },
    ],
    NumberOfPoints: 2,
    DateCreated: '2026-05-02T06:32:00Z',
    DateLastStatusUpdate: '2026-05-02T06:32:00Z',
    DateLastVerified: '2026-05-02T06:32:00Z',
    IsRecentlyVerified: true,
    UsageCost: 'Rs 18/kWh + GST',
    GeneralComments: 'Open 24x7 near food plaza',
    UserComments: [{ UserName: 'private-user', Comment: 'Works well' }],
    MetadataValues: [{ ItemValue: 'internal' }],
    ...overrides,
  };
}

describe('normalizeOcmPoi (boundary validation, mapping & trust)', () => {
  const FIXED_NOW = new Date('2026-11-26T16:40:00Z');

  it('normalizes valid OCM DataProvider ID 1 record without leaking OCM-only fields or fabrications', () => {
    const out = normalizeOcmPoi(validOcmPoi(), { expectedCountryCode: 'IN', now: FIXED_NOW });

    expect(out.ok).toBe(true);
    if (!out.ok) return;

    const r = out.record;
    expect(r.provider).toBe('open_charge_map');
    expect(r.providerStationId).toBe('487809');
    expect(r.providerRecordUuid).toBe('D64CE3A4-4D6D-4374-9FC7-4AD65C536259');
    expect(r.sourceType).toBe('OPEN_CHARGE_MAP');
    expect(r.licenseId).toBe('CC-BY-4.0');
    expect(r.attribution.attributionText).toBe('Open Charge Map Contributors (CC BY 4.0)');
    expect(r.networkName).toBe('Zeon Charging');
    expect(r.connectors).toEqual([
      { connectorType: 'CCS2', powerKw: 120, tariffPerKwh: null, quantity: 2 },
    ]);
    expect(r.maxPowerKw).toBe(120);
    // Mandatory trust rules: never infer verification, availability, tariff, or reservations.
    expect(r.lastVerifiedAt).toBeNull();
    expect(r.availabilityState).toBe('UNKNOWN');
    expect(r.availableSlots).toBeNull();
    expect(r.reportedTotalSlots).toBe(2);
    expect(r.tariffPerKwh).toBeNull();
    expect(r.bookingCapability).toBe('UNKNOWN');
    expect(r.sourceUpdatedAt?.toISOString()).toBe('2026-05-02T06:32:00.000Z');
    expect(r.fetchedAt).toEqual(FIXED_NOW);

    // OCM raw response properties must not leak onto the normalized contract.
    expect(r).not.toHaveProperty('GeneralComments');
    expect(r).not.toHaveProperty('UserComments');
    expect(r).not.toHaveProperty('MetadataValues');
    expect(r).not.toHaveProperty('IsRecentlyVerified');
    expect(r).not.toHaveProperty('DateLastVerified');
  });

  it('handles missing optional fields cleanly without inventing zeroes', () => {
    const out = normalizeOcmPoi(
      validOcmPoi({
        OperatorInfo: null,
        NumberOfPoints: null,
        UsageCost: null,
        DateLastStatusUpdate: null,
        AddressInfo: {
          Title: 'Minimal Site',
          Latitude: 12.9716,
          Longitude: 77.5946,
        },
        Connections: [{ ConnectionTypeID: 25, PowerKW: null, Quantity: null }],
      }),
      { now: FIXED_NOW },
    );

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.record.networkName).toBe('Independent / Unknown');
    expect(out.record.reportedTotalSlots).toBeNull();
    expect(out.record.maxPowerKw).toBeNull();
    expect(out.record.tariffPerKwh).toBeNull();
    expect(out.record.sourceUpdatedAt).toBeNull();
    expect(out.record.connectors).toEqual([
      { connectorType: 'TYPE2', powerKw: null, tariffPerKwh: null, quantity: null },
    ]);
  });

  it('quarantines missing provider identity', () => {
    const out = normalizeOcmPoi(validOcmPoi({ ID: null }), { now: FIXED_NOW });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.quarantine.reason).toBe(QuarantineReasonEnum.MISSING_PROVIDER_IDENTITY);
    }
  });

  it.each([
    ['null coordinates', { Latitude: null, Longitude: 77.5 }],
    ['out of WGS84 range', { Latitude: 95.1, Longitude: 77.5 }],
    ['null island (0,0)', { Latitude: 0, Longitude: 0 }],
    ['string junk', { Latitude: 'NaN', Longitude: 77.5 }],
  ])('quarantines malformed coordinates (%s)', (_label, addrPatch) => {
    const out = normalizeOcmPoi(
      validOcmPoi({ AddressInfo: { Title: 'Bad Coords', ...addrPatch } }),
      { now: FIXED_NOW },
    );
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.quarantine.reason).toBe(QuarantineReasonEnum.INVALID_COORDINATES);
      expect(out.quarantine.providerStationId).toBe('487809');
    }
  });

  it('quarantines out-of-India coordinates (e.g. OCM-301542 Nigeria outlier)', () => {
    const out = normalizeOcmPoi(
      validOcmPoi({
        ID: 301542,
        AddressInfo: { Title: 'Ero G', Country: { ISOCode: 'IN' }, Latitude: 9.357268, Longitude: 11.301994 },
      }),
      { expectedCountryCode: 'IN', now: FIXED_NOW },
    );
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.quarantine.reason).toBe(QuarantineReasonEnum.OUT_OF_COUNTRY_BOUNDS);
      expect(out.quarantine.rawLatitude).toBe(9.357268);
      expect(out.quarantine.rawLongitude).toBe(11.301994);
    }
  });

  it('drops unmapped connectors without coercing them and quarantines when zero mappable connectors remain', () => {
    const out = normalizeOcmPoi(
      validOcmPoi({
        Connections: [
          { ConnectionTypeID: 0, ConnectionType: { Title: 'Unknown' }, PowerKW: 3.3 },
          { ConnectionTypeID: 16, ConnectionType: { Title: 'CEE 3 Pin' }, PowerKW: 3.3 },
        ],
      }),
      { now: FIXED_NOW },
    );
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.quarantine.reason).toBe(QuarantineReasonEnum.INVALID_CONNECTOR_DATA);
    }

    const mixed = normalizeOcmPoi(
      validOcmPoi({
        Connections: [
          { ConnectionTypeID: 0, PowerKW: 3.3 },
          { ConnectionTypeID: 1040, PowerKW: 30 },
        ],
      }),
      { now: FIXED_NOW },
    );
    expect(mixed.ok).toBe(true);
    if (mixed.ok) {
      expect(mixed.record.connectors).toHaveLength(1);
      expect(mixed.record.connectors[0].connectorType).toBe('GB_T');
      expect(mixed.record.rejectedConnectors).toHaveLength(1);
    }
  });

  describe('country code normalization & geographic validation (Objective E)', () => {
    it('normalizes matching lowercase and whitespace-padded country codes cleanly', () => {
      const lower = normalizeOcmPoi(
        validOcmPoi({
          AddressInfo: {
            Title: 'Lowercase Country',
            Country: { ISOCode: ' in ' },
            Latitude: 12.9716,
            Longitude: 77.5946,
          },
        }),
        { expectedCountryCode: 'in', now: FIXED_NOW },
      );
      expect(lower.ok).toBe(true);
      if (lower.ok) {
        expect(lower.record.countryCode).toBe('IN');
      }
    });

    it.each([
      ['NP', 27.7172, 85.324], // Kathmandu — strictly inside India bounding rectangle!
      ['pk', 31.5204, 74.3587], // Lahore — inside India bounding rectangle!
      [' BD ', 23.8103, 90.4125], // Dhaka — inside India bounding rectangle!
      ['LK', 6.9271, 79.8612], // Colombo — inside India bounding rectangle!
    ])(
      'quarantines explicit non-India Country.ISOCode %s even when coordinates fall inside India coarse rectangle',
      (isoCode, lat, lng) => {
        const out = normalizeOcmPoi(
          validOcmPoi({
            AddressInfo: {
              Title: 'Cross-Border Site',
              Country: { ISOCode: isoCode },
              Latitude: lat,
              Longitude: lng,
            },
          }),
          { expectedCountryCode: 'IN', now: FIXED_NOW },
        );
        expect(out.ok).toBe(false);
        if (!out.ok) {
          expect(out.quarantine.reason).toBe(QuarantineReasonEnum.COUNTRY_CODE_MISMATCH);
          expect(out.quarantine.rawLatitude).toBe(lat);
          expect(out.quarantine.rawLongitude).toBe(lng);
        }
      },
    );

    it('keeps missing Country.ISOCode as null (never proof of India) while still running coarse India bounds check', () => {
      const missingInside = normalizeOcmPoi(
        validOcmPoi({
          AddressInfo: {
            Title: 'No Country Inside',
            Country: { ISOCode: '   ' },
            Latitude: 12.9716,
            Longitude: 77.5946,
          },
        }),
        { expectedCountryCode: 'IN', now: FIXED_NOW },
      );
      expect(missingInside.ok).toBe(true);
      if (missingInside.ok) {
        expect(missingInside.record.countryCode).toBeNull();
      }

      const missingOutside = normalizeOcmPoi(
        validOcmPoi({
          AddressInfo: {
            Title: 'No Country Outside',
            Country: null,
            Latitude: 9.357268,
            Longitude: 11.301994,
          },
        }),
        { expectedCountryCode: 'IN', now: FIXED_NOW },
      );
      expect(missingOutside.ok).toBe(false);
      if (!missingOutside.ok) {
        expect(missingOutside.quarantine.reason).toBe(QuarantineReasonEnum.OUT_OF_COUNTRY_BOUNDS);
      }
    });

    it.each(['IND', 'India', '12', 91])(
      'quarantines malformed Country.ISOCode %s as COUNTRY_CODE_MISMATCH',
      (badIso) => {
        const out = normalizeOcmPoi(
          validOcmPoi({
            AddressInfo: {
              Title: 'Malformed Country',
              Country: { ISOCode: badIso },
              Latitude: 12.9716,
              Longitude: 77.5946,
            },
          }),
          { expectedCountryCode: 'IN', now: FIXED_NOW },
        );
        expect(out.ok).toBe(false);
        if (!out.ok) {
          expect(out.quarantine.reason).toBe(QuarantineReasonEnum.COUNTRY_CODE_MISMATCH);
        }
      },
    );

    it('fails closed rather than skipping bounds when expectedCountryCode has no configured bounding filter', () => {
      const out = normalizeOcmPoi(
        validOcmPoi({
          AddressInfo: {
            Title: 'US Site',
            Country: { ISOCode: 'US' },
            Latitude: 37.7749,
            Longitude: -122.4194,
          },
        }),
        { expectedCountryCode: 'US', now: FIXED_NOW },
      );
      expect(out.ok).toBe(false);
      if (!out.ok) {
        expect(out.quarantine.reason).toBe(QuarantineReasonEnum.OUT_OF_COUNTRY_BOUNDS);
      }
    });
  });

  it.each([-10, 5000, '30kw'])('quarantines invalid power (%s)', (badPower) => {
    const out = normalizeOcmPoi(
      validOcmPoi({ Connections: [{ ConnectionTypeID: 33, PowerKW: badPower }] }),
      { now: FIXED_NOW },
    );
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.quarantine.reason).toBe(QuarantineReasonEnum.INVALID_POWER_VALUE);
    }
  });

  it('quarantines non-allowlisted providers like EVee Buddy (115) while preserving raw provenance', () => {
    const out = normalizeOcmPoi(
      validOcmPoi({
        ID: 515758,
        DataProviderID: 115,
        DataProvider: {
          ID: 115,
          Title: 'EVee Buddy',
          License: 'Licensed under CC0 by data sharing agreement',
          IsOpenDataLicensed: true,
          IsApprovedImport: true,
        },
      }),
      { now: FIXED_NOW },
    );
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.quarantine.reason).toBe(QuarantineReasonEnum.UNAPPROVED_PROVIDER_LICENSE);
      expect(out.quarantine.sourceProviderId).toBe('115');
      expect(out.quarantine.providerStationId).toBe('515758');
    }
  });
});

describe('OcmStationProviderAdapter (mocked HTTP boundary)', () => {
  it('sends API key strictly in X-API-Key header and sets reachedEnd only on empty JSON array', async () => {
    const seenCalls: Array<{ url: string; headers: HeadersInit | undefined }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      seenCalls.push({ url: String(input), headers: init?.headers });
      const url = String(input);
      if (url.includes('greaterthanid=0')) {
        return new Response(JSON.stringify([validOcmPoi()]), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    };

    const adapter = new OcmStationProviderAdapter({
      apiKey: 'secret-test-key-value',
      fetch: mockFetch,
      now: () => new Date('2026-11-26T16:45:00Z'),
    });

    expect(adapter.provider).toBe(OCM_PROVIDER_ID);
    expect(adapter.capabilities.providesLiveAvailability).toBe(false);
    expect(adapter.capabilities.providesVerifiedConnectors).toBe(false);

    // Non-empty page < maxResults must NOT assume pagination has reached the end.
    const page1 = await adapter.fetchPage({ countryCode: 'IN', maxResults: 50, cursor: '0' });
    expect(page1.ok).toBe(true);
    if (page1.ok) {
      expect(page1.records).toHaveLength(1);
      expect(page1.reachedEnd).toBe(false);
      expect(page1.nextCursor).toBe('487809');
    }

    const page2 = await adapter.fetchPage({ countryCode: 'IN', maxResults: 50, cursor: '487809' });
    expect(page2.ok).toBe(true);
    if (page2.ok) {
      expect(page2.records).toHaveLength(0);
      expect(page2.reachedEnd).toBe(true);
      expect(page2.hasMore).toBe(false);
    }

    for (const c of seenCalls) {
      expect(c.url).not.toContain('secret-test-key-value');
      expect(c.url).not.toContain('key=');
      expect((c.headers as Record<string, string>)['X-API-Key']).toBe('secret-test-key-value');
    }
  });

  it('classifies HTTP 403 and 429 cleanly without leaking API credentials in error details', async () => {
    const adapter = new OcmStationProviderAdapter({
      apiKey: 'super-secret-leak-check',
      fetch: async () => new Response('Forbidden', { status: 403 }),
    });

    const authRes = await adapter.fetchPage({ countryCode: 'IN', maxResults: 10 });
    expect(authRes.ok).toBe(false);
    if (!authRes.ok) {
      expect(authRes.failure.kind).toBe('AUTH');
      expect(authRes.failure.detail).not.toContain('super-secret-leak-check');
    }

    const rlAdapter = new OcmStationProviderAdapter({
      apiKey: 'super-secret-leak-check',
      fetch: async () => new Response('Too Many Requests', { status: 429, headers: { 'retry-after': '12' } }),
    });
    const rlRes = await rlAdapter.fetchPage({ countryCode: 'IN', maxResults: 10 });
    expect(rlRes.ok).toBe(false);
    if (!rlRes.ok) {
      expect(rlRes.failure.kind).toBe('RATE_LIMITED');
      expect(rlRes.failure.retryAfterMs).toBe(12_000);
    }
  });
});

it('keeps private and unavailable sites out of nearby search and sends the key only as a header',async()=>{
  let params:URLSearchParams|undefined;
  const adapter=new OcmStationProviderAdapter({apiKey:'test-key',fetch:async(url)=>{
    params=new URL(String(url)).searchParams;
    return new Response(JSON.stringify([validOcmPoi(),validOcmPoi({ID:3,UsageType:{Title:'Private - Staff only'}}),validOcmPoi({ID:4,StatusType:{IsOperational:false}})]));
  }});
  const result=await adapter.fetchPage({countryCode:'IN',maxResults:50,nearby:{latitude:10,longitude:78,radiusKm:5}});
  expect(result.ok && result.records.length).toBe(1);
  expect(params?.get('distanceunit')).toBe('km');
  expect(params?.has('greaterthanid')).toBe(false);
  expect(params?.has('key')).toBe(false);
});
