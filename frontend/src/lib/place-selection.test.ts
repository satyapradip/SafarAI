import { describe, it, expect } from 'vitest';
import {
  EMPTY_PLACE,
  MAX_PLACE_QUERY_LENGTH,
  SAME_PLACE_MESSAGE,
  placeIssue,
  placeIssueMessage,
  queryOnlyDraft,
  readWizardPrefill,
  resolvePlace,
  restorePlaceDraft,
  routeSelection,
  selectPlace,
  settledSearchStatus,
  shouldSearchPlace,
  typePlace,
  wizardPrefillHref,
} from './place-selection';

const MUMBAI = { name: 'Mumbai, Maharashtra', latitude: 19.076, longitude: 72.8777 };
const GOA = { name: 'Panaji, Goa', latitude: 15.2993, longitude: 74.124 };

describe('selecting and typing places', () => {
  it('a selected place with valid coordinates resolves to its waypoint', () => {
    const draft = selectPlace(MUMBAI);
    expect(draft).toEqual({ query: MUMBAI.name, selected: MUMBAI });
    expect(resolvePlace(draft!)).toEqual(MUMBAI);
  });

  it('typing a new name clears the selection, so old coordinates are never kept (stale-coordinate bug)', () => {
    const selected = selectPlace(MUMBAI)!;
    const typed = typePlace('Delhi');
    expect(typed.selected).toBeNull();
    expect(resolvePlace(typed)).toBeNull();
    // Even a hand-built draft whose text no longer matches its selection does not resolve.
    expect(resolvePlace({ query: 'Delhi', selected: selected.selected })).toBeNull();
  });

  it('editing the selected text by one character un-resolves it', () => {
    expect(resolvePlace({ query: 'Mumbai, Maharashtr', selected: MUMBAI })).toBeNull();
  });

  it('surrounding whitespace in the field does not un-resolve a selection', () => {
    expect(resolvePlace({ query: `  ${MUMBAI.name} `, selected: MUMBAI })).toEqual(MUMBAI);
  });

  it.each([
    ['0,0 sentinel', { name: 'Null Island', latitude: 0, longitude: 0 }],
    ['latitude out of range', { name: 'Bad', latitude: 91, longitude: 72 }],
    ['longitude out of range', { name: 'Bad', latitude: 19, longitude: 181 }],
    ['NaN', { name: 'Bad', latitude: Number.NaN, longitude: 72 }],
    ['string coordinates', { name: 'Bad', latitude: '19.07', longitude: '72.87' }],
    ['missing coordinates', { name: 'Bad' }],
    ['blank name', { name: '   ', latitude: 19.076, longitude: 72.8777 }],
    ['one-character name (schema minimum is 2)', { name: 'M', latitude: 19.076, longitude: 72.8777 }],
  ])('rejects a result with %s', (_label, place) => {
    expect(selectPlace(place as { name?: unknown; latitude?: unknown; longitude?: unknown })).toBeNull();
  });
});

describe('validation issues', () => {
  it('distinguishes an empty field from typed-but-not-selected text', () => {
    expect(placeIssue(EMPTY_PLACE)).toBe('EMPTY');
    expect(placeIssue(typePlace('   '))).toBe('EMPTY');
    expect(placeIssue(typePlace('Pune'))).toBe('NOT_SELECTED');
    expect(placeIssue(selectPlace(MUMBAI)!)).toBeNull();
  });

  it('has a message for each issue and role', () => {
    expect(placeIssueMessage('origin', 'EMPTY')).toBe('Enter a starting point.');
    expect(placeIssueMessage('destination', 'EMPTY')).toBe('Enter a destination.');
    expect(placeIssueMessage('origin', 'NOT_SELECTED')).toMatch(/Choose a place from the search results/);
  });

  it('a route is ready only with two selected, different places', () => {
    expect(routeSelection(EMPTY_PLACE, EMPTY_PLACE).ready).toBe(false);
    expect(routeSelection(selectPlace(MUMBAI)!, typePlace('Goa')).ready).toBe(false);
    expect(routeSelection(typePlace('Mumbai'), selectPlace(GOA)!).ready).toBe(false);

    const ok = routeSelection(selectPlace(MUMBAI)!, selectPlace(GOA)!);
    expect(ok).toMatchObject({ ready: true, origin: MUMBAI, destination: GOA, samePlace: false });
  });

  it('the same place twice is not a route', () => {
    const same = routeSelection(selectPlace(MUMBAI)!, selectPlace(MUMBAI)!);
    expect(same.samePlace).toBe(true);
    expect(same.ready).toBe(false);
    expect(SAME_PLACE_MESSAGE).toMatch(/same place/);
  });
});

