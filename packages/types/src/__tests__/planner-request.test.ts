import { describe, it, expect } from 'vitest';
import {
  ARCHITECTURE_POLICY_DEFAULTS,
  CONNECTOR_TYPES,
  POLICY_SOURCE_LABELS,
  plannerOptionalRequestFields,
  resolvePlanningPolicy,
  resolvedPolicyDisplay,
  routePlanRequestSchema,
  type PlanningPolicy,
} from '../index.js';

/** B5 Commit 3 (DEC-054): the planner sends only what the user supplied and reads back the resolved policy. */

const baseRequest = {
  origin: { latitude: 19.07, longitude: 72.87 },
  destination: { latitude: 18.52, longitude: 73.85 },
  vehicleId: '00000000-0000-4000-8000-000000000050',
  currentSocPercent: 75,
  ambientTemperatureC: 28,
  hvacActive: false,
  payloadKg: 150,
};

const resolve = (request: unknown, defaults: unknown = ARCHITECTURE_POLICY_DEFAULTS): PlanningPolicy => {
  const r = resolvePlanningPolicy(request, defaults);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.policy;
};

describe('plannerOptionalRequestFields: connectors', () => {
  it('omits supportedConnectors when the user selected none', () => {
    const fields = plannerOptionalRequestFields({ reserveOverride: null, selectedConnectors: [] });
    expect(fields).not.toHaveProperty('supportedConnectors');
    expect(routePlanRequestSchema.parse({ ...baseRequest, ...fields })).not.toHaveProperty('supportedConnectors');
  });

  it('sends exactly the selected connectors, once each, in contract order', () => {
    const fields = plannerOptionalRequestFields({ reserveOverride: null, selectedConnectors: ['TYPE2', 'CCS2'] });
    expect(fields.supportedConnectors).toEqual(['CCS2', 'TYPE2']);
    expect(plannerOptionalRequestFields({ reserveOverride: null, selectedConnectors: ['GB_T', 'GB_T'] }).supportedConnectors).toEqual(['GB_T']);
    expect(routePlanRequestSchema.parse({ ...baseRequest, ...fields }).supportedConnectors).toEqual(['CCS2', 'TYPE2']);
  });

  it('offers every contract connector type', () => {
    expect([...CONNECTOR_TYPES]).toEqual(['CCS2', 'TYPE2', 'CHADEMO', 'AC_TYPE1', 'GB_T']);
  });
});

describe('plannerOptionalRequestFields: reserve', () => {
  it('omits safetyMarginPercent while the reserve is the system default', () => {
    const fields = plannerOptionalRequestFields({ reserveOverride: null, selectedConnectors: [] });
    expect(fields).toEqual({});
    expect(routePlanRequestSchema.parse({ ...baseRequest, ...fields })).not.toHaveProperty('safetyMarginPercent');
  });

  it('sends an explicit override, even one equal to the default', () => {
    expect(plannerOptionalRequestFields({ reserveOverride: 20, selectedConnectors: [] })).toEqual({ safetyMarginPercent: 20 });
    expect(plannerOptionalRequestFields({ reserveOverride: 15, selectedConnectors: [] })).toEqual({ safetyMarginPercent: 15 });
  });

  it('"Use default" (override back to null) omits the field again', () => {
    let reserveOverride: number | null = 25;
    expect(plannerOptionalRequestFields({ reserveOverride, selectedConnectors: [] })).toHaveProperty('safetyMarginPercent', 25);
    reserveOverride = null;
    expect(plannerOptionalRequestFields({ reserveOverride, selectedConnectors: [] })).not.toHaveProperty('safetyMarginPercent');
  });
});

describe('resolvedPolicyDisplay: read back what the backend resolved', () => {
  it('shows an omitted reserve as the configured system default', () => {
    // The request the planner builds for the default reserve resolves to SYSTEM_DEFAULT.
    const fields = plannerOptionalRequestFields({ reserveOverride: null, selectedConnectors: [] });
    const display = resolvedPolicyDisplay(resolve(fields.safetyMarginPercent === undefined ? {} : { minimumArrivalSocPercent: fields.safetyMarginPercent }));
    expect(display.minimumArrivalSocPercent).toEqual({ value: 15, source: 'SYSTEM_DEFAULT', sourceLabel: 'System default' });
  });

  it('uses the resolved value, not a local default, when the deployment default differs', () => {
    const configured = { minimumArrivalSocPercent: 12, targetArrivalSocPercent: 18, chargingTargetSocPercent: 75 };
    const display = resolvedPolicyDisplay(resolve({}, configured));
    expect(display.minimumArrivalSocPercent.value).toBe(12);
    expect(display.minimumArrivalSocPercent.value).not.toBe(ARCHITECTURE_POLICY_DEFAULTS.minimumArrivalSocPercent);
    expect(display.targetArrivalSocPercent).toMatchObject({ value: 18, source: 'SYSTEM_DEFAULT' });
    expect(display.chargingTargetSocPercent).toMatchObject({ value: 75, source: 'SYSTEM_DEFAULT' });
  });

  it('shows an explicit reserve as the user choice, never assuming USER_SELECTED otherwise', () => {
    const chosen = resolvedPolicyDisplay(resolve({ minimumArrivalSocPercent: 20 }));
    expect(chosen.minimumArrivalSocPercent).toEqual({ value: 20, source: 'USER_SELECTED', sourceLabel: 'Your choice' });
    expect(chosen.chargingTargetSocPercent.source).toBe('SYSTEM_DEFAULT');
    expect(POLICY_SOURCE_LABELS.SYSTEM_DEFAULT).toBe('System default');
  });
});
