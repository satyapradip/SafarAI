import { describe, it, expect } from 'vitest';
import {
  APPROVED_OCM_DATA_PROVIDERS,
  DEFERRED_OCM_DATA_PROVIDER_IDS,
  evaluateOcmLicense,
} from './licensing.js';

describe('OCM provider licence allowlist policy (Slice 2.5.27)', () => {
  it('accepts OCM DataProvider ID 1 (CC BY 4.0) strictly', () => {
    expect([...APPROVED_OCM_DATA_PROVIDERS.keys()]).toEqual([1]);

    const res = evaluateOcmLicense({
      dataProviderId: 1,
      title: 'Open Charge Map Contributors',
      license: 'Licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)',
      isOpenDataLicensed: true,
      isApprovedImport: true,
    });

    expect(res).toEqual({
      allowed: true,
      dataProviderId: 1,
      canonicalLicenseId: 'CC-BY-4.0',
      attributionText: 'Open Charge Map Contributors (CC BY 4.0)',
    });
  });

  it.each([
    [66, 'Salzer Electronics Limited', 'Licensed under CC0 by data sharing agreement'],
    [67, 'ChargeX', 'Licensed under CC0 by data sharing agreement'],
    [115, 'EVee Buddy', 'Licensed under CC0 by data sharing agreement'],
    [148, 'FLASH HUB', 'Licensed under CC0 by data sharing agreement'],
  ])(
    'rejects deferred OCM provider ID %i (%s) even when IsOpenDataLicensed and IsApprovedImport are true',
    (id, title, license) => {
      expect(DEFERRED_OCM_DATA_PROVIDER_IDS).toContain(id);

      const res = evaluateOcmLicense({
        dataProviderId: id,
        title,
        license,
        isOpenDataLicensed: true,
        isApprovedImport: true,
      });

      expect(res.allowed).toBe(false);
      if (!res.allowed) {
        expect(res.reasonCode).toBe('UNAPPROVED_PROVIDER');
      }
    },
  );

  it('rejects ID 26 Oplaadpalen.nl (CC BY-NC-SA 3.0) despite both boolean OCM flags being true', () => {
    const res = evaluateOcmLicense({
      dataProviderId: 26,
      title: 'Oplaadpalen.nl',
      license: 'Licensed under Attribution-NonCommercial-ShareAlike 3.0 : http://creativecommons.org/licenses/by-nc-sa/3.0/',
      isOpenDataLicensed: true,
      isApprovedImport: true,
    });

    expect(res.allowed).toBe(false);
  });

  it.each([null, undefined, 0, -1, 130, 999999])(
    'fails closed on missing or unknown provider ID %s',
    (badId) => {
      const res = evaluateOcmLicense({
        dataProviderId: badId as number | null | undefined,
        license: 'Creative Commons Attribution 4.0',
        isOpenDataLicensed: true,
        isApprovedImport: true,
      });
      expect(res.allowed).toBe(false);
    },
  );

  it('rejects provider ID 1 if its boolean flags are revoked or its licence text changes to NC/SA', () => {
    expect(
      evaluateOcmLicense({
        dataProviderId: 1,
        license: 'CC BY-NC 4.0',
        isOpenDataLicensed: true,
        isApprovedImport: true,
      }),
    ).toMatchObject({ allowed: false, reasonCode: 'NON_COMMERCIAL_OR_SHARE_ALIKE' });

    expect(
      evaluateOcmLicense({
        dataProviderId: 1,
        license: 'Licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)',
        isOpenDataLicensed: false,
        isApprovedImport: true,
      }),
    ).toMatchObject({ allowed: false, reasonCode: 'PROVIDER_FLAGS_NOT_APPROVED' });
  });
});
