import { describe, it, expect } from 'vitest';
import {
  CompleteTripSchema,
  ConnectorTypeEnum,
  CreateExpenseRequestSchema,
  DietaryPreferenceEnum,
  MAX_REQUEST_LIST_ITEMS,
  PlanItineraryRequestSchema,
  TripInterestEnum,
  createStationSchema,
  stationFilterQuerySchema,
  supportedConnectorsSchema,
  tripIntentSchema,
  tripPlanIntentSchema,
} from '../index.js';

// GHSA-mrhx-c7xc-m3w5: request list fields are bounded so an oversized array is rejected with one issue
// instead of one issue per element. Legitimate lists come from enums of at most 6 values.

type Issue = { code: string; unionErrors?: { issues: Issue[] }[] };
const list = <T>(values: readonly T[], length: number): T[] => Array.from({ length }, (_, i) => values[i % values.length]);
/** Every issue, including the per-option issues nested in a union failure. */
const allIssues = (issues: Issue[]): Issue[] =>
  issues.flatMap((issue) => [issue, ...(issue.unionErrors ?? []).flatMap((e) => allIssues(e.issues))]);
const tooBig = (result: { success: boolean; error?: { issues: Issue[] } }) =>
  !result.success && allIssues(result.error!.issues).some((issue) => issue.code === 'too_big');
const flood = Array.from({ length: 10_000 }, () => 'NOT_A_VALUE');

const connectors = Object.values(ConnectorTypeEnum);
const dietary = Object.values(DietaryPreferenceEnum);
const interests = Object.values(TripInterestEnum);

const planPreferences = tripPlanIntentSchema.shape.preferences.unwrap();

const boundedLists = [
  { name: 'PlanItineraryRequest.dietaryPreferences', schema: PlanItineraryRequestSchema.shape.dietaryPreferences, values: dietary },
  { name: 'PlanItineraryRequest.interests', schema: PlanItineraryRequestSchema.shape.interests, values: interests },
  { name: 'tripPlanIntent.preferences.dietary', schema: planPreferences.shape.dietary, values: dietary },
  { name: 'tripPlanIntent.preferences.interests', schema: planPreferences.shape.interests, values: interests },
  { name: 'tripIntent.dietaryPreferences', schema: tripIntentSchema.shape.dietaryPreferences, values: dietary },
  { name: 'tripIntent.interests', schema: tripIntentSchema.shape.interests, values: interests },
  { name: 'stationFilterQuery.connectorTypes', schema: stationFilterQuerySchema.shape.connectorTypes, values: connectors },
  { name: 'createStation.connectorTypes', schema: createStationSchema.shape.connectorTypes, values: connectors },
] as const;

