import { ConnectorTypeEnum, type ConnectorType } from '../enums.js';
import { supportedConnectorsSchema } from '../plan/charging.js';
import { PolicySourceEnum, type PlanningPolicy, type PolicySource } from '../plan/trip-plan.js';
import type { RoutePlanRequest } from './index.js';

/**
 * Route planner inputs that must not be invented (B5, DEC-054):
 * - Vehicle connectors come only from the user's explicit selection (DEC-052). No selection = the
 *   field is omitted, so compatibility stays UNKNOWN; nothing is derived from a preferred connector.
 * - The reserve is sent only when the user chose one (`reserveOverride`); null = the configured system
 *   default, which the backend resolves and records as SYSTEM_DEFAULT (DEC-051).
 * - What was actually used is read back from the response's resolved `planningPolicy`, never assumed.
 */

/** Connector types in contract (enum) order. */
export const CONNECTOR_TYPES: readonly ConnectorType[] = Object.values(ConnectorTypeEnum);

export interface PlannerOptionalInputs {
  /** The reserve the user explicitly chose; null = use the system default. */
  reserveOverride: number | null;
  /** Connectors the user explicitly selected; empty = unknown. */
  selectedConnectors: readonly ConnectorType[];
}

export type PlannerOptionalRequestFields = Pick<RoutePlanRequest, 'safetyMarginPercent' | 'supportedConnectors'>;

/**
 * The optional route-plan request fields for the planner's reserve and connector inputs. A field is
 * present only when the user supplied it. Connectors are sent once each in contract order and checked
 * against `supportedConnectorsSchema`.
 */
export function plannerOptionalRequestFields(inputs: PlannerOptionalInputs): PlannerOptionalRequestFields {
  const fields: PlannerOptionalRequestFields = {};
  if (inputs.reserveOverride !== null) fields.safetyMarginPercent = inputs.reserveOverride;
  const connectors = CONNECTOR_TYPES.filter((c) => inputs.selectedConnectors.includes(c));
  if (connectors.length > 0) fields.supportedConnectors = supportedConnectorsSchema.parse(connectors);
  return fields;
}

export const POLICY_SOURCE_LABELS: Readonly<Record<PolicySource, string>> = {
  [PolicySourceEnum.SYSTEM_DEFAULT]: 'System default',
  [PolicySourceEnum.USER_SELECTED]: 'Your choice',
};

export interface PolicyValueDisplay {
  value: number;
  source: PolicySource;
  sourceLabel: string;
}

export interface ResolvedPolicyDisplay {
  minimumArrivalSocPercent: PolicyValueDisplay;
  targetArrivalSocPercent: PolicyValueDisplay;
  chargingTargetSocPercent: PolicyValueDisplay;
}

const policyValueDisplay = (v: { value: number; source: PolicySource }): PolicyValueDisplay => ({
  value: v.value,
  source: v.source,
  sourceLabel: POLICY_SOURCE_LABELS[v.source],
});

/** The thresholds the backend actually used, with their provenance, for display. */
export function resolvedPolicyDisplay(policy: PlanningPolicy): ResolvedPolicyDisplay {
  return {
    minimumArrivalSocPercent: policyValueDisplay(policy.minimumArrivalSocPercent),
    targetArrivalSocPercent: policyValueDisplay(policy.targetArrivalSocPercent),
    chargingTargetSocPercent: policyValueDisplay(policy.chargingTargetSocPercent),
  };
}
