'use client';

import React, { useEffect, useId, useState } from 'react';
import { Check, Loader2, MapPin, RotateCcw } from 'lucide-react';
import { searchPlaces, type LocationHub } from '@/lib/geocoding';
import {
  PLACE_SEARCH_MESSAGES,
  resolvePlace,
  selectPlace,
  settledSearchStatus,
  shouldSearchPlace,
  typePlace,
  type PlaceDraft,
  type PlaceSearchStatus,
} from '@/lib/place-selection';

const SEARCH_DEBOUNCE_MS = 250;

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
 * Place search for the trip wizard. Typed text is only a query: the field resolves to a location only when
 * the traveler picks a search result with valid coordinates (lib/place-selection.ts).
 */
export function PlaceSearchField({ label, placeholder, draft, onChange, error, showError }: PlaceSearchFieldProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const statusId = `${id}-status`;
  const errorId = `${id}-error`;

  const [status, setStatus] = useState<PlaceSearchStatus>('idle');
  const [results, setResults] = useState<LocationHub[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [retryToken, setRetryToken] = useState(0);

  const resolved = resolvePlace(draft);
  const searchable = shouldSearchPlace(draft);

  useEffect(() => {
    if (!searchable) {
      setStatus('idle');
      setResults([]);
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
        setResults(usable);
        setActiveIndex(-1);
        setStatus(settledSearchStatus({ results: usable, providerFailed: outcome.providerFailed }));
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setStatus('error');
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [draft.query, searchable, retryToken]);

  const choose = (hub: LocationHub) => {
    const next = selectPlace(hub);
    if (!next) return;
    onChange(next);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && results.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === 'Enter' && open && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      choose(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const listVisible = open && status === 'results' && results.length > 0;
  const invalid = showError && !!error;
  const describedBy = [statusId, invalid ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="relative">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-900 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={listVisible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={listVisible && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          autoComplete="off"
          value={draft.query}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(typePlace(e.target.value));
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className={`w-full min-h-[48px] pl-10 pr-10 py-3 rounded-xl border bg-white text-sm text-slate-900 placeholder:text-slate-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 ${
            invalid ? 'border-rose-600' : 'border-slate-200 hover:border-slate-300'
          }`}
        />
        <span className="absolute right-3.5 top-1/2 -translate-y-1/2" aria-hidden="true">
          {status === 'loading' ? (
            <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
          ) : resolved ? (
            <Check className="w-4 h-4 text-emerald-600" />
          ) : null}
        </span>
      </div>

      {listVisible && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} results`}
          className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1"
        >
          {results.map((hub, idx) => (
            <li
              key={`${hub.name}-${hub.latitude}-${hub.longitude}`}
              id={`${listId}-${idx}`}
              role="option"
              aria-selected={idx === activeIndex}
              // mousedown, not click: selecting must happen before the input's blur closes the list.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(hub);
              }}
              onMouseEnter={() => setActiveIndex(idx)}
              className={`px-3.5 py-2.5 cursor-pointer text-sm ${idx === activeIndex ? 'bg-azure-50 text-slate-900' : 'text-slate-700'}`}
            >
              <span className="block font-medium text-slate-900">{hub.name}</span>
              {hub.state && <span className="block text-xs text-slate-500">{hub.state}</span>}
            </li>
          ))}
        </ul>
      )}

      <div id={statusId} role="status" aria-live="polite" className="mt-1.5 min-h-[1.25rem] text-xs">
        {resolved ? (
          <span className="text-slate-600" data-testid="place-selected">
            Location set ·{' '}
            <span className="font-mono tabular-nums">
              {resolved.latitude.toFixed(4)}, {resolved.longitude.toFixed(4)}
            </span>
          </span>
        ) : status === 'loading' ? (
          <span className="text-slate-600">{PLACE_SEARCH_MESSAGES.loading}</span>
        ) : status === 'empty' ? (
          <span className="text-slate-600">{PLACE_SEARCH_MESSAGES.empty}</span>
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
        ) : status === 'results' && !open ? (
          <span className="text-slate-600">Choose a result to set this location.</span>
        ) : null}
      </div>

      {invalid && (
        <p id={errorId} className="mt-0.5 text-xs font-medium text-rose-700" data-testid="place-error">
          {error}
        </p>
      )}
    </div>
  );
}
