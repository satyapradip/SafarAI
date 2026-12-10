'use client';

import React, { useEffect, useState } from 'react';
import { Check, MapPin, RotateCcw } from 'lucide-react';
import { Combobox, type ComboboxStatus } from '@/components/ui/combobox';
import { PLACE_SOURCE_LABELS, searchPlaces, type LocationHub } from '@/lib/geocoding';
import {
  PLACE_SEARCH_MESSAGES,
  resolvePlace,
  selectPlace,
  settledSearchStatus,
  shouldSearchPlace,
  typePlace,
  type PlaceDraft,
} from '@/lib/place-selection';

const SEARCH_DEBOUNCE_MS = 250;
const NO_OPTIONS: LocationHub[] = [];

interface PlaceSearchFieldProps {
  label: string;
  placeholder: string;
  draft: PlaceDraft;
  onChange: (draft: PlaceDraft) => void;
  /** Validation message from the step; shown only when `showError` is set. */
  error: string | null;
  showError: boolean;
}

/**
 * Place search for the trip wizard and the stations page. Typed text is only a query: the field resolves to a
 * location only when the traveler picks a search result with valid coordinates (lib/place-selection.ts).
 * The combobox UI and keyboard handling live in components/ui/combobox.tsx.
 */
export function PlaceSearchField({ label, placeholder, draft, onChange, error, showError }: PlaceSearchFieldProps) {
  const [status, setStatus] = useState<ComboboxStatus>('idle');
  const [matches, setMatches] = useState<{ query: string; options: LocationHub[] } | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const resolved = resolvePlace(draft);
  const searchable = shouldSearchPlace(draft);

  useEffect(() => {
    if (!searchable) {
      setStatus('idle');
      setMatches(null);
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(async () => {
      try {
        const outcome = await searchPlaces(draft.query, controller.signal);
        if (controller.signal.aborted) return;
        // Only results with usable coordinates can be offered.
        const usable = outcome.results.filter((hub) => selectPlace(hub) !== null);
        setMatches({ query: draft.query, options: usable });
        setStatus(settledSearchStatus({ results: usable, providerFailed: outcome.providerFailed }));
      } catch {
        if (!controller.signal.aborted) {
          setMatches(null);
          setStatus('error');
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [draft.query, searchable, retryToken]);

  const statusContent = resolved ? (
    <span className="text-slate-500" data-testid="place-selected">
      Location set ·{' '}
      <span className="font-mono tabular-nums">
        {resolved.latitude.toFixed(4)}, {resolved.longitude.toFixed(4)}
      </span>
    </span>
  ) : status === 'loading' ? (
    <span className="text-slate-500">{PLACE_SEARCH_MESSAGES.loading}</span>
  ) : status === 'empty' ? (
    <span className="text-slate-500">{PLACE_SEARCH_MESSAGES.empty}</span>
  ) : status === 'error' ? (
    <span className="text-amber-700 inline-flex items-center gap-2">
      {PLACE_SEARCH_MESSAGES.error}
      <button
        type="button"
        onClick={() => setRetryToken((n) => n + 1)}
        className="inline-flex items-center gap-1 font-medium text-azure-600 hover:text-azure-700 underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 rounded"
      >
        <RotateCcw className="w-3 h-3" aria-hidden="true" />
        Retry
      </button>
    </span>
  ) : undefined;

  return (
    <Combobox<LocationHub>
      label={label}
      placeholder={placeholder}
      inputValue={draft.query}
      onInputChange={(value) => onChange(typePlace(value))}
      options={searchable && matches?.query === draft.query ? matches.options : NO_OPTIONS}
      getOptionKey={(hub) => `${hub.name}-${hub.latitude}-${hub.longitude}`}
      renderOption={(hub) => (
        <>
          <span className="block font-medium text-slate-900">{hub.name}</span>
          <span className="block text-xs text-slate-500">
            {[hub.state, hub.source ? PLACE_SOURCE_LABELS[hub.source] : null].filter(Boolean).join(' · ')}
          </span>
        </>
      )}
      onSelect={(hub) => {
        const next = selectPlace(hub);
        if (next) onChange(next);
      }}
      status={status}
      statusContent={statusContent}
      error={error}
      showError={showError}
      leadingIcon={<MapPin className="w-4 h-4" />}
      trailingIcon={resolved ? <Check className="w-4 h-4 text-emerald-600" /> : undefined}
    />
  );
}
