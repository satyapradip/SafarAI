import type { ProviderSourceType, StationStatus } from '@safarai/types';
import { isStationProtectedFromSource } from './quarantine.js';

/**
 * Conservative provider scan and station reconciliation lifecycle (Slice 2.5.27B).
 *
 * Rules:
 * - Only a `FULL_SNAPSHOT` scan where `outcome === 'COMPLETED'`, `isComplete === true`,
 *   `startedFromBeginning === true`, `reachedEnd === true`, `pagesFetched > 0`, `pagesFailed === 0`,
 *   `processingFailed === false`, and a valid `scanCompletedAt` exist may advance missing counts.
 * - `INCREMENTAL_DELTA`, `BOUNDED_SAMPLE`, partial, failed, or non-terminal scans NEVER mark missing.
 * - Admin-owned, manual `(null, null)` / `MANUAL_VERIFIED`, trusted-verified (`lastVerifiedAt != null`),
 *   higher-trust source rows, and manually maintained `OFFLINE` stations are NEVER deactivated.
 * - Requires BOTH repeated consecutive missing full scans (default `3`) AND elapsed grace period
 *   (default `14` days) before soft-deactivating listing `status` to `OFFLINE`.
 * - Never triggers physical `DELETE`; last observed provenance and connectors stay intact.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const ProviderScanKindEnum = {
  FULL_SNAPSHOT: 'FULL_SNAPSHOT',
  INCREMENTAL_DELTA: 'INCREMENTAL_DELTA',
  BOUNDED_SAMPLE: 'BOUNDED_SAMPLE',
} as const;

export type ProviderScanKind = (typeof ProviderScanKindEnum)[keyof typeof ProviderScanKindEnum];

export const ProviderScanOutcomeEnum = {
  COMPLETED: 'COMPLETED',
  PARTIAL: 'PARTIAL',
  TIMED_OUT: 'TIMED_OUT',
  RATE_LIMITED: 'RATE_LIMITED',
  FAILED: 'FAILED',
  MALFORMED: 'MALFORMED',
  INCOMPLETE_PAGINATION: 'INCOMPLETE_PAGINATION',
  INTERRUPTED: 'INTERRUPTED',
} as const;

export type ProviderScanOutcome = (typeof ProviderScanOutcomeEnum)[keyof typeof ProviderScanOutcomeEnum];

export const StationReconciliationStateEnum = {
  ACTIVE: 'ACTIVE',
  MISSING_GRACE: 'MISSING_GRACE',
  SOFT_DEACTIVATED: 'SOFT_DEACTIVATED',
} as const;

export type StationReconciliationState =
  (typeof StationReconciliationStateEnum)[keyof typeof StationReconciliationStateEnum];

export interface ReconciliationPolicy {
  readonly requiredConsecutiveCompleteScans: number;
  readonly gracePeriodDays: number;
}

export const DEFAULT_RECONCILIATION_POLICY: ReconciliationPolicy = Object.freeze({
  requiredConsecutiveCompleteScans: 3,
  gracePeriodDays: 14,
});

export interface ScanCompletenessEvidence {
  readonly scanKind?: ProviderScanKind | null;
  readonly outcome?: ProviderScanOutcome | null;
  readonly isComplete?: boolean | null;
  readonly startedFromBeginning?: boolean | null;
  readonly cursorIn?: string | null;
  readonly reachedEnd?: boolean | null;
  readonly allPagesSucceeded?: boolean | null;
  readonly pagesFetched?: number | null;
  readonly pagesFailed?: number | null;
  readonly processingFailed?: boolean | null;
  readonly scanCompletedAt?: Date | null;
}

/**
 * Fails closed unless every precondition for a complete provider full-snapshot traversal holds:
 * `FULL_SNAPSHOT`, `COMPLETED`, `isComplete === true`, began at start of snapshot (`startedFromBeginning`
 * and empty/`'0'` initial cursor), terminal empty page (`reachedEnd`), all pages succeeded (`pagesFetched > 0`,
 * `pagesFailed === 0`, zero processing error), and valid `scanCompletedAt`.
 */