describe('restoring stored drafts (wizard storage v3)', () => {
  it('restores a valid selection whose name matches the stored text', () => {
    expect(restorePlaceDraft({ query: MUMBAI.name, selected: MUMBAI })).toEqual({ query: MUMBAI.name, selected: MUMBAI });
  });

  it('restores mismatched or invalid selections as text only, to be chosen again', () => {
    expect(restorePlaceDraft({ query: 'Delhi', selected: MUMBAI })).toEqual({ query: 'Delhi', selected: null });
    expect(restorePlaceDraft({ query: 'X Place', selected: { name: 'X Place', latitude: 0, longitude: 0 } })).toEqual({
      query: 'X Place',
      selected: null,
    });
  });

  it.each([null, undefined, 'text', 42, [], { query: 7 }])('tolerates malformed storage %#', (raw) => {
    expect(restorePlaceDraft(raw).selected).toBeNull();
  });

  it('legacy (v2) names come back as text only', () => {
    expect(queryOnlyDraft('Mumbai, Maharashtra')).toEqual({ query: 'Mumbai, Maharashtra', selected: null });
    expect(queryOnlyDraft(undefined)).toEqual(EMPTY_PLACE);
  });
});

describe('place search state', () => {
  it('searches only for at least two characters of unselected text', () => {
    expect(shouldSearchPlace(EMPTY_PLACE)).toBe(false);
    expect(shouldSearchPlace(typePlace('P'))).toBe(false);
    expect(shouldSearchPlace(typePlace('Pu'))).toBe(true);
    expect(shouldSearchPlace(selectPlace(MUMBAI)!)).toBe(false);
  });

  it('a failed lookup with no results is an error, not "no matching places"', () => {
    expect(settledSearchStatus({ results: [], providerFailed: true })).toBe('error');
    expect(settledSearchStatus({ results: [], providerFailed: false })).toBe('empty');
    expect(settledSearchStatus({ results: [MUMBAI], providerFailed: true })).toBe('results');
  });
});

describe('wizard prefill links (?from=&to=)', () => {
  it('builds a link with trimmed text and omits empty values', () => {
    expect(wizardPrefillHref('  Pune ', 'Goa')).toBe('/trips/plan?from=Pune&to=Goa');
    expect(wizardPrefillHref('', 'Lonavala')).toBe('/trips/plan?to=Lonavala');
    expect(wizardPrefillHref(' ', '  ')).toBe('/trips/plan');
  });

  it('encodes special characters and caps length', () => {
    const href = wizardPrefillHref('A&B=C', 'x'.repeat(500));
    const params = new URL(href, 'https://safarai.test').searchParams;
    expect(params.get('from')).toBe('A&B=C');
    expect(params.get('to')).toHaveLength(MAX_PLACE_QUERY_LENGTH);
  });

  it('reads prefill text as unverified queries, never as locations', () => {
    const prefill = readWizardPrefill(new URLSearchParams('from=Pune&to=Goa&lat=19&lng=72'));
    expect(prefill).toEqual({ origin: { query: 'Pune', selected: null }, destination: { query: 'Goa', selected: null } });
  });

  it('returns null without either place', () => {
    expect(readWizardPrefill(new URLSearchParams(''))).toBeNull();
    expect(readWizardPrefill(new URLSearchParams('from=%20&to='))).toBeNull();
  });

  it('round-trips through the link builder', () => {
    const href = wizardPrefillHref('Bandra, Mumbai', 'Anjuna, Goa');
    const prefill = readWizardPrefill(new URL(href, 'https://safarai.test').searchParams);
    expect(prefill?.origin.query).toBe('Bandra, Mumbai');
    expect(prefill?.destination.query).toBe('Anjuna, Goa');
  });
});
