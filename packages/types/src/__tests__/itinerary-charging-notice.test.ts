import { describe, it, expect } from 'vitest';
import {
  TripItineraryResponseSchema,
  chargingPlanSchema,
  itineraryChargingNotice,
  itineraryChargingNoticeIssues,
  itineraryChargingNoticeSchema,
  type ChargingSection,
  type EnergyAssessment,
  type ItineraryChargingNotice,
} from '../index.js';
import { NOW, chargingCandidate, knownCompat, rejected, stopsPlanned, unknownCompat } from './plan-fixtures.js';

/** B6 (DEC-055): the itinerary charging notice is a deterministic projection of the charging result. */

const REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' };
const NOT_REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' };
const UNDECIDED: EnergyAssessment = { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' };

const ready = (data: unknown, status: 'READY' | 'STALE' = 'READY'): ChargingSection =>
  ({ status, data: chargingPlanSchema.parse(data), completedAt: NOW }) as ChargingSection;
const failed = (code: string, retryable = true) =>
  ({ status: 'FAILED', error: { code, message: 'test failure', retryable } }) as ChargingSection;
const unavailable = (code: string, dependsOn: string | null = null) =>
  ({ status: 'UNAVAILABLE', reason: { code, message: null, dependsOn } }) as ChargingSection;
const notApplicable = { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } } as ChargingSection;

const notRequiredPlan = () => ({ outcome: 'NOT_REQUIRED', vehicleCompatibility: unknownCompat() });
const unknownVehiclePlan = () => ({
  outcome: 'COMPATIBILITY_UNKNOWN',
  vehicleCompatibility: unknownCompat(),
  candidates: [chargingCandidate(1)],
  rejected: rejected(),
});
const noCompatiblePlan = () => ({
  outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
  vehicleCompatibility: knownCompat(),
  rejected: { ...rejected(), incompatibleConnector: 2 },
});

const notice = (n: Partial<ItineraryChargingNotice> = {}): ItineraryChargingNotice => ({
  sectionStatus: 'READY',
  outcome: 'COMPATIBILITY_UNKNOWN',
  issueCode: null,
  chargingRequirement: 'REQUIRED',
  vehicleInputsConfirmed: false,
  ...n,
});

