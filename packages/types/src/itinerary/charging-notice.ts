import { z } from 'zod';
import { ChargingOutcomeEnum } from '../plan/charging.js';
import {
  PLAN_FAILURE_CODES,
  PLAN_SECTION_ISSUE_CODES,
  PLAN_UNAVAILABLE_CODES,
  PlanIssueCodeEnum,
  PlanSectionStatusEnum,
  planIssueCodeSchema,
  type PlanIssueCode,
} from '../plan/status.js';
import type { ChargingSection } from '../plan/trip-plan.js';
import { chargingRequirementSchema, type EnergyAssessment } from '../route/index.js';

/**
 * Itinerary charging notice (B6, DEC-055): a deterministic projection of the itinerary's canonical
 * charging section (DEC-051) and energy assessment (DEC-048), plus whether the energy inputs behind
 * them are authoritative. It is built by the backend, never by AI output, and carries no stops,
 * candidates or copy of its own: those stay in `charging` and in the charging UI state (DEC-054).
 *
 * - `vehicleInputsConfirmed: false` = the energy result was computed from assumed inputs (DEC-054(5)),
 *   so no charging statement may be made from it; null for a non-EV trip.
 * - Every value reuses the canonical enums; nothing here is a new charging state.
 */

const NOTICE_SECTION_STATUSES = [
  PlanSectionStatusEnum.READY,
  PlanSectionStatusEnum.STALE,
  PlanSectionStatusEnum.FAILED,
  PlanSectionStatusEnum.UNAVAILABLE,
  PlanSectionStatusEnum.NOT_APPLICABLE,
] as const;

const DATA_STATUSES: readonly string[] = [PlanSectionStatusEnum.READY, PlanSectionStatusEnum.STALE];
const CHARGING_CODES: readonly PlanIssueCode[] = PLAN_SECTION_ISSUE_CODES.CHARGING;
const FAILURE_CODES: readonly PlanIssueCode[] = PLAN_FAILURE_CODES;
const UNAVAILABLE_CODES: readonly PlanIssueCode[] = PLAN_UNAVAILABLE_CODES;

export const itineraryChargingNoticeSchema = z
  .object({
    /** The charging section's status (terminal states only). */
    sectionStatus: z.enum(NOTICE_SECTION_STATUSES),
    /** The charging plan's outcome for READY / STALE; otherwise null. */
    outcome: z.nativeEnum(ChargingOutcomeEnum).nullable(),
    /** The section's error code (FAILED) or reason code (UNAVAILABLE, NOT_APPLICABLE); otherwise null. */
    issueCode: planIssueCodeSchema.nullable(),
    /** The energy assessment's charging requirement; null for a non-EV trip. */
    chargingRequirement: chargingRequirementSchema.nullable(),
    /** false = computed from assumed energy inputs; null for a non-EV trip. */
    vehicleInputsConfirmed: z.boolean().nullable(),
  })
  .strict()
  .superRefine((n, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    const hasData = DATA_STATUSES.includes(n.sectionStatus);
    const notApplicable = n.sectionStatus === PlanSectionStatusEnum.NOT_APPLICABLE;
    if (hasData !== (n.outcome !== null)) {
      issue('outcome', 'an outcome is present exactly for a READY or STALE section');
    }
    if (hasData === (n.issueCode !== null)) {
      issue('issueCode', 'an issue code is present exactly for a FAILED, UNAVAILABLE or NOT_APPLICABLE section');
    }
    if (notApplicable !== (n.issueCode === PlanIssueCodeEnum.NON_EV_MODE)) {
      issue('issueCode', 'NON_EV_MODE is the code of, and only of, a NOT_APPLICABLE section');
    }
    if (notApplicable !== (n.chargingRequirement === null)) {
      issue('chargingRequirement', 'the charging requirement is null exactly for a non-EV (NOT_APPLICABLE) trip');
    }
    if (notApplicable !== (n.vehicleInputsConfirmed === null)) {
      issue('vehicleInputsConfirmed', 'vehicleInputsConfirmed is null exactly for a non-EV (NOT_APPLICABLE) trip');
    }
    if (n.issueCode !== null && n.sectionStatus === PlanSectionStatusEnum.FAILED) {
      if (!FAILURE_CODES.includes(n.issueCode) || !CHARGING_CODES.includes(n.issueCode)) {
        issue('issueCode', `${n.issueCode} is not a charging failure code`);
      }
    }
    if (n.issueCode !== null && n.sectionStatus === PlanSectionStatusEnum.UNAVAILABLE) {
      if (!UNAVAILABLE_CODES.includes(n.issueCode) || !CHARGING_CODES.includes(n.issueCode)) {
        issue('issueCode', `${n.issueCode} is not a charging unavailability code`);
      }
    }
    if (n.outcome === ChargingOutcomeEnum.NOT_REQUIRED && n.chargingRequirement !== 'NOT_REQUIRED') {
      issue('outcome', 'charging can be NOT_REQUIRED only when the energy assessment is NOT_REQUIRED');
    }
  });