export function isScanEligibleForMissingReconciliation(
  scan: ScanCompletenessEvidence | null | undefined,
): boolean {
  if (!scan) return false;
  if (scan.scanKind !== ProviderScanKindEnum.FULL_SNAPSHOT) return false;
  if (scan.outcome !== ProviderScanOutcomeEnum.COMPLETED) return false;
  if (scan.isComplete !== true) return false;
  if (scan.startedFromBeginning !== true) return false;
  if (scan.cursorIn !== undefined && scan.cursorIn !== null && scan.cursorIn !== '' && scan.cursorIn !== '0') {
    return false;
  }
  if (scan.reachedEnd !== true) return false;
  if (scan.allPagesSucceeded !== true) return false;
  if (typeof scan.pagesFetched !== 'number' || !Number.isInteger(scan.pagesFetched) || scan.pagesFetched <= 0) {
    return false;
  }
  if (scan.pagesFailed !== 0) return false;
  if (scan.processingFailed !== false) return false;
  if (!(scan.scanCompletedAt instanceof Date) || !Number.isFinite(scan.scanCompletedAt.getTime())) {
    return false;
  }
  return true;
}

export type ReconciliationProtectionReason =
  | 'ADMIN_OWNED'
  | 'MANUAL_IDENTITY'
  | 'TRUSTED_VERIFICATION'
  | 'HIGHER_TRUST_SOURCE'
  | 'MANUALLY_OFFLINE';

export interface StationReconciliationSnapshot {
  readonly provider: string | null;
  readonly providerStationId: string | null;
  readonly adminUserId: string | null;
  readonly sourceType: ProviderSourceType;
  readonly lastVerifiedAt: Date | null;
  readonly status: StationStatus;
  readonly reconciliationState: StationReconciliationState;
  readonly missedScanCount: number;
  readonly lastSeenInScanAt: Date | null;
  readonly missingSince: Date | null;
  readonly softDeactivatedAt: Date | null;
}

/**
 * Evaluates whether an existing station is protected from external directory missing-scan reconciliation.
 * Checks ownership, manual identity, independent verification, source trust rank, and manual `OFFLINE`.
 */
export function evaluateReconciliationProtection(
  station: Pick<
    StationReconciliationSnapshot,
    'provider' | 'providerStationId' | 'adminUserId' | 'sourceType' | 'lastVerifiedAt' | 'status' | 'reconciliationState'
  >,
  reconcilingSourceType?: ProviderSourceType,
): { readonly protected: true; readonly reason: ReconciliationProtectionReason } | { readonly protected: false; readonly reason: null } {
  if (station.adminUserId !== null) {
    return { protected: true, reason: 'ADMIN_OWNED' };
  }
  if (
    station.provider === null ||
    station.providerStationId === null ||
    station.sourceType === 'MANUAL_VERIFIED'
  ) {
    return { protected: true, reason: 'MANUAL_IDENTITY' };
  }
  if (station.lastVerifiedAt !== null) {
    return { protected: true, reason: 'TRUSTED_VERIFICATION' };
  }
  if (
    reconcilingSourceType !== undefined &&
    isStationProtectedFromSource(
      {
        adminUserId: station.adminUserId,
        lastVerifiedAt: station.lastVerifiedAt,
        sourceType: station.sourceType,
      },
      reconcilingSourceType,
    )
  ) {
    return { protected: true, reason: 'HIGHER_TRUST_SOURCE' };
  }
  if (station.status === 'OFFLINE' && station.reconciliationState !== StationReconciliationStateEnum.SOFT_DEACTIVATED) {
    return { protected: true, reason: 'MANUALLY_OFFLINE' };
  }
  return { protected: false, reason: null };
}

export interface ReconciliationDecision {
  readonly changed: boolean;
  readonly blockedByProtection: boolean;
  readonly protectionReason: ReconciliationProtectionReason | null;
  readonly nextStatus: StationStatus;
  readonly nextReconciliationState: StationReconciliationState;
  readonly nextMissedScanCount: number;
  readonly nextLastSeenInScanAt: Date | null;
  readonly nextMissingSince: Date | null;
  readonly nextSoftDeactivatedAt: Date | null;
  readonly physicalDelete: false;
  readonly restoredFromSoftDeactivation: boolean;
}