describe('itineraryChargingNotice: one notice per charging state (plan §4 table)', () => {
  const cases: {
    name: string;
    charging: ChargingSection;
    energy: EnergyAssessment | null;
    expected: Omit<ItineraryChargingNotice, 'vehicleInputsConfirmed'>;
  }[] = [
    {
      name: 'non-EV',
      charging: notApplicable,
      energy: null,
      expected: { sectionStatus: 'NOT_APPLICABLE', outcome: null, issueCode: 'NON_EV_MODE', chargingRequirement: null },
    },
    {
      name: 'terrain not modelled',
      charging: unavailable('DEPENDENCY_UNAVAILABLE', 'ENERGY'),
      energy: UNDECIDED,
      expected: { sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: 'DEPENDENCY_UNAVAILABLE', chargingRequirement: 'UNKNOWN' },
    },
    {
      name: 'not required',
      charging: ready(notRequiredPlan()),
      energy: NOT_REQUIRED,
      expected: { sectionStatus: 'READY', outcome: 'NOT_REQUIRED', issueCode: null, chargingRequirement: 'NOT_REQUIRED' },
    },
    {
      name: 'required, compatibility unknown',
      charging: ready(unknownVehiclePlan()),
      energy: REQUIRED,
      expected: { sectionStatus: 'READY', outcome: 'COMPATIBILITY_UNKNOWN', issueCode: null, chargingRequirement: 'REQUIRED' },
    },
    {
      name: 'required, no compatible station',
      charging: ready(noCompatiblePlan()),
      energy: REQUIRED,
      expected: {
        sectionStatus: 'READY',
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        issueCode: null,
        chargingRequirement: 'REQUIRED',
      },
    },
    {
      name: 'station query failed',
      charging: failed('CHARGER_DATA_UNAVAILABLE'),
      energy: REQUIRED,
      expected: { sectionStatus: 'FAILED', outcome: null, issueCode: 'CHARGER_DATA_UNAVAILABLE', chargingRequirement: 'REQUIRED' },
    },
    {
      name: 'engine error',
      charging: failed('ENGINE_ERROR', false),
      energy: REQUIRED,
      expected: { sectionStatus: 'FAILED', outcome: null, issueCode: 'ENGINE_ERROR', chargingRequirement: 'REQUIRED' },
    },
    {
      name: 'stops planned',
      charging: ready(stopsPlanned()),
      energy: REQUIRED,
      expected: { sectionStatus: 'READY', outcome: 'STOPS_PLANNED', issueCode: null, chargingRequirement: 'REQUIRED' },
    },
    {
      name: 'stale stops planned',
      charging: ready(stopsPlanned(), 'STALE'),
      energy: REQUIRED,
      expected: { sectionStatus: 'STALE', outcome: 'STOPS_PLANNED', issueCode: null, chargingRequirement: 'REQUIRED' },
    },
  ];

  for (const c of cases) {
    for (const confirmed of [false, true]) {
      it(`${c.name} (vehicleInputsConfirmed: ${confirmed})`, () => {
        const result = itineraryChargingNotice({ charging: c.charging, energyAssessment: c.energy, vehicleInputsConfirmed: confirmed });
        // A non-EV trip has no vehicle inputs to confirm: null whatever is passed.
        expect(result).toEqual({ ...c.expected, vehicleInputsConfirmed: c.energy === null ? null : confirmed });
        expect(itineraryChargingNoticeSchema.safeParse(result).success).toBe(true);
        expect(itineraryChargingNoticeIssues(result, { charging: c.charging, energyAssessment: c.energy })).toEqual([]);
      });
    }
  }
});

describe('itineraryChargingNoticeSchema rules', () => {
  const rejects = (n: unknown) => expect(itineraryChargingNoticeSchema.safeParse(n).success).toBe(false);

  it('accepts a valid notice', () => {
    expect(itineraryChargingNoticeSchema.safeParse(notice()).success).toBe(true);
  });

  it('rejects unknown keys and unknown values', () => {
    rejects({ ...notice(), stops: [] });
    rejects(notice({ sectionStatus: 'CALCULATING' as never }));
    rejects(notice({ outcome: 'MAYBE' as never }));
    rejects(notice({ chargingRequirement: 'PROBABLY' as never }));
  });

  it('R1: an outcome exactly for READY / STALE', () => {
    rejects(notice({ outcome: null }));
    rejects(notice({ sectionStatus: 'FAILED', outcome: 'NOT_REQUIRED', issueCode: 'ENGINE_ERROR' }));
  });

  it('R2: an issue code exactly for FAILED / UNAVAILABLE / NOT_APPLICABLE', () => {
    rejects(notice({ issueCode: 'ENGINE_ERROR' }));
    rejects(notice({ sectionStatus: 'FAILED', outcome: null, issueCode: null }));
    rejects(notice({ sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: null }));
  });

  it('R3: NON_EV_MODE exactly for NOT_APPLICABLE', () => {
    rejects(notice({ sectionStatus: 'NOT_APPLICABLE', outcome: null, issueCode: 'DEPENDENCY_UNAVAILABLE', chargingRequirement: null, vehicleInputsConfirmed: null }));
    rejects(notice({ sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: 'NON_EV_MODE' }));
  });

  it('R4: requirement and inputs flag are null exactly for a non-EV trip', () => {
    const nonEv = { sectionStatus: 'NOT_APPLICABLE', outcome: null, issueCode: 'NON_EV_MODE' } as const;
    expect(itineraryChargingNoticeSchema.safeParse(notice({ ...nonEv, chargingRequirement: null, vehicleInputsConfirmed: null })).success).toBe(true);
    rejects(notice({ ...nonEv, chargingRequirement: 'REQUIRED', vehicleInputsConfirmed: null }));
    rejects(notice({ ...nonEv, chargingRequirement: null, vehicleInputsConfirmed: false }));
    rejects(notice({ chargingRequirement: null }));
    rejects(notice({ vehicleInputsConfirmed: null }));
  });

  it('R5: FAILED and UNAVAILABLE carry charging codes of the right kind', () => {
    // Not a charging code at all.
    rejects(notice({ sectionStatus: 'FAILED', outcome: null, issueCode: 'NO_ROUTE_FOUND' }));
    // A charging code, but not a failure code.
    rejects(notice({ sectionStatus: 'FAILED', outcome: null, issueCode: 'DEPENDENCY_UNAVAILABLE' }));
    // A charging code, but not an unavailability code.
    rejects(notice({ sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: 'ENGINE_ERROR' }));
    expect(itineraryChargingNoticeSchema.safeParse(notice({ sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: 'PROVIDER_NOT_CONFIGURED' })).success).toBe(true);
  });

  it('R6: NOT_REQUIRED only with a NOT_REQUIRED requirement', () => {
    rejects(notice({ outcome: 'NOT_REQUIRED', chargingRequirement: 'REQUIRED' }));
    rejects(notice({ outcome: 'NOT_REQUIRED', chargingRequirement: 'UNKNOWN' }));
    expect(itineraryChargingNoticeSchema.safeParse(notice({ outcome: 'NOT_REQUIRED', chargingRequirement: 'NOT_REQUIRED' })).success).toBe(true);
  });
});

