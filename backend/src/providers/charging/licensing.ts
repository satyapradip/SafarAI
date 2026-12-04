/**
 * Explicit Open Charge Map DataProvider allowlist policy (Slice 2.5.27).
 *
 * Neither `IsOpenDataLicensed = true` nor `IsApprovedImport = true` constitutes a commercial reuse
 * grant: OCM reference data contains CC BY-NC-SA 3.0 records (`ID 26`) under both true flags as well
 * as newly added `"CC0 by data sharing agreement"` feeds (`ID 66`, `67`, `115`, `148`) requiring separate
 * legal/contractual review. Therefore, Slice 2.5.27 permits OCM `DataProviderID = 1` ONLY (`CC BY 4.0`).
 */

export interface ApprovedOcmProviderRule {
  readonly id: number;
  readonly expectedTitlePattern: RegExp;
  readonly canonicalLicenseId: 'CC-BY-4.0';
  readonly attributionText: string;
  readonly requiredLicensePattern: RegExp;
}

export interface OcmProviderLicenseInput {
  readonly dataProviderId: number | null | undefined;
  readonly title?: string | null;
  readonly license?: string | null;
  readonly isOpenDataLicensed?: boolean | null;
  readonly isApprovedImport?: boolean | null;
}

export type LicenseRejectionCode =
  | 'MISSING_PROVIDER_ID'
  | 'UNAPPROVED_PROVIDER'
  | 'NON_COMMERCIAL_OR_SHARE_ALIKE'
  | 'PROVIDER_FLAGS_NOT_APPROVED'
  | 'LICENSE_MISMATCH';

export type OcmLicenseDecision =
  | {
      readonly allowed: true;
      readonly dataProviderId: number;
      readonly canonicalLicenseId: string;
      readonly attributionText: string;
    }
  | {
      readonly allowed: false;
      readonly reasonCode: LicenseRejectionCode;
      readonly detail: string;
    };

/** Approved OCM providers for SafarAI Slice 2.5.27 (`DataProvider ID 1` only). */
export const APPROVED_OCM_DATA_PROVIDERS: ReadonlyMap<number, ApprovedOcmProviderRule> = new Map([
  [
    1,
    {
      id: 1,
      expectedTitlePattern: /^open charge map contributors$/i,
      canonicalLicenseId: 'CC-BY-4.0',
      attributionText: 'Open Charge Map Contributors (CC BY 4.0)',
      requiredLicensePattern: /creative commons attribution 4\.0|\bcc[\s-]*by[\s-]*4\.0\b/i,
    },
  ],
]);

/** Providers observed in OCM v3 live data that are explicitly deferred until separate legal review. */
export const DEFERRED_OCM_DATA_PROVIDER_IDS: readonly number[] = Object.freeze([26, 66, 67, 115, 148]);

const DISALLOWED_LICENSE_PATTERNS: readonly RegExp[] = [
  /\bby-nc\b/i,
  /\bnoncommercial\b/i,
  /\bnon-commercial\b/i,
  /\bby-sa\b/i,
  /\bsharealike\b/i,
  /\bshare-alike\b/i,
  /\bodbl\b/i,
];

/**
 * Evaluates whether an OCM `DataProvider` meets SafarAI's strict commercial-reuse allowlist.
 * Fail-closed: unknown, unallowlisted, missing, non-commercial, or share-alike records are rejected.
 */
export function evaluateOcmLicense(
  input: OcmProviderLicenseInput,
  allowlist: ReadonlyMap<number, ApprovedOcmProviderRule> = APPROVED_OCM_DATA_PROVIDERS,
): OcmLicenseDecision {
  if (typeof input.dataProviderId !== 'number' || !Number.isInteger(input.dataProviderId) || input.dataProviderId <= 0) {
    return {
      allowed: false,
      reasonCode: 'MISSING_PROVIDER_ID',
      detail: 'Missing or invalid OCM DataProviderID',
    };
  }

  const rule = allowlist.get(input.dataProviderId);
  if (!rule) {
    return {
      allowed: false,
      reasonCode: 'UNAPPROVED_PROVIDER',
      detail: `OCM DataProviderID ${input.dataProviderId} is not in SafarAI's approved allowlist`,
    };
  }

  const licenseText = (input.license ?? '').trim();
  if (licenseText.length > 0 && DISALLOWED_LICENSE_PATTERNS.some((re) => re.test(licenseText))) {
    return {
      allowed: false,
      reasonCode: 'NON_COMMERCIAL_OR_SHARE_ALIKE',
      detail: `OCM DataProviderID ${input.dataProviderId} carries restrictive NC/SA/ODbL license terms`,
    };
  }

  if (input.isOpenDataLicensed === false || input.isApprovedImport === false) {
    return {
      allowed: false,
      reasonCode: 'PROVIDER_FLAGS_NOT_APPROVED',
      detail: `OCM DataProviderID ${input.dataProviderId} failed open/approved import flag verification`,
    };
  }

  if (licenseText.length > 0 && !rule.requiredLicensePattern.test(licenseText)) {
    return {
      allowed: false,
      reasonCode: 'LICENSE_MISMATCH',
      detail: `OCM DataProviderID ${input.dataProviderId} license text drifted from ${rule.canonicalLicenseId}`,
    };
  }

  if (input.title && !rule.expectedTitlePattern.test(input.title.trim())) {
    return {
      allowed: false,
      reasonCode: 'LICENSE_MISMATCH',
      detail: `OCM DataProviderID ${input.dataProviderId} title drifted unexpectedly`,
    };
  }

  return {
    allowed: true,
    dataProviderId: input.dataProviderId,
    canonicalLicenseId: rule.canonicalLicenseId,
    attributionText: rule.attributionText,
  };
}