function unchanged(
  current: StationReconciliationSnapshot,
  protectionReason: ReconciliationProtectionReason | null = null,
): ReconciliationDecision {
  return {
    changed: false,
    blockedByProtection: protectionReason !== null,
    protectionReason,
    nextStatus: current.status,
    nextReconciliationState: current.reconciliationState,
    nextMissedScanCount: current.missedScanCount,
    nextLastSeenInScanAt: current.lastSeenInScanAt,
    nextMissingSince: current.missingSince,
    nextSoftDeactivatedAt: current.softDeactivatedAt,
    physicalDelete: false,
    restoredFromSoftDeactivation: false,
  };
}

/** Evaluates how one scan updates a provider-tracked station's lifecycle state without deleting it. */
export function evaluateStationReconciliation(
  current: StationReconciliationSnapshot,
  args: {
    readonly observedInScan: boolean;
    readonly scan: ScanCompletenessEvidence;
    readonly reconcilingSourceType?: ProviderSourceType;
    readonly policy?: ReconciliationPolicy;
  },
): ReconciliationDecision {
  const protection = evaluateReconciliationProtection(current, args.reconcilingSourceType);
  if (protection.protected) {
    return unchanged(current, protection.reason);
  }

  const policy = args.policy ?? DEFAULT_RECONCILIATION_POLICY;
  const now = args.scan.scanCompletedAt ?? null;

  if (args.observedInScan) {
    if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return unchanged(current);
    const wasSoftDeactivated =
      current.reconciliationState === StationReconciliationStateEnum.SOFT_DEACTIVATED &&
      current.status === 'OFFLINE';

    return {
      changed: true,
      blockedByProtection: false,
      protectionReason: null,
      nextStatus: wasSoftDeactivated ? 'ACTIVE' : current.status,
      nextReconciliationState: StationReconciliationStateEnum.ACTIVE,
      nextMissedScanCount: 0,
      nextLastSeenInScanAt: now,
      nextMissingSince: null,
      nextSoftDeactivatedAt: null,
      physicalDelete: false,
      restoredFromSoftDeactivation: wasSoftDeactivated,
    };
  }

  // Absent from scan: incremental, bounded, incomplete, partial, failed, or non-terminal scans do nothing.
  if (!isScanEligibleForMissingReconciliation(args.scan) || !now) {
    return unchanged(current);
  }

  const nextMissed = current.missedScanCount + 1;
  const nextMissingSince = current.missingSince ?? now;
  const elapsedMs = now.getTime() - nextMissingSince.getTime();
  const graceReached = elapsedMs >= policy.gracePeriodDays * MS_PER_DAY;
  const scansReached = nextMissed >= policy.requiredConsecutiveCompleteScans;

  if (scansReached && graceReached) {
    return {
      changed: true,
      blockedByProtection: false,
      protectionReason: null,
      nextStatus: 'OFFLINE',
      nextReconciliationState: StationReconciliationStateEnum.SOFT_DEACTIVATED,
      nextMissedScanCount: nextMissed,
      nextLastSeenInScanAt: current.lastSeenInScanAt,
      nextMissingSince,
      nextSoftDeactivatedAt: current.softDeactivatedAt ?? now,
      physicalDelete: false,
      restoredFromSoftDeactivation: false,
    };
  }

  return {
    changed: true,
    blockedByProtection: false,
    protectionReason: null,
    nextStatus: current.status,
    nextReconciliationState: StationReconciliationStateEnum.MISSING_GRACE,
    nextMissedScanCount: nextMissed,
    nextLastSeenInScanAt: current.lastSeenInScanAt,
    nextMissingSince,
    nextSoftDeactivatedAt: null,
    physicalDelete: false,
    restoredFromSoftDeactivation: false,
  };
}