describe('itineraryChargingNoticeIssues', () => {
  const input = { charging: ready(unknownVehiclePlan()), energyAssessment: REQUIRED };

  it('reports each field that does not match the charging result', () => {
    expect(itineraryChargingNoticeIssues(notice({ sectionStatus: 'STALE' }), input)).toEqual([
      'charging notice sectionStatus must be READY, not STALE',
    ]);
    expect(itineraryChargingNoticeIssues(notice({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION' }), input)).toHaveLength(1);
    expect(itineraryChargingNoticeIssues(notice({ chargingRequirement: 'UNKNOWN' }), input)).toHaveLength(1);
  });

  it('reports a malformed or missing notice instead of accepting it', () => {
    expect(itineraryChargingNoticeIssues(undefined, input)[0]).toMatch(/^charging notice is invalid/);
    expect(itineraryChargingNoticeIssues({ ...notice(), extra: true }, input)[0]).toMatch(/^charging notice is invalid/);
  });

  it('reports an EV notice for a non-EV result and the reverse', () => {
    const nonEv = { charging: notApplicable, energyAssessment: null };
    expect(itineraryChargingNoticeIssues(notice(), nonEv).length).toBeGreaterThan(0);
    const nonEvNotice = itineraryChargingNotice({ ...nonEv, vehicleInputsConfirmed: false });
    expect(itineraryChargingNoticeIssues(nonEvNotice, input).length).toBeGreaterThan(0);
  });

  it('reports a charging result that cannot be projected consistently', () => {
    // NOT_REQUIRED charging with a REQUIRED assessment is a charging inconsistency (DEC-051).
    const issues = itineraryChargingNoticeIssues(
      notice({ outcome: 'NOT_REQUIRED', chargingRequirement: 'REQUIRED' }),
      { charging: ready(notRequiredPlan()), energyAssessment: REQUIRED },
    );
    expect(issues[0]).toMatch(/^charging notice is invalid/);
  });

  it('accepts a confirmed notice as well as an unconfirmed one', () => {
    expect(itineraryChargingNoticeIssues(notice({ vehicleInputsConfirmed: true }), input)).toEqual([]);
    expect(itineraryChargingNoticeIssues(notice({ vehicleInputsConfirmed: false }), input)).toEqual([]);
  });
});

describe('TripItineraryResponseSchema: chargingNotice and generatedBy (DEC-055)', () => {
  const itinerary = () => ({
    title: 'Test trip',
    mode: 'EV',
    originName: 'Mumbai',
    destinationName: 'Pune',
    totalDays: 1,
    totalDistanceKm: 150,
    totalDurationMinutes: 180,
    startingSocPercent: 85,
    turnByTurnManeuvers: [],
    totalEstimatedCost: 0,
    safetyScore: 80,
    weatherOverview: 'Weather data unavailable',
    days: [],
    routeGeometry: { type: 'LineString', coordinates: [[72.8, 19.0], [73.7, 18.5]] },
    energyAssessment: REQUIRED,
    charging: ready(unknownVehiclePlan()),
    planningPolicy: null,
    chargingNotice: notice(),
    generatedBy: { source: 'DETERMINISTIC' },
  });
  const parses = (value: unknown) => TripItineraryResponseSchema.safeParse(value).success;

  it('accepts both generator variants', () => {
    expect(parses(itinerary())).toBe(true);
    expect(parses({ ...itinerary(), generatedBy: { source: 'AI', provider: 'gemini', model: 'configured-model', promptVersion: 'itinerary-v2' } })).toBe(true);
  });

  it('requires chargingNotice and generatedBy', () => {
    expect(parses({ ...itinerary(), chargingNotice: undefined })).toBe(false);
    expect(parses({ ...itinerary(), generatedBy: undefined })).toBe(false);
  });

  it('rejects AI provenance without a provider, model or prompt version', () => {
    const ai = { source: 'AI', provider: 'gemini', model: 'configured-model', promptVersion: 'itinerary-v2' };
    expect(parses({ ...itinerary(), generatedBy: { ...ai, model: undefined } })).toBe(false);
    expect(parses({ ...itinerary(), generatedBy: { ...ai, model: '' } })).toBe(false);
    expect(parses({ ...itinerary(), generatedBy: { ...ai, promptVersion: undefined } })).toBe(false);
    expect(parses({ ...itinerary(), generatedBy: { ...ai, provider: '' } })).toBe(false);
    // Deterministic provenance carries nothing else.
    expect(parses({ ...itinerary(), generatedBy: { source: 'DETERMINISTIC', model: 'x' } })).toBe(false);
  });

  it('rejects an invalid charging notice', () => {
    expect(parses({ ...itinerary(), chargingNotice: notice({ outcome: null }) })).toBe(false);
  });

  it('declares the route and request facts the backend writes (CP3)', () => {
    // Required: origin/destination names, route duration and maneuvers (possibly none).
    for (const field of ['originName', 'destinationName', 'totalDurationMinutes', 'turnByTurnManeuvers']) {
      expect(parses({ ...itinerary(), [field]: undefined }), field).toBe(false);
    }
    expect(parses({ ...itinerary(), originName: '' })).toBe(false);
    expect(parses({ ...itinerary(), totalDurationMinutes: -1 })).toBe(false);
    // Starting SOC is optional (absent for non-EV trips) but must be a percentage.
    expect(parses({ ...itinerary(), startingSocPercent: undefined })).toBe(true);
    expect(parses({ ...itinerary(), startingSocPercent: 101 })).toBe(false);
    // Maneuvers use the provider-step shape: missing text is null, never a placeholder.
    const maneuver = { instruction: null, maneuverType: 'UNKNOWN', distanceMeters: 100, roadName: null };
    expect(parses({ ...itinerary(), turnByTurnManeuvers: [maneuver] })).toBe(true);
    expect(parses({ ...itinerary(), turnByTurnManeuvers: [{ ...maneuver, maneuverType: 'TELEPORT' }] })).toBe(false);
  });

  it('keeps declared fields when parsing (no longer stripped as unknown keys)', () => {
    const parsed = TripItineraryResponseSchema.parse(itinerary());
    expect(parsed).toMatchObject({ originName: 'Mumbai', destinationName: 'Pune', totalDurationMinutes: 180, startingSocPercent: 85, turnByTurnManeuvers: [] });
  });
});
