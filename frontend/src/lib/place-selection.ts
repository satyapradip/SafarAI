import { waypointSchema, type Waypoint } from '@safarai/types';
import { isValidLatLng } from './place-coordinates';

/**
 * Trip wizard place selection. A place has two parts: the text in the field (`query`) and the place chosen
 * from search results (`selected`). Typing always clears the selection, so a new name can never carry the
 * coordinates of a previous place; only a selected place with valid coordinates resolves to a waypoint.
 */
export interface PlaceDraft {
  query: string;
  selected: Waypoint | null;
}

export const EMPTY_PLACE: PlaceDraft = { query: '', selected: null };

/** Longest text accepted from a URL or storage as a search query. */
export const MAX_PLACE_QUERY_LENGTH = 120;

/** Typed text: a search query only, never a location. */
export function typePlace(query: string): PlaceDraft {
  return { query, selected: null };
}

/** A schema-valid waypoint with usable coordinates (not 0,0), or null. */
export function toValidWaypoint(place: { name?: unknown; latitude?: unknown; longitude?: unknown } | null | undefined): Waypoint | null {
  if (!place) return null;
  const name = typeof place.name === 'string' ? place.name.trim() : '';
  const parsed = waypointSchema.safeParse({ name, latitude: place.latitude, longitude: place.longitude });
  if (!parsed.success || !isValidLatLng(parsed.data)) return null;
  return parsed.data;
}

/** A place chosen from search results; null when its name or coordinates are not usable. */
export function selectPlace(place: { name?: unknown; latitude?: unknown; longitude?: unknown }): PlaceDraft | null {
  const waypoint = toValidWaypoint(place);
  return waypoint ? { query: waypoint.name, selected: waypoint } : null;
}

/** The waypoint to submit: only a valid selection whose name still matches the field text. */
export function resolvePlace(draft: PlaceDraft): Waypoint | null {
  const waypoint = toValidWaypoint(draft.selected);
  return waypoint && waypoint.name === draft.query.trim() ? waypoint : null;
}

export type PlaceRole = 'origin' | 'destination';
export type PlaceIssue = 'EMPTY' | 'NOT_SELECTED';

export function placeIssue(draft: PlaceDraft): PlaceIssue | null {
  if (resolvePlace(draft)) return null;
  return draft.query.trim() ? 'NOT_SELECTED' : 'EMPTY';
}

export function placeIssueMessage(role: PlaceRole, issue: PlaceIssue): string {
  if (issue === 'EMPTY') return role === 'origin' ? 'Enter a starting point.' : 'Enter a destination.';
  return 'Choose a place from the search results so SafarAI knows its exact location.';
}

export const SAME_PLACE_MESSAGE = 'The starting point and destination are the same place. Choose a different destination.';

export interface RouteSelection {
  origin: Waypoint | null;
  destination: Waypoint | null;
  originIssue: PlaceIssue | null;
  destinationIssue: PlaceIssue | null;
  /** Both resolve to the same coordinates. */
  samePlace: boolean;
  /** Both places are selected, valid and different: the route can be submitted. */
  ready: boolean;
}

export function routeSelection(originDraft: PlaceDraft, destinationDraft: PlaceDraft): RouteSelection {
  const origin = resolvePlace(originDraft);
  const destination = resolvePlace(destinationDraft);
  const samePlace =
    !!origin && !!destination && origin.latitude === destination.latitude && origin.longitude === destination.longitude;
  return {
    origin,
    destination,
    originIssue: placeIssue(originDraft),
    destinationIssue: placeIssue(destinationDraft),
    samePlace,
    ready: !!origin && !!destination && !samePlace,
  };
}

/** Text from a URL parameter or old storage as an unverified search query (trimmed, length-capped). */
export function queryOnlyDraft(text: unknown): PlaceDraft {
  if (typeof text !== 'string') return EMPTY_PLACE;
  return typePlace(text.trim().slice(0, MAX_PLACE_QUERY_LENGTH));
}

/**
 * A stored draft (wizard storage v3). A selection is restored only if it is valid and matches the stored
 * text; otherwise the text comes back as an unverified query that must be selected again.
 */
export function restorePlaceDraft(raw: unknown): PlaceDraft {
  if (!raw || typeof raw !== 'object') return EMPTY_PLACE;
  const { query, selected } = raw as { query?: unknown; selected?: unknown };
  const draft = queryOnlyDraft(query);
  const waypoint = toValidWaypoint(selected as Waypoint | null);
  return waypoint && waypoint.name === draft.query ? { query: draft.query, selected: waypoint } : draft;
}

/** What the place search field shows. */
export type PlaceSearchStatus = 'idle' | 'loading' | 'results' | 'empty' | 'error';

/** Minimum characters before a live search runs. */
export const MIN_PLACE_QUERY_LENGTH = 2;

/** Whether the field should search: there is enough text and it is not already the selected place. */
export function shouldSearchPlace(draft: PlaceDraft): boolean {
  return draft.query.trim().length >= MIN_PLACE_QUERY_LENGTH && !resolvePlace(draft);
}

/** Status after a completed search. A failed lookup with no results is an error, not "no such place". */
export function settledSearchStatus(outcome: { results: unknown[]; providerFailed: boolean }): PlaceSearchStatus {
  if (outcome.results.length > 0) return 'results';
  return outcome.providerFailed ? 'error' : 'empty';
}

export const PLACE_SEARCH_MESSAGES = {
  loading: 'Searching places…',
  empty: 'No matching places found. Try a nearby town or landmark.',
  error: 'Place search is unavailable right now. Check your connection and try again.',
} as const;

/**
 * Wizard prefill from a link (landing console, 404 search): `/trips/plan?from=<text>&to=<text>`. The values
 * are search text only; the traveler must still choose each place from results. No coordinates are accepted
 * from the URL.
 */
export const WIZARD_PREFILL_PARAMS = { origin: 'from', destination: 'to' } as const;

export function wizardPrefillHref(origin: string, destination: string): string {
  const params = new URLSearchParams();
  const from = origin.trim().slice(0, MAX_PLACE_QUERY_LENGTH);
  const to = destination.trim().slice(0, MAX_PLACE_QUERY_LENGTH);
  if (from) params.set(WIZARD_PREFILL_PARAMS.origin, from);
  if (to) params.set(WIZARD_PREFILL_PARAMS.destination, to);
  const query = params.toString();
  return query ? `/trips/plan?${query}` : '/trips/plan';
}

/** Reads a prefill link; null when neither place is given. */
export function readWizardPrefill(params: { get(name: string): string | null }): {
  origin: PlaceDraft;
  destination: PlaceDraft;
} | null {
  const origin = queryOnlyDraft(params.get(WIZARD_PREFILL_PARAMS.origin));
  const destination = queryOnlyDraft(params.get(WIZARD_PREFILL_PARAMS.destination));
  if (!origin.query && !destination.query) return null;
  return { origin, destination };
}