export type ItineraryChargingNotice = z.infer<typeof itineraryChargingNoticeSchema>;

export interface ItineraryChargingNoticeInput {
  charging: ChargingSection;
  /** null only for a non-EV trip. */
  energyAssessment: EnergyAssessment | null;
  /** Whether the energy inputs behind the result are authoritative; ignored (null) for a non-EV trip. */
  vehicleInputsConfirmed: boolean;
}

/**
 * The notice for a charging section and energy assessment. Pure; never throws. An inconsistent input
 * yields a notice that fails `itineraryChargingNoticeSchema`, never a plausible one.
 */
export function itineraryChargingNotice(input: ItineraryChargingNoticeInput): ItineraryChargingNotice {
  const { charging, energyAssessment } = input;
  const common = {
    chargingRequirement: energyAssessment === null ? null : energyAssessment.chargingRequirement,
    vehicleInputsConfirmed: energyAssessment === null ? null : input.vehicleInputsConfirmed,
  };
  switch (charging.status) {
    case PlanSectionStatusEnum.READY:
    case PlanSectionStatusEnum.STALE:
      return { sectionStatus: charging.status, outcome: charging.data.outcome, issueCode: null, ...common };
    case PlanSectionStatusEnum.FAILED:
      return { sectionStatus: charging.status, outcome: null, issueCode: charging.error.code, ...common };
    case PlanSectionStatusEnum.UNAVAILABLE:
    case PlanSectionStatusEnum.NOT_APPLICABLE:
      return { sectionStatus: charging.status, outcome: null, issueCode: charging.reason.code, ...common };
  }
}

const NOTICE_FIELDS = ['sectionStatus', 'outcome', 'issueCode', 'chargingRequirement', 'vehicleInputsConfirmed'] as const;

/**
 * Checks a notice against the charging section and energy assessment it must describe. Returns the
 * violations; empty = the notice is valid and is exactly the projection of those results.
 */
export function itineraryChargingNoticeIssues(
  notice: unknown,
  input: Omit<ItineraryChargingNoticeInput, 'vehicleInputsConfirmed'>,
): string[] {
  const parsed = itineraryChargingNoticeSchema.safeParse(notice);
  if (!parsed.success) {
    return [`charging notice is invalid: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`];
  }
  const expected = itineraryChargingNotice({ ...input, vehicleInputsConfirmed: parsed.data.vehicleInputsConfirmed ?? false });
  const issues = NOTICE_FIELDS.filter((field) => parsed.data[field] !== expected[field]).map(
    (field) => `charging notice ${field} must be ${String(expected[field])}, not ${String(parsed.data[field])}`,
  );
  if (!itineraryChargingNoticeSchema.safeParse(expected).success) {
    issues.push('the charging section and energy assessment are inconsistent');
  }
  return issues;
}