describe('request list limits', () => {
  it('the limit is far above every legitimate list (the largest enum)', () => {
    expect(Math.max(connectors.length, dietary.length, interests.length)).toBeLessThanOrEqual(6);
    expect(MAX_REQUEST_LIST_ITEMS).toBe(32);
  });

  for (const { name, schema, values } of boundedLists) {
    it(`${name}: accepts every enum value and exactly ${MAX_REQUEST_LIST_ITEMS} items, rejects one more`, () => {
      expect(schema.safeParse([...values]).success).toBe(true);
      expect(schema.safeParse(list(values, MAX_REQUEST_LIST_ITEMS)).success).toBe(true);
      expect(tooBig(schema.safeParse(list(values, MAX_REQUEST_LIST_ITEMS + 1)))).toBe(true);
    });

    it(`${name}: a 10,000-element list of invalid values yields a bounded number of issues`, () => {
      const result = schema.safeParse(flood);
      expect(result.success).toBe(false);
      // A single too_big, plus at most one issue for the scalar option of a union (station query).
      expect(allIssues(result.error!.issues as Issue[]).length).toBeLessThanOrEqual(3);
      expect(tooBig(result)).toBe(true);
    });
  }

  it('an oversized list is reported once, not once per element', () => {
    const result = tripIntentSchema.shape.interests.safeParse(Array.from({ length: 10_000 }, () => 'NOT_AN_INTEREST'));
    expect(result.success).toBe(false);
    expect(result.error!.issues).toHaveLength(1); // the length gate runs before element validation
    expect(result.error!.issues[0].code).toBe('too_big');
  });

  it('supportedConnectors: all distinct connectors accepted; above the limit rejected as too big', () => {
    // Duplicates are already refused, so the legitimate maximum is the number of connector types.
    expect(supportedConnectorsSchema.safeParse([...connectors]).success).toBe(true);
    expect(tooBig(supportedConnectorsSchema.safeParse(list(connectors, MAX_REQUEST_LIST_ITEMS + 1)))).toBe(true);
    // too_big from the length gate, plus at most the existing duplicate check (zod 3 runs refinements on a
    // failed value); never one issue per element.
    expect(supportedConnectorsSchema.safeParse(flood).error!.issues.length).toBeLessThanOrEqual(2);
    // Existing rules are unchanged within the bound.
    expect(supportedConnectorsSchema.safeParse([]).success).toBe(false);
    expect(supportedConnectorsSchema.safeParse(['CCS2', 'CCS2']).success).toBe(false);
  });

  // Fields that already had their own documented limit (50) keep it; only the order of checks changes.
  const share = { travelerId: 't1', travelerName: 'Traveler One', shareAmount: 10 };
  const expense = (shares: unknown[]) => ({
    tripId: 'trip-1',
    title: 'Toll',
    amount: 10,
    category: 'TOLL',
    paidByTravelerId: 't1',
    paidByTravelerName: 'Traveler One',
    shares,
  });
  const completeTrip = (scenicStops: unknown[]) => ({ tripId: 'trip-1', distanceKm: 10, durationMinutes: 10, scenicStops });

  it('CreateExpenseRequest.shares: 1 and 50 shares accepted, 0 and 51 rejected', () => {
    expect(CreateExpenseRequestSchema.safeParse(expense([share])).success).toBe(true);
    expect(CreateExpenseRequestSchema.safeParse(expense(Array.from({ length: 50 }, (_, index) => ({
      ...share, travelerId: `traveler-${index}`,
    })))).success).toBe(true);
    expect(CreateExpenseRequestSchema.safeParse(expense([])).success).toBe(false);
    expect(tooBig(CreateExpenseRequestSchema.safeParse(expense(list([share], 51))))).toBe(true);
  });

  it('CreateExpenseRequest.shares: 10,000 invalid shares yield one issue (was 30,003)', () => {
    const result = CreateExpenseRequestSchema.safeParse(expense(Array.from({ length: 10_000 }, () => ({ bogus: true }))));
    expect(result.success).toBe(false);
    expect(result.error!.issues).toHaveLength(1);
    expect(result.error!.issues[0].code).toBe('too_big');
  });

  it('CompleteTrip.scenicStops: 50 accepted, 51 rejected; 10,000 invalid stops yield one issue (was 10,001)', () => {
    expect(CompleteTripSchema.safeParse(completeTrip(list(['Stop'], 50))).success).toBe(true);
    expect(tooBig(CompleteTripSchema.safeParse(completeTrip(list(['Stop'], 51))))).toBe(true);
    expect(CompleteTripSchema.safeParse(completeTrip(['x'.repeat(201)])).success).toBe(false); // item rule kept
    const result = CompleteTripSchema.safeParse(completeTrip(Array.from({ length: 10_000 }, () => 123)));
    expect(result.error!.issues).toHaveLength(1);
    expect(CompleteTripSchema.safeParse({ tripId: 'trip-1', distanceKm: 10, durationMinutes: 10 }).success).toBe(true);
  });

  it('defaults and single query values are unchanged', () => {
    expect(tripIntentSchema.shape.dietaryPreferences.parse(undefined)).toEqual(['LOCAL_FLAVORS']);
    expect(PlanItineraryRequestSchema.shape.interests.parse(undefined)).toEqual(['NATURE', 'FOOD']);
    expect(stationFilterQuerySchema.shape.connectorTypes.parse('CCS2')).toEqual(['CCS2']);
  });
});
